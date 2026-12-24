// Ponte entre o launcher e os programas do FullDex (DS, GBA e 3DS). Fica no lugar da SDL2.dll e repassa tudo à original
// (SDL2_fulldex.dll), menos a leitura de eventos, botões e som. Serve para:
//   - LAUNCHER_PIPE=<canal>: Start/Esc param o jogo e abrem o menu do launcher, que responde com ordens (ver "command");
//   - LAUNCHER_ENGINE=ds|gba|3ds: o que muda em cada um. No GBA, X do controle é o START do jogo;
//   - LAUNCHER_FULLSCREEN=1 (3DS): aperta F11 assim que o jogo abre;
//   - LAUNCHER_RESUME=<arquivo> (3DS): volta para esse estado ao abrir;
//   - LAUNCHER_STATE=<arquivo> (3DS): guarda um estado ao fechar.
// O programa de 3DS procura OMEGA_NX_SAVESTATE e OMEGA_NX_LOADSTATE ("quadro:arquivo") uma vez por quadro; respondemos na hora.
// Compilada por electron/shim.cjs com o gcc que vem no próprio FullDex.
#include <windows.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <wchar.h>

enum { QUIT = 0x100, WINDOW_EVENT = 0x200, KEYDOWN = 0x300, KEYUP = 0x301, TEXT = 0x303, MOUSE_FIRST = 0x400, MOUSE_LAST = 0x403, PADAXIS = 0x650, PADDOWN = 0x651, PADUP = 0x652 };
enum { SCAN_RETURN = 40, SCAN_ESCAPE = 41, SCAN_F11 = 68 };
enum { PAD_X = 2, PAD_BACK = 4, PAD_GUIDE = 5, PAD_START = 6, PAD_LSTICK = 7, PAD_RSTICK = 8, PAD_BUTTONS = 15, AXIS_LT = 4 };
#define RESUME_FRAME 30          // o jogo já ligou, mas ainda está na tela preta
#define FRAME_MARGIN 2
#define SAVE_TIMEOUT_MS 6000
#define RELEASE_TIMEOUT_MS 800   // espera soltar o botão que fechou o menu
#define MAX_KEPT 64
#define MAX_STEPS 64
#define MAX_PADS 8
#define BACKDROP_W 16
#define BACKDROP_H 9

typedef union {
    uint32_t type;
    struct { uint32_t type, timestamp, window; uint8_t state, repeat, pad[2]; int32_t scancode, sym; uint16_t mod; uint32_t unused; } key;
    struct { uint32_t type, timestamp; int32_t which; uint8_t button; } pad;
    struct { uint32_t type, timestamp; int32_t which; uint8_t axis, pad[3]; int16_t value; } axis;
    uint8_t raw[56];
} Event;

static int (*real_poll)(Event *);
static const uint8_t *(*real_keys)(int *);
static uint8_t (*real_button)(void *, int);
static int (*real_queue)(uint32_t, const void *, uint32_t);
static uint32_t (*real_open)(const char *, int, const void *, void *, int);
static int32_t (*key_from_scancode)(int32_t);
static DWORD (WINAPI *real_getenv)(LPCWSTR, LPWSTR, DWORD);

static enum { DS, GBA, N3DS } engine;
static HANDLE channel = INVALID_HANDLE_VALUE;
static int menu_wanted, quitting, fullscreen;
static ULONGLONG menu_after;

// ---------- Estados (3DS) ----------
static wchar_t state_file[1024], temporary[1040], load_file[1024], slot_file[1024];
static volatile LONG64 frame = -1, save_at, load_at;
static volatile LONG wanted, paused;
static DWORD window_thread;
static ULONGLONG asked_at;
static void tell(const char *format, ...);

static void ask_state(const wchar_t *file) {
    if (!file[0] || wanted) return;
    wcscpy(slot_file, file);
    swprintf(temporary, 1040, L"%ls.tmp", file);
    DeleteFileW(temporary);
    save_at = 0;
    asked_at = GetTickCount64();
    wanted = 1;
}

/** Gravado num arquivo temporário, que só troca o anterior quando o programa chega ao quadro seguinte: aí terminou. */
static void check_state(void) {
    if (!wanted) return;
    if (save_at && frame > save_at && GetFileAttributesW(temporary) != INVALID_FILE_ATTRIBUTES && MoveFileExW(temporary, slot_file, MOVEFILE_REPLACE_EXISTING)) {
        wanted = 0;
        tell("saved 1");
    } else if (GetTickCount64() - asked_at > SAVE_TIMEOUT_MS) { wanted = 0; tell("saved 0"); }
}

static DWORD WINAPI hooked_getenv(LPCWSTR name, LPWSTR buffer, DWORD size) {
    wchar_t value[1100];
    if (!name || wcsncmp(name, L"OMEGA_NX_", 9)) return real_getenv(name, buffer, size);
    if (!wcscmp(name, L"OMEGA_NX_SAVESTATE")) {
        frame++;
        // O jogo de 3DS anda em outra linha de execução: com o menu aberto, ele espera aqui, entre dois quadros.
        while (paused && GetCurrentThreadId() != window_thread) Sleep(4);
        if (!wanted) { SetLastError(ERROR_ENVVAR_NOT_FOUND); return 0; }
        // Só vale o número exato do quadro: pede um logo adiante e o mantém até chegar.
        if (!save_at) save_at = frame + FRAME_MARGIN;
        swprintf(value, 1100, L"%lld:%ls", (long long)save_at, temporary);
    } else if (!wcscmp(name, L"OMEGA_NX_LOADSTATE")) {
        if (!load_file[0] || frame > load_at) { SetLastError(ERROR_ENVVAR_NOT_FOUND); return 0; }
        swprintf(value, 1100, L"%lld:%ls", (long long)load_at, load_file);
    } else return real_getenv(name, buffer, size);
    DWORD length = (DWORD)wcslen(value);
    if (size <= length) return length + 1;
    wcscpy(buffer, value);
    SetLastError(0);
    return length;
}

/**
 * Ao reiniciar, o programa abre outra cópia dele e sai com o código 3; quem o reabre é o launcher, que assim continua
 * acompanhando o jogo. A cópia é encerrada antes de começar.
 */
static BOOL WINAPI hooked_process(LPCWSTR program, LPWSTR line, LPSECURITY_ATTRIBUTES process, LPSECURITY_ATTRIBUTES thread, BOOL inherit, DWORD flags,
                                  LPVOID env, LPCWSTR folder, LPSTARTUPINFOW startup, LPPROCESS_INFORMATION info) {
    wchar_t own[1024], *name = GetModuleFileNameW(NULL, own, 1024) ? wcsrchr(own, L'\\') : NULL;
    int again = name && ((program && wcsstr(program, name + 1)) || (line && wcsstr(line, name + 1)));
    BOOL started = CreateProcessW(program, line, process, thread, inherit, again ? flags | CREATE_SUSPENDED : flags, env, folder, startup, info);
    if (started && again) TerminateProcess(info->hProcess, 0);
    return started;
}

/** Troca uma função do Windows na tabela de importação do programa. */
static void hook_import(const char *name, void *replacement) {
    uint8_t *base = (uint8_t *)GetModuleHandleW(NULL);
    IMAGE_NT_HEADERS *nt = (IMAGE_NT_HEADERS *)(base + ((IMAGE_DOS_HEADER *)base)->e_lfanew);
    IMAGE_DATA_DIRECTORY dir = nt->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_IMPORT];
    for (IMAGE_IMPORT_DESCRIPTOR *lib = (IMAGE_IMPORT_DESCRIPTOR *)(base + dir.VirtualAddress); dir.Size && lib->Name; lib++) {
        IMAGE_THUNK_DATA *names = (IMAGE_THUNK_DATA *)(base + lib->OriginalFirstThunk);
        IMAGE_THUNK_DATA *slots = (IMAGE_THUNK_DATA *)(base + lib->FirstThunk);
        for (; lib->OriginalFirstThunk && names->u1.AddressOfData; names++, slots++) {
            if (IMAGE_SNAP_BY_ORDINAL(names->u1.Ordinal)) continue;
            if (strcmp((char *)((IMAGE_IMPORT_BY_NAME *)(base + names->u1.AddressOfData))->Name, name)) continue;
            DWORD old;
            if (!VirtualProtect(&slots->u1.Function, sizeof(void *), PAGE_READWRITE, &old)) return;
            slots->u1.Function = (ULONG_PTR)replacement;
            VirtualProtect(&slots->u1.Function, sizeof(void *), old, &old);
        }
    }
}

// ---------- Canal com o launcher: uma ordem por linha ----------
static void tell(const char *format, ...) {
    char line[1024];
    va_list args;
    va_start(args, format);
    int length = vsnprintf(line, sizeof line - 1, format, args);
    va_end(args);
    if (channel == INVALID_HANDLE_VALUE || length < 0 || length > (int)sizeof line - 2) return;
    line[length++] = '\n';
    DWORD sent;
    if (!WriteFile(channel, line, (DWORD)length, &sent, NULL)) { CloseHandle(channel); channel = INVALID_HANDLE_VALUE; }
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
        if (channel == INVALID_HANDLE_VALUE) return 0;
        if (!PeekNamedPipe(channel, NULL, 0, NULL, &waiting, NULL)) { CloseHandle(channel); channel = INVALID_HANDLE_VALUE; return 0; }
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
static uint8_t forced[512];

static void add_step(int scan, int down, DWORD wait) {
    if (scan <= 0 || scan >= 512 || step_count == MAX_STEPS) return;
    if (!step_count) step_at = GetTickCount64() + wait;
    steps[step_count++] = (Step){ scan, down, wait };
}

static void key_event(Event *event, int scan, int down) {
    memset(event, 0, sizeof *event);
    event->key.type = down ? KEYDOWN : KEYUP;
    event->key.state = (uint8_t)down;
    event->key.scancode = scan;
    event->key.sym = key_from_scancode(scan);
}

static int next_step(Event *event) {
    if (!step_count || GetTickCount64() < step_at) return 0;
    Step step = steps[0];
    memmove(steps, steps + 1, --step_count * sizeof *steps);
    if (step_count) step_at = GetTickCount64() + steps[0].wait;
    forced[step.scan] = (uint8_t)step.down;
    key_event(event, step.scan, step.down);
    return 1;
}

// ---------- Memória do jogo, para a Pokédex e o Companion ----------
static int readable(const MEMORY_BASIC_INFORMATION *info) {
    return info->State == MEM_COMMIT && info->Protect == PAGE_READWRITE; // sem as áreas da placa de vídeo, lentas de ler
}

/**
 * Grava as áreas de memória que podem ser a do jogo: [tamanho (4 bytes)][conteúdo] cada uma.
 * GBA: o bloco de 256 + 32 KB do mGBA. DS: blocos de 4 a 33 MB com a marca da Pokédex (0xBEEFCAFE).
 */
static int dump_memory(const wchar_t *file) {
    HANDLE out = CreateFileW(file, GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
    if (out == INVALID_HANDLE_VALUE) return 0;
    int count = 0;
    MEMORY_BASIC_INFORMATION info;
    for (uint8_t *at = NULL; count < 4 && VirtualQuery(at, &info, sizeof info); at = (uint8_t *)info.BaseAddress + info.RegionSize) {
        SIZE_T size = info.RegionSize;
        if (!readable(&info)) continue;
        if (engine == GBA) { if (size < 0x40000 || size > 0x50000) continue; }
        else {
            if (size < 0x400000 || size > 0x2100000) continue;
            const uint32_t *words = info.BaseAddress;
            SIZE_T index = 0, total = size / 4;
            while (index < total && words[index] != 0xBEEFCAFE) index++;
            if (index == total) continue;
        }
        DWORD length = (DWORD)size, written;
        if (WriteFile(out, &length, 4, &written, NULL) && WriteFile(out, info.BaseAddress, length, &written, NULL)) count++;
    }
    CloseHandle(out);
    return count;
}

// ---------- Som ----------
static int volume = 100, sample_bits;

__declspec(dllexport) uint32_t SDL_OpenAudioDevice(const char *device, int capture, const void *want, void *have, int allowed) {
    uint32_t id = real_open(device, capture, want, have, allowed);
    // SDL_AudioSpec: freq (4), format (2). 0x8010: 16 bits; 0x8120: número real de 32 bits.
    if (!capture) sample_bits = *(const uint16_t *)((const uint8_t *)(have ? have : want) + 4);
    return id;
}

__declspec(dllexport) int SDL_QueueAudio(uint32_t device, const void *data, uint32_t length) {
    static uint8_t scaled[65536];
    if (volume >= 100 || length > sizeof scaled || (sample_bits != 0x8010 && sample_bits != 0x8120)) return real_queue(device, data, length);
    if (sample_bits == 0x8010) for (uint32_t i = 0; i < length / 2; i++) ((int16_t *)scaled)[i] = (int16_t)(((const int16_t *)data)[i] * volume / 100);
    else for (uint32_t i = 0; i < length / 4; i++) ((float *)scaled)[i] = ((const float *)data)[i] * volume / 100;
    return real_queue(device, scaled, length);
}

// ---------- Menu ----------
static int guarded; // fechar a janela avisa o launcher, que guarda o ponto antes de mandar fechar
static void *pads[MAX_PADS];
static Event kept[MAX_KEPT];
static int kept_count;

static HWND game_window(void) {
    static HWND window;
    if (window && IsWindow(window)) return window;
    window = NULL;
    for (HWND next = NULL; (next = FindWindowExW(NULL, next, NULL, NULL));) {
        DWORD owner;
        GetWindowThreadProcessId(next, &owner);
        RECT box;
        if (owner == GetCurrentProcessId() && IsWindowVisible(next) && GetClientRect(next, &box) && box.right > 100) { window = next; break; }
    }
    return window;
}

/** A imagem do jogo reduzida a poucos pontos, para o fundo desfocado do menu. */
static void backdrop(HWND window, char *hex) {
    RECT box = { 0 };
    POINT corner = { 0, 0 };
    GetClientRect(window, &box);
    ClientToScreen(window, &corner);
    HDC screen = GetDC(NULL), memory = CreateCompatibleDC(screen);
    BITMAPINFO info = { .bmiHeader = { sizeof(BITMAPINFOHEADER), BACKDROP_W, -BACKDROP_H, 1, 32, BI_RGB } };
    uint8_t *bits = NULL;
    HBITMAP bitmap = CreateDIBSection(memory, &info, DIB_RGB_COLORS, (void **)&bits, NULL, 0);
    HGDIOBJ old = SelectObject(memory, bitmap);
    SetStretchBltMode(memory, HALFTONE);
    StretchBlt(memory, 0, 0, BACKDROP_W, BACKDROP_H, screen, corner.x, corner.y, box.right, box.bottom, SRCCOPY);
    GdiFlush();
    for (int i = 0; bits && i < BACKDROP_W * BACKDROP_H; i++) hex += sprintf(hex, "%02x%02x%02x", bits[i * 4 + 2], bits[i * 4 + 1], bits[i * 4]);
    *hex = 0;
    SelectObject(memory, old);
    DeleteObject(bitmap);
    DeleteDC(memory);
    ReleaseDC(NULL, screen);
}

static int anything_held(void) {
    static const int keys[] = { VK_RETURN, VK_ESCAPE, VK_SPACE, VK_BACK, 'X', 'Z', VK_LBUTTON };
    for (int i = 0; i < (int)(sizeof keys / sizeof *keys); i++) if (GetAsyncKeyState(keys[i]) & 0x8000) return 1;
    for (int pad = 0; pad < MAX_PADS && pads[pad]; pad++)
        for (int button = 0; button < PAD_BUTTONS; button++) if (real_button(pads[pad], button)) return 1;
    return 0;
}

/** Atende a janela sem deixar nada chegar ao jogo; o que ele precisa saber depois fica guardado. */
static void drain(void) {
    Event event;
    while (real_poll(&event)) {
        if (event.type == QUIT) { if (guarded) tell("closing"); else quitting = 1; continue; }
        if (event.type == KEYDOWN || event.type == PADDOWN || event.type == PADAXIS || event.type == TEXT || (event.type >= MOUSE_FIRST && event.type <= MOUSE_LAST)) continue;
        if (kept_count < MAX_KEPT) kept[kept_count++] = event;
    }
}

static void to_wide(const char *text, wchar_t *out) { if (!MultiByteToWideChar(CP_UTF8, 0, text, -1, out, 1000)) out[0] = 0; }

/** Ordens do launcher. Devolve 1 se o jogo deve continuar. */
static int command(char *line) {
    wchar_t file[1024];
    int scan, value, wait;
    if (!strcmp(line, "resume")) return 1;
    if (!strcmp(line, "menu")) menu_wanted = 1;
    else if (!strcmp(line, "quit")) { quitting = 1; return 1; }
    else if (sscanf(line, "guard %d", &value) == 1) guarded = value;
    else if (sscanf(line, "volume %d", &value) == 1) volume = value;
    else if (sscanf(line, "tap %d %d", &scan, &value) == 2) { add_step(scan, 1, value); add_step(scan, 0, 90); }
    else if (sscanf(line, "hold %d %d %d", &scan, &value, &wait) == 3) add_step(scan, value, wait);
    else if (!strncmp(line, "ram ", 4)) { to_wide(line + 4, file); tell("ram %d", dump_memory(file)); }
    else if (!strncmp(line, "state ", 6)) { to_wide(line + 6, file); ask_state(file); return 1; }
    else if (!strncmp(line, "load ", 5)) { to_wide(line + 5, file); load_at = frame + FRAME_MARGIN; wcscpy(load_file, file); return 1; }
    return 0;
}

/** O jogo fica parado aqui dentro, no meio da leitura de eventos, enquanto o menu do launcher está aberto. */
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

static void menu(void) {
    char line[1100], colors[BACKDROP_W * BACKDROP_H * 6 + 1];
    HWND window = game_window();
    RECT box = { 0 };
    POINT corner = { 0, 0 };
    ULONG server = 0;
    menu_wanted = 0;
    if (!window || channel == INVALID_HANDLE_VALUE) return;
    GetClientRect(window, &box);
    ClientToScreen(window, &corner);
    backdrop(window, colors);
    // Só quem está na frente pode dar a vez a outra janela.
    if (GetNamedPipeServerProcessId(channel, &server)) AllowSetForegroundWindow(server);
    tell("menu %ld %ld %ld %ld %s", corner.x, corner.y, box.right, box.bottom, colors);
    int done = 0;
    window_thread = GetCurrentThreadId();
    paused = 1;
    while (!done && !quitting && channel != INVALID_HANDLE_VALUE) {
        drain();
        while (!done && next_command(line, sizeof line)) done = command(line);
        if (!done) Sleep(8);
    }
    paused = 0;
    take_focus(window);
    ULONGLONG start = GetTickCount64();
    do { drain(); Sleep(8); } while (!quitting && GetTickCount64() - start < RELEASE_TIMEOUT_MS && anything_held());
    drain();
    menu_after = GetTickCount64() + 100;
    menu_wanted = 0; // um pedido que chegou com o menu já aberto
    tell("closed");
}

static int linked(void) { return channel != INVALID_HANDLE_VALUE; }

__declspec(dllexport) const uint8_t *SDL_GetKeyboardState(int *count) {
    static uint8_t keys[512];
    int total = 0;
    const uint8_t *real = real_keys(&total);
    if (count) *count = total;
    if (!real) return real;
    // Enquanto o launcher aperta teclas, as da pessoa não valem: juntas, poderiam escolher outra coisa no menu do FullDex.
    if (step_count) memset(keys, 0, sizeof keys);
    else memcpy(keys, real, total < 512 ? total : 512);
    if (linked()) keys[SCAN_ESCAPE] = 0;
    for (int i = 0; i < 512; i++) keys[i] |= forced[i];
    return keys;
}

static int menu_button(int button) {
    return button == PAD_START || button == PAD_GUIDE || (engine == GBA && (button == PAD_LSTICK || button == PAD_RSTICK)) || (engine == N3DS && button == PAD_BACK);
}

__declspec(dllexport) uint8_t SDL_GameControllerGetButton(void *pad, int button) {
    for (int i = 0; i < MAX_PADS && pads[i] != pad; i++) if (!pads[i]) { pads[i] = pad; break; }
    if (linked() && (step_count || menu_button(button) || (engine == GBA && button == PAD_X))) return 0;
    return real_button(pad, button);
}

__declspec(dllexport) int SDL_PollEvent(Event *event) {
    static int announced;
    char line[1100];
    if (!event) return real_poll(event);
    if (!announced && game_window()) { announced = 1; take_focus(game_window()); tell("ready"); }
    check_state();
    while (next_command(line, sizeof line)) command(line);
    if (menu_wanted && !step_count) menu();
    if (kept_count) {
        *event = kept[0];
        memmove(kept, kept + 1, --kept_count * sizeof *kept);
        return 1;
    }
    if (fullscreen && frame >= 0) {
        key_event(event, SCAN_F11, fullscreen == 2);
        fullscreen--;
        return 1;
    }
    if (next_step(event)) return 1;
    // Fechando: o estado do Quick Resume é pedido antes, e só depois de gravado o jogo recebe o aviso.
    if (quitting == 1) { quitting = 2; if (state_file[0] && frame > RESUME_FRAME * 2) ask_state(state_file); }
    if (quitting == 2 && !wanted) {
        quitting = 3;
        memset(event, 0, sizeof *event);
        event->type = QUIT;
        return 1;
    }
    while (real_poll(event)) {
        if (event->type == QUIT) {
            if (guarded && linked()) { if (!step_count) tell("closing"); continue; }
            if (!quitting) quitting = 1;
            return 0;
        }
        if (!linked()) return 1;
        if (step_count && (event->type == KEYDOWN || event->type == PADDOWN || event->type == PADAXIS || event->type == TEXT || (event->type >= MOUSE_FIRST && event->type <= MOUSE_LAST))) continue;
        int asks = (event->type == KEYDOWN && event->key.scancode == SCAN_ESCAPE && !event->key.repeat) || (event->type == PADDOWN && menu_button(event->pad.button));
        if (asks) {
            if (GetTickCount64() > menu_after) { menu_wanted = 1; return 0; }
            continue;
        }
        if ((event->type == KEYDOWN || event->type == KEYUP) && event->key.scancode == SCAN_ESCAPE) continue;
        if (event->type == PADUP && menu_button(event->pad.button)) continue;
        if (engine == GBA && event->type == PADAXIS && event->axis.axis == AXIS_LT) continue;
        if (engine == GBA && (event->type == PADDOWN || event->type == PADUP) && event->pad.button == PAD_X) {
            int down = event->type == PADDOWN;
            forced[SCAN_RETURN] = (uint8_t)down;
            key_event(event, SCAN_RETURN, down);
        }
        return 1;
    }
    return 0;
}

BOOL WINAPI DllMain(HINSTANCE self, DWORD reason, LPVOID reserved) {
    (void)self; (void)reserved;
    if (reason != DLL_PROCESS_ATTACH) return TRUE;
    HMODULE sdl = LoadLibraryW(L"SDL2_fulldex.dll");
    if (!sdl) return FALSE;
#define REAL(target, name) target = (void *)GetProcAddress(sdl, name)
    REAL(real_poll, "SDL_PollEvent");
    REAL(real_keys, "SDL_GetKeyboardState");
    REAL(real_button, "SDL_GameControllerGetButton");
    REAL(real_queue, "SDL_QueueAudio");
    REAL(real_open, "SDL_OpenAudioDevice");
    REAL(key_from_scancode, "SDL_GetKeyFromScancode");
    real_getenv = GetEnvironmentVariableW;
    wchar_t text[1024];
    if (GetEnvironmentVariableW(L"LAUNCHER_ENGINE", text, 8)) engine = !wcscmp(text, L"gba") ? GBA : !wcscmp(text, L"3ds") ? N3DS : DS;
    if (GetEnvironmentVariableW(L"LAUNCHER_FULLSCREEN", text, 4) == 1 && text[0] == L'1') fullscreen = 2;
    if (GetEnvironmentVariableW(L"LAUNCHER_VOLUME", text, 8)) volume = _wtoi(text);
    if (GetEnvironmentVariableW(L"LAUNCHER_RESUME", load_file, 1000) >= 1000) load_file[0] = 0;
    load_at = RESUME_FRAME;
    if (GetEnvironmentVariableW(L"LAUNCHER_STATE", state_file, 1000) >= 1000) state_file[0] = 0;
    DWORD length = GetEnvironmentVariableW(L"LAUNCHER_PIPE", text, 1000);
    if (length && length < 1000) channel = CreateFileW(text, GENERIC_READ | GENERIC_WRITE, 0, NULL, OPEN_EXISTING, 0, NULL);
    if (engine == N3DS) {
        hook_import("GetEnvironmentVariableW", hooked_getenv);
        hook_import("CreateProcessW", hooked_process);
    }
    return real_poll && real_keys && real_button && real_queue && real_open && key_from_scancode;
}
