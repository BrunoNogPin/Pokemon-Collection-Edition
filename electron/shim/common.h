// O que as pontes têm em comum: o canal com o launcher, a janela do jogo e as teclas apertadas pelo launcher.
// Variáveis de ambiente lidas aqui (as de cada ponte estão no começo dela):
//   - LAUNCHER_PIPE=<canal>: por onde o launcher manda ordens; sem ele a ponte não muda nada;
//   - LAUNCHER_TITLE, LAUNCHER_ICON, LAUNCHER_APP_ID: a janela do jogo se apresenta ao Windows como a do launcher;
//   - LAUNCHER_FULLSCREEN=1|0: como o jogo deve abrir; ele avisa "fullscreen 1|0" quando a pessoa muda isso.
// Compiladas por scripts/build-shim.mjs.
#ifndef LAUNCHER_COMMON_H
#define LAUNCHER_COMMON_H
#include <windows.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <wchar.h>

#define RELEASE_TIMEOUT_MS 800   // espera soltar o botão que fechou o menu
#define MAX_STEPS 64
#define CLOAK 13                 // DWMWA_CLOAK
#define WINDOW_CHECK_MS 250
#define SETTLE_MS 4000           // prazo para a janela chegar ao modo pedido ao abrir

// ---------- Canal com o launcher: uma ordem por linha ----------
static HANDLE channel = INVALID_HANDLE_VALUE;

static int linked(void) { return channel != INVALID_HANDLE_VALUE; }

static void unlink_launcher(void) {
    if (linked()) CloseHandle(channel);
    channel = INVALID_HANDLE_VALUE;
}

static void link_launcher(void) {
    wchar_t name[1024];
    DWORD length = GetEnvironmentVariableW(L"LAUNCHER_PIPE", name, 1000);
    if (length && length < 1000) channel = CreateFileW(name, GENERIC_READ | GENERIC_WRITE, 0, NULL, OPEN_EXISTING, 0, NULL);
}

static void tell(const char *format, ...) {
    char line[1024];
    va_list args;
    va_start(args, format);
    int length = vsnprintf(line, sizeof line - 1, format, args);
    va_end(args);
    if (!linked() || length < 0 || length > (int)sizeof line - 2) return;
    line[length++] = '\n';
    DWORD sent;
    if (!WriteFile(channel, line, (DWORD)length, &sent, NULL)) unlink_launcher();
}

/** Próxima ordem já recebida, sem esperar. */
static int next_command(char *line, int size) {
    static char pending[4096];
    static int length;
    for (;;) {
        char *end = memchr(pending, '\n', length);
        if (end) {
            int count = (int)(end - pending);
            if (count >= size) count = size - 1;
            memcpy(line, pending, count);
            line[count] = 0;
            length -= (int)(end - pending) + 1;
            memmove(pending, end + 1, length);
            return 1;
        }
        DWORD waiting = 0, got = 0;
        if (!linked()) return 0;
        if (!PeekNamedPipe(channel, NULL, 0, NULL, &waiting, NULL)) { unlink_launcher(); return 0; }
        if (!waiting || length == sizeof pending) { if (length == sizeof pending) length = 0; return 0; }
        if (waiting > sizeof pending - length) waiting = sizeof pending - length;
        if (!ReadFile(channel, pending + length, waiting, &got, NULL) || !got) return 0;
        length += got;
    }
}

// ---------- Teclas apertadas pelo launcher ----------
typedef struct { int scan, down; DWORD wait; } Step;
static Step steps[MAX_STEPS];
static int step_count;
static ULONGLONG step_at;

static void add_step(int scan, int down, DWORD wait) {
    if (scan <= 0 || scan >= 512 || step_count == MAX_STEPS) return;
    if (!step_count) step_at = GetTickCount64() + wait;
    steps[step_count++] = (Step){ scan, down, wait };
}

/** Tecla cuja hora chegou. */
static int take_step(Step *step) {
    if (!step_count || GetTickCount64() < step_at) return 0;
    *step = steps[0];
    memmove(steps, steps + 1, --step_count * sizeof *steps);
    if (step_count) step_at = GetTickCount64() + steps[0].wait;
    return 1;
}

// ---------- Programa ----------
/** Troca uma função do Windows na tabela de importação do programa e devolve a que estava lá. */
static void *hook_import(const char *name, void *replacement) {
    uint8_t *base = (uint8_t *)GetModuleHandleW(NULL);
    IMAGE_NT_HEADERS *nt = (IMAGE_NT_HEADERS *)(base + ((IMAGE_DOS_HEADER *)base)->e_lfanew);
    IMAGE_DATA_DIRECTORY dir = nt->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_IMPORT];
    void *before = NULL;
    for (IMAGE_IMPORT_DESCRIPTOR *lib = (IMAGE_IMPORT_DESCRIPTOR *)(base + dir.VirtualAddress); dir.Size && lib->Name; lib++) {
        IMAGE_THUNK_DATA *names = (IMAGE_THUNK_DATA *)(base + lib->OriginalFirstThunk);
        IMAGE_THUNK_DATA *slots = (IMAGE_THUNK_DATA *)(base + lib->FirstThunk);
        for (; lib->OriginalFirstThunk && names->u1.AddressOfData; names++, slots++) {
            if (IMAGE_SNAP_BY_ORDINAL(names->u1.Ordinal)) continue;
            if (strcmp((char *)((IMAGE_IMPORT_BY_NAME *)(base + names->u1.AddressOfData))->Name, name)) continue;
            DWORD old;
            if (!VirtualProtect(&slots->u1.Function, sizeof(void *), PAGE_READWRITE, &old)) return before;
            before = (void *)slots->u1.Function;
            slots->u1.Function = (ULONG_PTR)replacement;
            VirtualProtect(&slots->u1.Function, sizeof(void *), old, &old);
        }
    }
    return before;
}

// ---------- Janela ----------
static HWND main_window;

/** A classe da janela do jogo; esta é a que a SDL dá às dela. */
static const wchar_t *window_class = L"SDL_app";

/** Janela do jogo. */
static HWND find_window(const wchar_t *class_name, int visible) {
    for (HWND next = NULL; (next = FindWindowExW(NULL, next, class_name, NULL));) {
        DWORD owner;
        RECT box;
        GetWindowThreadProcessId(next, &owner);
        if (owner == GetCurrentProcessId() && (!visible || IsWindowVisible(next)) && GetClientRect(next, &box) && box.right > 100) return next;
    }
    return NULL;
}

static HWND own_window(void) {
    if (!main_window || !IsWindow(main_window)) main_window = find_window(NULL, 1);
    return main_window;
}

/** A janela tem a vez, mas outra pode continuar desenhada por cima (acontece quando o launcher se esconde na mesma hora): ela sobe. */
static void uncover(void) {
    RECT mine, other, both;
    if (GetForegroundWindow() != main_window || !GetWindowRect(main_window, &mine)) return;
    for (HWND next = GetWindow(main_window, GW_HWNDPREV); next; next = GetWindow(next, GW_HWNDPREV)) {
        DWORD owner;
        GetWindowThreadProcessId(next, &owner);
        if (owner == GetCurrentProcessId() || !IsWindowVisible(next) || IsIconic(next) || GetWindowLongW(next, GWL_EXSTYLE) & WS_EX_TOPMOST) continue;
        if (!GetWindowRect(next, &other) || !IntersectRect(&both, &mine, &other)) continue;
        // Só pedir o topo não basta quando o Windows acha que ela já está lá.
        SetWindowPos(main_window, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
        SetWindowPos(main_window, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
        return;
    }
}

/** Volta para a frente. O Windows só aceita o pedido de quem divide a entrada com a janela que está lá. */
static void take_focus(HWND window) {
    HWND front = GetForegroundWindow();
    if (front == window) return;
    DWORD mine = GetCurrentThreadId(), other = front ? GetWindowThreadProcessId(front, NULL) : 0;
    int joined = other && other != mine && AttachThreadInput(mine, other, TRUE);
    SetForegroundWindow(window);
    SetFocus(window);
    if (joined) AttachThreadInput(mine, other, FALSE);
}

static int cloaked, revealed;
static ULONGLONG opened_at;

static int set_cloak(HWND window, BOOL value) {
    static HRESULT (WINAPI *set_attribute)(HWND, DWORD, LPCVOID, DWORD);
    if (!set_attribute) {
        HMODULE dwm = LoadLibraryW(L"dwmapi.dll");
        if (dwm) set_attribute = (void *)GetProcAddress(dwm, "DwmSetWindowAttribute");
    }
    return set_attribute && SUCCEEDED(set_attribute(window, CLOAK, &value, sizeof value));
}

static int asked_fullscreen(void) {
    wchar_t text[4];
    return GetEnvironmentVariableW(L"LAUNCHER_FULLSCREEN", text, 4) == 1 && text[0] == L'1';
}

/** A janela cobre o monitor inteiro? -1: minimizada, não dá para saber. */
static int covers_screen(HWND window) {
    MONITORINFO monitor = { .cbSize = sizeof monitor };
    RECT box;
    if (IsIconic(window) || !GetWindowRect(window, &box) || !GetMonitorInfoW(MonitorFromWindow(window, MONITOR_DEFAULTTONEAREST), &monitor)) return -1;
    const RECT *all = &monitor.rcMonitor;
    return !(GetWindowLongW(window, GWL_STYLE) & WS_CAPTION) && box.left <= all->left && box.top <= all->top && box.right >= all->right && box.bottom >= all->bottom;
}

/** Tela cheia é a mesma no launcher e nos jogos: avisa quando ela muda aqui. Duas leituras iguais, porque a troca leva alguns quadros. */
static void watch_window(void) {
    static ULONGLONG since, next;
    static int told = -1, settled, last = -1;
    ULONGLONG now = GetTickCount64();
    if (!revealed || !linked() || now < next || !own_window()) return;
    next = now + WINDOW_CHECK_MS;
    if (!since) { since = now; told = asked_fullscreen(); }
    uncover();
    int state = covers_screen(main_window), steady = state >= 0 && state == last;
    last = state;
    if (!steady) return;
    if (!settled) settled = state == told || now - since > SETTLE_MS;
    if (!settled || state == told) return;
    told = state;
    tell("fullscreen %d", state);
}

/** Título que a janela do jogo deve mostrar. */
static const char *window_title(const char *own) {
    static char title[400];
    wchar_t wide[200];
    DWORD length = GetEnvironmentVariableW(L"LAUNCHER_TITLE", wide, 200);
    return linked() && length && length < 200 && WideCharToMultiByte(CP_UTF8, 0, wide, -1, title, sizeof title, NULL, NULL) ? title : own;
}

/** A janela foi criada escondida: fica com o ícone do launcher e só aparece quando houver jogo para mostrar. */
static void window_opened(void) {
    HWND window = find_window(window_class, 0);
    wchar_t file[1024];
    if (!linked() || !window || revealed) return;
    main_window = window;
    opened_at = GetTickCount64();
    cloaked = set_cloak(window, TRUE);
    DWORD length = GetEnvironmentVariableW(L"LAUNCHER_ICON", file, 1024);
    if (!length || length >= 1024) return;
    for (int big = 0; big < 2; big++) {
        int size = GetSystemMetrics(big ? SM_CXICON : SM_CXSMICON);
        HANDLE icon = LoadImageW(NULL, file, IMAGE_ICON, size, size, LR_LOADFROMFILE);
        if (icon) SendMessageW(window, WM_SETICON, big, (LPARAM)icon);
    }
}

/** Há imagem do jogo: ele aparece, na frente, e o launcher some. */
static void reveal(void) {
    HWND window = own_window();
    if (revealed || !window) return;
    revealed = 1;
    if (cloaked) set_cloak(window, FALSE);
    cloaked = 0;
    if (!linked()) return;
    take_focus(window);
    tell("ready");
}

/** O programa entra no mesmo grupo do launcher na barra de tarefas. */
static void join_launcher(void) {
    wchar_t id[128];
    DWORD length = GetEnvironmentVariableW(L"LAUNCHER_APP_ID", id, 128);
    HMODULE shell = linked() && length && length < 128 ? LoadLibraryW(L"shell32.dll") : NULL;
    HRESULT (WINAPI *set_id)(LPCWSTR) = shell ? (void *)GetProcAddress(shell, "SetCurrentProcessExplicitAppUserModelID") : NULL;
    if (set_id) set_id(id);
}

/** Só quem está na frente pode dar a vez a outra janela. */
static void allow_launcher(void) {
    ULONG server = 0;
    if (GetNamedPipeServerProcessId(channel, &server)) AllowSetForegroundWindow(server);
}

/** Com o menu aberto, a pessoa foi a outro programa (o menu se esconde) e voltou para a janela do jogo: ele aparece de novo. */
static void watch_return(HWND window, int *away) {
    if (GetForegroundWindow() != window) { *away = 1; return; }
    if (!*away) return;
    *away = 0;
    allow_launcher();
    tell("front");
}

/** Avisa o launcher para abrir o menu sobre a janela do jogo. */
static int ask_menu(HWND window) {
    RECT box = { 0 };
    POINT corner = { 0, 0 };
    if (!window || !linked()) return 0;
    GetClientRect(window, &box);
    ClientToScreen(window, &corner);
    allow_launcher();
    tell("menu %ld %ld %ld %ld", corner.x, corner.y, box.right, box.bottom);
    return linked();
}

/** A pessoa ainda segura uma tecla que o menu usa? */
static int key_held(void) {
    static const int keys[] = { VK_RETURN, VK_ESCAPE, VK_SPACE, VK_BACK, 'X', 'Z', VK_LBUTTON };
    for (int i = 0; i < (int)(sizeof keys / sizeof *keys); i++) if (GetAsyncKeyState(keys[i]) & 0x8000) return 1;
    return 0;
}
#endif
