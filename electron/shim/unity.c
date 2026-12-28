// Ponte entre o launcher e os jogos convertidos para PC em Unity (uDPRE). O jogo não vem com uma biblioteca que dê para trocar,
// então ela entra com o nome de uma do Windows que o Unity carrega ao abrir (version.dll), sempre só na pasta do jogo. Nada do
// que o Unity pede dessa biblioteca é tratado aqui: vai direto ao Windows (unity.def).
//   - Start, Esc, F1 e o botão Guia abrem o menu do launcher, com o jogo parado. Segurar Start manda o "+" do jogo;
//   - LAUNCHER_VOLUME=<0 a 100> e a ordem "volume <n>": o som do jogo;
//   - LAUNCHER_FRAMES=<arquivo>, relido na ordem "reload": resolução, sombras e texturas.
// Sem o canal do launcher (LAUNCHER_PIPE), não faz nada.
#pragma GCC diagnostic ignored "-Wunused-function" // o que só as outras pontes usam
#include "common.h"

#define HOLD_MS 350              // Start mais longo que isto é o "+" do jogo
#define TICK_MS 15
#define TIMER 0x4C41
#define REVEAL_TIMEOUT_MS 180000 // num HD, a primeira abertura leva mais de um minuto
#define SCAN_F11 68
#define MAX_PADS 8
enum { XINPUT_START = 0x0010, XINPUT_GUIDE = 0x0400, SDL_GUIDE = 5, SDL_START = 6, SDL_BUTTONS = 15 };

typedef struct { DWORD packet; WORD buttons; BYTE triggers[2]; SHORT sticks[4]; } PadState;
static DWORD (WINAPI *real_state)(DWORD, PadState *);
static DWORD (WINAPI *full_state)(DWORD, PadState *); // também conta o botão Guia
static uint8_t (*real_button)(void *, int);

static HWND game;
static WNDPROC game_proc;
static int menu_wanted, quitting, paused, playing;
static ULONGLONG menu_after;

// ---------- Start: um toque é o menu; segurado, é o "+" do jogo ----------
typedef struct { ULONGLONG at; int held, passed; } Start;

static int start_passes(Start *start, int held) {
    ULONGLONG now = GetTickCount64();
    if (held && !start->held) { start->at = now; start->passed = 0; }
    if (held && now - start->at >= HOLD_MS) start->passed = 1;
    if (!held && start->held && !start->passed) menu_wanted = 1;
    start->held = held;
    return held && start->passed;
}

static DWORD WINAPI pad_state(DWORD user, PadState *state) {
    static Start starts[4];
    playing = 1;
    DWORD result = (full_state ? full_state : real_state)(user, state);
    if (!linked() || result || user >= 4) return result;
    if (state->buttons & XINPUT_GUIDE) menu_wanted = 1;
    if (!start_passes(&starts[user], state->buttons & XINPUT_START)) state->buttons &= ~XINPUT_START;
    state->buttons &= ~XINPUT_GUIDE;
    return result;
}

/** Controles de PlayStation e Nintendo, que o jogo lê pela SDL dele. */
static void *pads[MAX_PADS];
static uint8_t pad_button(void *pad, int button) {
    static Start starts[MAX_PADS];
    uint8_t held = real_button(pad, button);
    int at = 0;
    while (at < MAX_PADS && pads[at] != pad) if (!pads[at]) pads[at] = pad; else at++;
    if (!linked() || at == MAX_PADS) return held;
    if (button == SDL_GUIDE) { if (held) menu_wanted = 1; return 0; }
    return button == SDL_START ? (uint8_t)start_passes(&starts[at], held) : held;
}

// ---------- Funções que o jogo procura pelo nome ----------
/** Página perto da biblioteca: a tabela dela guarda distâncias de 32 bits. */
static uint8_t *near_page(uint8_t *base, DWORD size) {
    for (uint64_t at = ((uint64_t)base + size + 0xFFFF) & ~0xFFFFull; at < (uint64_t)base + 0x7FFF0000; at += 0x10000) {
        uint8_t *page = VirtualAlloc((void *)at, 0x1000, MEM_RESERVE | MEM_COMMIT, PAGE_EXECUTE_READWRITE);
        if (page) return page;
    }
    return NULL;
}

/** Quem perguntar por esta função da biblioteca recebe a nossa. Devolve a verdadeira. */
static void *replace_export(HMODULE library, const char *name, void *replacement) {
    uint8_t *base = (uint8_t *)library;
    IMAGE_NT_HEADERS *nt = (IMAGE_NT_HEADERS *)(base + ((IMAGE_DOS_HEADER *)base)->e_lfanew);
    IMAGE_EXPORT_DIRECTORY *table = (IMAGE_EXPORT_DIRECTORY *)(base + nt->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_EXPORT].VirtualAddress);
    DWORD *names = (DWORD *)(base + table->AddressOfNames), *functions = (DWORD *)(base + table->AddressOfFunctions);
    WORD *ordinals = (WORD *)(base + table->AddressOfNameOrdinals);
    for (DWORD i = 0; i < table->NumberOfNames; i++) {
        if (strcmp((char *)base + names[i], name)) continue;
        DWORD *slot = &functions[ordinals[i]], old;
        void *real = base + *slot;
        uint8_t *jump = near_page(base, nt->OptionalHeader.SizeOfImage);
        if (!jump || !VirtualProtect(slot, sizeof *slot, PAGE_READWRITE, &old)) return NULL;
        memcpy(jump, "\xFF\x25\0\0\0\0", 6); // jmp [rip]
        memcpy(jump + 6, &replacement, sizeof replacement);
        *slot = (DWORD)(jump - base);
        VirtualProtect(slot, sizeof *slot, old, &old);
        return real;
    }
    return NULL;
}

typedef struct { USHORT length, size; WCHAR *text; } Text;
typedef struct { ULONG flags; const Text *path, *name; void *base; ULONG size; } Loaded;

/** O jogo carrega estas duas bem depois de abrir. */
static void CALLBACK library_loaded(ULONG reason, const Loaded *library, void *context) {
    (void)context;
    if (reason != 1) return;
    int is_xinput = !_wcsnicmp(library->name->text, L"xinput1_4.dll", 13), is_sdl = !_wcsnicmp(library->name->text, L"SDL2.dll", 8);
    if (is_xinput && !real_state) {
        full_state = (void *)GetProcAddress(library->base, (LPCSTR)100);
        real_state = replace_export(library->base, "XInputGetState", pad_state);
    }
    if (is_sdl && !real_button) real_button = replace_export(library->base, "SDL_GameControllerGetButton", pad_button);
}

// ---------- Som ----------
static int volume = 100, volume_set;

static void *sound(const char *name) {
    static HMODULE engine;
    if (!engine) engine = GetModuleHandleW(L"AkSoundEngine.dll");
    return engine ? (void *)GetProcAddress(engine, name) : NULL;
}

static void apply_volume(void) {
    int (*set)(uint64_t, float) = sound("CSharp_SetOutputVolume");
    if (set && set(0, (float)volume / 100) == 1) volume_set = 1;
}

static void pause_sound(int value) {
    int (*change)(void) = sound(value ? "CSharp_Suspend__SWIG_1" : "CSharp_WakeupFromSuspend"), (*render)(void) = sound("CSharp_RenderAudio__SWIG_1");
    if (change) change();
    if (render) render(); // é aqui que o motor de som recebe o pedido
}

// ---------- Unity ----------
/** Função do Unity, pelo nome que ela tem nos programas dele. Só pode ser chamada na linha principal, que é a da janela. */
static void *unity(const char *name) {
    static void *(*find)(const char *);
    HMODULE code = GetModuleHandleW(L"GameAssembly.dll");
    if (!find && code) find = (void *)GetProcAddress(code, "il2cpp_resolve_icall");
    return find ? find(name) : NULL;
}

// ---------- Imagem ----------
static double scale = 1; // da resolução da tela

/**
 * Desenha em menos pontos que a tela, e o Unity amplia. Em janela, vale o tamanho dela.
 * É pedido até para a resolução da própria tela: o Unity guarda a última, e a de uma janela deixaria a tela cheia borrada.
 */
static void apply_scale(void) {
    void (*set)(int, int, int, int) = unity("UnityEngine.Screen::SetResolution");
    int (*get)(void) = unity("UnityEngine.Screen::get_width");
    int width = (int)(GetSystemMetrics(SM_CXSCREEN) * scale + 0.5), height = (int)(GetSystemMetrics(SM_CYSCREEN) * scale + 0.5);
    if (set && (!get || get() != width || covers_screen(game) != 1)) set(width, height, 1, 0);
}

static void toggle_fullscreen(void) {
    void (*size)(int, int, int, int) = unity("UnityEngine.Screen::SetResolution");
    if (covers_screen(game) != 1) apply_scale();
    else if (size) size(GetSystemMetrics(SM_CXSCREEN) * 3 / 4, GetSystemMetrics(SM_CYSCREEN) * 3 / 4, 3, 0);
}

/** Ajustes de qualidade do Unity; -1 deixa o do jogo. Ele os refaz ao trocar de lugar: são conferidos de tempos em tempos. */
static int shadow = -1, texture = -1; // sombra: 0 a 3, e 4 sem nenhuma; textura: quantas vezes o tamanho cai pela metade
static void keep_quality(const char *name, int wanted) {
    char full[80];
    snprintf(full, sizeof full, "UnityEngine.QualitySettings::get_%s", name);
    int (*get)(void) = unity(full);
    memcpy(strstr(full, "::get") + 2, "set", 3);
    void (*set)(int) = unity(full);
    if (get && set && get() != wanted) set(wanted);
}
static void apply_quality(void) {
    if (shadow >= 0) keep_quality("shadows", shadow == 4 ? 0 : 2);
    if (shadow >= 0 && shadow < 4) keep_quality("shadowResolution", shadow);
    if (texture >= 0) keep_quality("masterTextureLimit", texture);
}

static void read_picture(void) {
    wchar_t file[1000];
    char line[200];
    DWORD size = GetEnvironmentVariableW(L"LAUNCHER_FRAMES", file, 1000);
    FILE *from = size && size < 1000 ? _wfopen(file, L"r") : NULL;
    scale = 1;
    while (from && fgets(line, sizeof line, from)) {
        if (!strncmp(line, "screen_scale=", 13)) scale = atof(line + 13);
        if (!strncmp(line, "shadow_resolution=", 18)) shadow = !strncmp(line + 18, "off", 3) ? 4 : atoi(line + 18) & 3;
        if (!strncmp(line, "texture_detail=", 15)) texture = atoi(line + 15) & 3;
    }
    if (from) fclose(from);
    if (scale < 0.25 || scale > 1) scale = 1;
    if (covers_screen(game) == 1) apply_scale();
    apply_quality();
}

// ---------- Menu ----------
static int anything_held(void) {
    PadState state;
    if (key_held()) return 1;
    for (DWORD user = 0; real_state && user < 4; user++) if (!real_state(user, &state) && state.buttons) return 1;
    void (*update)(void) = real_button ? (void *)GetProcAddress(GetModuleHandleW(L"SDL2.dll"), "SDL_GameControllerUpdate") : NULL;
    if (update) update();
    for (int pad = 0; real_button && pad < MAX_PADS && pads[pad]; pad++)
        for (int button = 0; button < SDL_BUTTONS; button++) if (real_button(pads[pad], button)) return 1;
    return 0;
}

/** Atende a janela, que assim continua respondendo ao Windows. O que é tecla ou mouse para em window_proc. */
static void drain(void) {
    MSG message;
    while (PeekMessageW(&message, NULL, 0, 0, PM_REMOVE)) {
        if (message.message == WM_QUIT) { PostQuitMessage((int)message.wParam); quitting = 2; return; }
        DispatchMessageW(&message);
    }
}

/** Ordens do launcher. Devolve 1 se o jogo deve continuar. */
static int command(const char *line) {
    int scan, wait;
    if (!strcmp(line, "resume")) return 1;
    if (!strcmp(line, "menu")) { menu_wanted = 1; menu_after = 0; }
    else if (!strcmp(line, "quit")) { quitting = 1; return 1; }
    else if (!strcmp(line, "reload")) read_picture();
    else if (sscanf(line, "volume %d", &volume) == 1) apply_volume();
    else if (sscanf(line, "tap %d %d", &scan, &wait) == 2) add_step(scan, 1, wait);
    return 0;
}

/** O jogo fica parado enquanto o menu do launcher está aberto: esta função só volta quando ele fecha. */
static void menu(void) {
    char line[1100];
    menu_wanted = 0;
    if (!ask_menu(game)) return;
    paused = 1;
    pause_sound(1);
    for (int done = 0, away = 0; !done && !quitting && linked();) {
        drain();
        watch_return(game, &away);
        while (!done && next_command(line, sizeof line)) done = command(line);
        if (!done) Sleep(8);
    }
    if (!quitting) take_focus(game);
    for (ULONGLONG start = GetTickCount64(); !quitting && GetTickCount64() - start < RELEASE_TIMEOUT_MS && anything_held();) { drain(); Sleep(8); }
    drain();
    pause_sound(0);
    paused = 0;
    menu_after = GetTickCount64() + 100;
    menu_wanted = 0; // um pedido que chegou com o menu já aberto
    tell("closed");
}

/** A cada quadro, entre um passo do jogo e outro. */
static void tick(void) {
    char line[1100];
    Step step;
    if (paused) return;
    if (!revealed && (playing || GetTickCount64() - opened_at > REVEAL_TIMEOUT_MS)) reveal();
    if (!volume_set && playing) apply_volume();
    static int picture_read;
    static ULONGLONG checked;
    if (playing && !picture_read) { picture_read = 1; read_picture(); }
    if (playing && GetTickCount64() - checked > 1000) { checked = GetTickCount64(); apply_quality(); }
    while (next_command(line, sizeof line)) command(line);
    if (take_step(&step) && step.scan == SCAN_F11) toggle_fullscreen();
    watch_window();
    if (menu_wanted && (!revealed || GetTickCount64() < menu_after)) menu_wanted = 0;
    if (menu_wanted && !step_count) menu();
    if (quitting == 1) { quitting = 2; PostMessageW(game, WM_CLOSE, 0, 0); } // o jogo termina de salvar antes de fechar
}

static int is_menu_key(WPARAM key) { return key == VK_ESCAPE || key == VK_F1; }

/** Tecla do menu vinda pela leitura direta do teclado: 1 apertada, -1 solta. */
static int raw_menu_key(LPARAM handle) {
    RAWINPUT input;
    UINT size = sizeof input;
    if (GetRawInputData((HRAWINPUT)handle, RID_INPUT, &input, &size, sizeof input.header) == (UINT)-1) return 0;
    if (input.header.dwType != RIM_TYPEKEYBOARD || !is_menu_key(input.data.keyboard.VKey)) return 0;
    return input.data.keyboard.Flags & RI_KEY_BREAK ? -1 : 1;
}

static LRESULT CALLBACK window_proc(HWND window, UINT message, WPARAM wide, LPARAM value) {
    static int raw_down;
    if (message == WM_TIMER && wide == TIMER) { tick(); return 0; }
    if (linked()) switch (message) {
        case WM_KEYDOWN: case WM_SYSKEYDOWN:
            if (is_menu_key(wide) && !(value & 1 << 30)) menu_wanted = 1;
            if (paused || is_menu_key(wide)) return 0;
            break;
        case WM_KEYUP: case WM_SYSKEYUP:
            if (is_menu_key(wide)) return 0;
            break;
        case WM_CHAR: case WM_SYSCHAR:
            if (paused || wide == VK_ESCAPE) return 0;
            break;
        case WM_INPUT: {
            int key = raw_menu_key(value);
            if (key > 0 && !raw_down) menu_wanted = 1;
            if (key) raw_down = key > 0;
            if (paused || key) return DefWindowProcW(window, message, wide, value);
            break;
        }
        case WM_CLOSE:
            if (!quitting) tell("closing");
            quitting = 2;
            break;
        default:
            if (paused && message >= WM_MOUSEFIRST && message <= WM_MOUSELAST) return 0;
    }
    return CallWindowProcW(game_proc, window, message, wide, value);
}

/** Espera o jogo criar a janela, esconde-a até haver imagem e passa a receber o que chega a ela. */
static DWORD WINAPI wait_window(void *unused) {
    (void)unused;
    window_class = L"UnityWndClass";
    while (!find_window(window_class, 0)) Sleep(2);
    window_opened();
    game = main_window;
    if (!game) return 0;
    const char *title = window_title("");
    wchar_t wide[200];
    if (*title && MultiByteToWideChar(CP_UTF8, 0, title, -1, wide, 200)) SetWindowTextW(game, wide);
    game_proc = (WNDPROC)GetWindowLongPtrW(game, GWLP_WNDPROC);
    SetWindowLongPtrW(game, GWLP_WNDPROC, (LONG_PTR)window_proc);
    SetTimer(game, TIMER, TICK_MS, NULL);
    return 0;
}

/** A única função da biblioteca do Windows sem para onde repassar: instala arquivos do Windows 3.1, e ninguém a usa. */
__declspec(dllexport) DWORD WINAPI VerInstallFileA(DWORD flags, LPSTR a, LPSTR b, LPSTR c, LPSTR d, LPSTR e, LPSTR f, PUINT size) { (void)flags; (void)a; (void)b; (void)c; (void)d; (void)e; (void)f; (void)size; return 0x8000; }
__declspec(dllexport) DWORD WINAPI VerInstallFileW(DWORD flags, LPWSTR a, LPWSTR b, LPWSTR c, LPWSTR d, LPWSTR e, LPWSTR f, PUINT size) { (void)flags; (void)a; (void)b; (void)c; (void)d; (void)e; (void)f; (void)size; return 0x8000; }

BOOL WINAPI DllMain(HINSTANCE self, DWORD reason, LPVOID reserved) {
    (void)reserved;
    if (reason != DLL_PROCESS_ATTACH) return TRUE;
    DisableThreadLibraryCalls(self);
    char value[16];
    wchar_t program[1024];
    // O auxiliar do Unity que registra travamentos também carrega esta biblioteca, e ficaria com o canal do jogo.
    if (GetModuleFileNameW(NULL, program, 1024) && wcsstr(program, L"UnityCrashHandler")) return TRUE;
    link_launcher();
    if (!linked()) return TRUE;
    if (GetEnvironmentVariableA("LAUNCHER_VOLUME", value, sizeof value)) volume = atoi(value);
    join_launcher();
    LONG (NTAPI *watch)(ULONG, void *, void *, void **) = (void *)GetProcAddress(GetModuleHandleW(L"ntdll.dll"), "LdrRegisterDllNotification");
    void *cookie;
    if (watch) watch(0, (void *)library_loaded, NULL, &cookie);
    HANDLE thread = CreateThread(NULL, 0, wait_window, NULL, 0, NULL);
    if (thread) CloseHandle(thread);
    return TRUE;
}
