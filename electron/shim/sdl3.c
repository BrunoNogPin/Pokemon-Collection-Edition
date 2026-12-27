// Ponte entre o launcher e os jogos de Switch recompilados. Fica no lugar da SDL3.dll e repassa tudo à original
// (SDL3_launcher.dll), menos a leitura de eventos e botões, a janela e o som. Os cinco programas têm a mesma base
// (LAS Recomp) e exportam as funções usadas aqui: renderer_present_count, menu_is_open, settings_load e settings_save, rt_reboot_requested.
//   - Start, Esc, F1 e o botão Guia abrem o menu do launcher, com o jogo parado. Segurar Start manda o "+" do jogo;
//   - "reload" faz o programa reler o larecomp.ini, para as mudanças do menu valerem na hora;
//   - LAUNCHER_FRAMES=<arquivo>: quadros extras, desenhados pela ponte (framegen.h);
//   - LAUNCHER_RAM_MB=<n>: a memória que o programa enxerga. No preparo, ele abre menos compiladores do que o PC aguenta;
//   - LAUNCHER_RUN_EDGE (Let's Go): o direcional quase no fim do curso já vale como no fim (SDL_GetGamepadAxis);
//   - a tela inicial do próprio programa nunca aparece: voltar a ela fecha o jogo e devolve a pessoa ao launcher.
#include "common.h"
#include <math.h>

enum { QUIT = 0x100, KEYDOWN = 0x300, KEYUP = 0x301, TEXT = 0x303, MOUSE_FIRST = 0x400, MOUSE_LAST = 0x403, PADAXIS = 0x650, PADDOWN = 0x651, PADUP = 0x652 };
enum { SCAN_ESCAPE = 41, SCAN_F1 = 58, SCAN_F9 = 66, SCAN_F10 = 67, SCAN_F12 = 69 };
enum { PAD_BACK = 4, PAD_GUIDE = 5, PAD_START = 6, PAD_BUTTONS = 15 };
#define HIDDEN 8                 // SDL_WINDOW_HIDDEN
#define HOLD_MS 350              // Start mais longo que isto é o "+" do jogo
#define REVEAL_TIMEOUT_MS 300000 // a primeira abertura prepara os shaders por minutos antes do primeiro quadro
#define MAX_KEPT 256
#define MAX_AXES 32
#define MAX_PADS 8
#define MAX_STREAMS 8
#define REBOOT_TITLE 2

typedef union {
    uint32_t type;
    struct { uint32_t type, reserved; uint64_t time; uint32_t window, which; int32_t scancode; uint32_t key; uint16_t mod, raw; uint8_t down, repeat; } key;
    struct { uint32_t type, reserved; uint64_t time; uint32_t which; uint8_t button, down; } pad;
    struct { uint32_t type, reserved; uint64_t time; uint32_t which; uint8_t axis, pad[3]; int16_t value; } axis;
    uint8_t raw[128];
} Event;

static uint8_t (*real_wait)(Event *, int32_t);
static uint8_t (*real_poll)(Event *);
static uint8_t (*real_button)(void *, int);
static int16_t (*real_axis)(void *, int);
static void *(*real_window)(const char *, int, int, uint64_t);
static void *(*real_stream)(uint32_t, const void *, void *, void *);
static void (*real_destroy)(void *);
static uint8_t (*real_show)(void *);
static void (*release_keys)(void);
static uint8_t (*pause_stream)(void *);
static uint8_t (*resume_stream)(void *);
static uint8_t (*set_hint)(const char *, const char *);
static int (*real_ram)(void);
static uint32_t (*key_from_scancode)(int32_t, uint16_t, uint8_t);

static uint64_t (*game_frames)(void);
static uint8_t (*native_menu)(void);
static void (*settings_load)(void);
static void (*settings_save)(void);
static int (*reboot_requested)(void);

static int menu_wanted, quitting, playing;
static ULONGLONG menu_after;
static volatile LONG paused;
static DWORD window_thread;

static int in_native_menu(void) { return native_menu && native_menu(); }

// ---------- Pausa: o jogo espera ao entregar um quadro, e o som para na caixa ----------
static void *streams[MAX_STREAMS];

static void wait_paused(void) { while (paused && GetCurrentThreadId() != window_thread) Sleep(4); }
#include "framegen.h"

__declspec(dllexport) void *SDL_OpenAudioDeviceStream(uint32_t device, const void *spec, void *callback, void *data) {
    void *stream = real_stream(device, spec, callback, data);
    for (int i = 0; stream && i < MAX_STREAMS; i++) if (!streams[i]) { streams[i] = stream; break; }
    return stream;
}

__declspec(dllexport) void SDL_DestroyAudioStream(void *stream) {
    for (int i = 0; i < MAX_STREAMS; i++) if (streams[i] == stream) streams[i] = NULL;
    real_destroy(stream);
}

static void set_paused(int value) {
    paused = value;
    for (int i = 0; i < MAX_STREAMS; i++) if (streams[i]) (value ? pause_stream : resume_stream)(streams[i]);
}

// ---------- Configurações ----------
/** settings_load só lê o arquivo uma vez. Ela começa por "if (loaded) return; loaded = true;": acha essa marca pelo código. */
static uint8_t *loaded_mark(void) {
    uint8_t *code = (uint8_t *)settings_load;
    for (int at = 0; code && at < 256; at++) {
        if (code[at] != 0x80 || code[at + 1] != 0x3D || code[at + 6] != 0) continue; // cmp byte [mark], 0
        uint8_t *mark = code + at + 7 + *(int32_t *)(code + at + 2);
        for (int next = at + 7; next < at + 71; next++) // mov byte [mark], 1
            if (code[next] == 0xC6 && code[next + 1] == 0x05 && code[next + 6] == 1 && code + next + 7 + *(int32_t *)(code + next + 2) == mark) return mark;
    }
    return NULL;
}

static int reload_settings(void) {
    static uint8_t *mark;
    if (!mark) mark = loaded_mark();
    if (!mark) return 0;
    *mark = 0;
    settings_load();
    fg_read();
    return 1;
}

// ---------- Menu ----------
static void *pads[MAX_PADS];
static Event kept[MAX_KEPT], axes[MAX_AXES];
static int kept_count, axis_count;

static int is_input(uint32_t type) {
    return type == KEYDOWN || type == PADDOWN || type == PADAXIS || type == TEXT || (type >= MOUSE_FIRST && type <= MOUSE_LAST);
}

static void keep(const Event *event) { if (kept_count < MAX_KEPT) kept[kept_count++] = *event; }

/** Atende a janela sem deixar nada chegar ao jogo; o que ele precisa saber depois fica guardado. */
static void drain(void) {
    Event event;
    while (real_poll(&event)) {
        if (event.type == QUIT) { quitting = 1; continue; }
        if (event.type == PADAXIS) { // só a última posição de cada direcional interessa
            int at = 0;
            while (at < axis_count && (axes[at].axis.which != event.axis.which || axes[at].axis.axis != event.axis.axis)) at++;
            if (at < MAX_AXES) { axes[at] = event; if (at == axis_count) axis_count++; }
        }
        if (!is_input(event.type)) keep(&event);
    }
}

static int anything_held(void) {
    if (key_held()) return 1;
    for (int pad = 0; pad < MAX_PADS && pads[pad]; pad++)
        for (int button = 0; button < PAD_BUTTONS; button++) if (real_button(pads[pad], button)) return 1;
    return 0;
}

/** Ordens do launcher. Devolve 1 se o jogo deve continuar. */
static int command(const char *line) {
    int scan, wait;
    if (!strcmp(line, "resume")) return 1;
    if (!strcmp(line, "menu")) { menu_wanted = 1; menu_after = 0; }
    else if (!strcmp(line, "quit")) { quitting = 1; return 1; }
    else if (!strcmp(line, "frames")) tell("frames %d %u %u %u %.1f %.0f %.0f %.0f", fg.ready, fg.given, fg.drawn, fg.missed, fg.period, fg.refresh, fg.game_rate, fg.screen_rate); // para os testes
    else if (!strcmp(line, "reload")) tell("reloaded %d", reload_settings());
    else if (sscanf(line, "tap %d %d", &scan, &wait) == 2) { add_step(scan, 1, wait); add_step(scan, 0, 90); }
    return 0;
}

/** O jogo fica parado enquanto o menu do launcher está aberto. */
static void menu(void) {
    char line[1100];
    HWND window = own_window();
    menu_wanted = 0;
    if (!ask_menu(window)) return;
    set_paused(1);
    for (int done = 0, away = 0; !done && !quitting && linked();) {
        drain();
        watch_return(window, &away);
        while (!done && next_command(line, sizeof line)) done = command(line);
        if (!done) Sleep(8);
    }
    if (!quitting) take_focus(window);
    ULONGLONG start = GetTickCount64();
    while (!quitting && GetTickCount64() - start < RELEASE_TIMEOUT_MS) { drain(); if (!anything_held()) break; Sleep(8); }
    release_keys(); // uma tecla solta com o menu na frente ficaria apertada para o jogo, e o próximo Esc seria tomado por repetição
    drain();
    for (int i = 0; i < axis_count; i++) keep(&axes[i]);
    axis_count = 0;
    set_paused(0);
    menu_after = GetTickCount64() + 100;
    menu_wanted = 0; // um pedido que chegou com o menu já aberto
    tell("closed");
}

// ---------- Start: um toque é o menu; segurado, é o "+" do jogo ----------
static ULONGLONG start_at;
static int start_passed, back_held;
static Event start_event;

/** O evento deve chegar ao jogo? */
static int passes(Event *event) {
    if (!linked() || !revealed) return 1;
    if (event->type == QUIT) { quitting = 2; tell("closing"); return 1; }
    if (in_native_menu()) { start_at = 0; return 1; }
    if (event->type == KEYDOWN || event->type == KEYUP) {
        int scan = event->key.scancode;
        if (scan == SCAN_F9 || scan == SCAN_F10 || scan == SCAN_F12) return 0; // painéis de teste e configurações do próprio programa
        if (scan != SCAN_ESCAPE && scan != SCAN_F1) return 1;
        if (event->type == KEYDOWN && !event->key.repeat) menu_wanted = 1;
        return 0;
    }
    if (event->type != PADDOWN && event->type != PADUP) return 1;
    int down = event->type == PADDOWN;
    if (event->pad.button == PAD_GUIDE) { if (down) menu_wanted = 1; return 0; }
    // "+" e "−" juntos abrem o menu do próprio programa: com um deles apertado, o outro não passa.
    if (event->pad.button == PAD_BACK) { if (down && start_passed) return 0; back_held = down; return 1; }
    if (event->pad.button != PAD_START) return 1;
    if (down && back_held) return 0;
    if (down) { start_at = GetTickCount64(); start_event = *event; return 0; }
    if (start_passed) { start_passed = 0; return 1; }
    if (start_at) menu_wanted = 1;
    start_at = 0;
    return 0;
}

__declspec(dllexport) uint8_t SDL_GetGamepadButton(void *pad, int button) {
    for (int i = 0; i < MAX_PADS && pads[i] != pad; i++) if (!pads[i]) { pads[i] = pad; break; }
    if (linked() && !in_native_menu() && (button == PAD_GUIDE || (button == PAD_START && !start_passed))) return 0;
    return real_button(pad, button);
}

// ---------- Let's Go: correr sem tropeçar ----------
// Esse jogo só corre com o direcional a 99% do curso, o que o Joy-Con dá ao encostar na borda. Num controle comum a leitura
// treme em volta disso, e cada troca entre correr e andar freia o personagem. Aqui a borda começa antes, e largar a corrida
// pede uma folga: assim um tremor não troca o passo.
#define RUN_FROM 0.80
#define RUN_UNTIL 0.70
static int runs_at_edge;

__declspec(dllexport) int16_t SDL_GetGamepadAxis(void *pad, int axis) {
    static int running;
    int16_t value = real_axis(pad, axis);
    if (!runs_at_edge || axis < 0 || axis > 1) return value; // 0 e 1: o direcional esquerdo
    double x = real_axis(pad, 0), y = real_axis(pad, 1), length = sqrt(x * x + y * y);
    running = length >= (running ? RUN_UNTIL : RUN_FROM) * 32767;
    return running ? (int16_t)lround(value / length * 32767) : value;
}

__declspec(dllexport) int SDL_GetSystemRAM(void) {
    char value[16];
    DWORD size = GetEnvironmentVariableA("LAUNCHER_RAM_MB", value, sizeof value);
    return size && size < sizeof value ? atoi(value) : real_ram();
}

/** O que a ponte tem a entregar antes dos eventos de verdade. */
static int own_event(Event *event) {
    Step step;
    if (kept_count) {
        *event = kept[0];
        memmove(kept, kept + 1, --kept_count * sizeof *kept);
        return 1;
    }
    if (take_step(&step)) {
        memset(event, 0, sizeof *event);
        event->key.type = step.down ? KEYDOWN : KEYUP;
        event->key.scancode = step.scan;
        event->key.key = key_from_scancode(step.scan, 0, 1);
        event->key.down = (uint8_t)step.down;
        return 1;
    }
    if (start_at && back_held) start_at = 0;
    if (start_at && GetTickCount64() - start_at >= HOLD_MS) {
        start_at = 0;
        start_passed = 1;
        *event = start_event;
        return 1;
    }
    if (quitting == 1) {
        quitting = 2;
        memset(event, 0, sizeof *event);
        event->type = QUIT;
        return 1;
    }
    return 0;
}

/** O programa quer voltar à tela inicial dele: a janela some e o launcher assume. */
static int leaving(void) {
    if (quitting != 3 && !(linked() && reboot_requested && reboot_requested() == REBOOT_TITLE)) return 0;
    if (quitting != 3) { quitting = 3; tell("closing"); set_cloak(own_window(), TRUE); }
    return 1;
}

/** Laço principal do jogo. Fora dele (início e desmontagem), o programa usa SDL_PollEvent. */
__declspec(dllexport) uint8_t SDL_WaitEventTimeout(Event *event, int32_t timeout) {
    char line[1100];
    if (!event) return real_wait(event, timeout);
    playing = 1;
    window_thread = GetCurrentThreadId();
    if (!revealed && ((game_frames && game_frames() > 1) || !linked() || GetTickCount64() - opened_at > REVEAL_TIMEOUT_MS)) {
        reveal();
        if (linked() && settings_save) settings_save(); // o menu do launcher lê do arquivo, que assim traz todas as opções
    }
    while (next_command(line, sizeof line)) command(line);
    watch_window();
    leaving();
    for (;;) {
        if (menu_wanted && GetTickCount64() < menu_after) menu_wanted = 0;
        if (menu_wanted && !step_count) menu();
        if (own_event(event)) return 1;
        if (!real_wait(event, timeout)) return 0;
        if (passes(event)) return 1;
        timeout = 0;
    }
}

__declspec(dllexport) uint8_t SDL_PollEvent(Event *event) {
    static int told;
    if (event && playing && leaving() && !told) {
        told = 1;
        memset(event, 0, sizeof *event);
        event->type = QUIT;
        return 1;
    }
    return real_poll(event);
}

__declspec(dllexport) void *SDL_CreateWindow(const char *title, int width, int height, uint64_t flags) {
    if (linked() && set_hint) set_hint("SDL_WINDOW_ACTIVATE_WHEN_SHOWN", "0"); // quem a traz para a frente é o reveal
    int hide = linked() && !revealed && !(flags & HIDDEN);
    void *window = real_window(window_title(title), width, height, hide ? flags | HIDDEN : flags);
    if (window && hide) { window_opened(); real_show(window); }
    return window;
}

BOOL WINAPI DllMain(HINSTANCE self, DWORD reason, LPVOID reserved) {
    (void)self; (void)reserved;
    if (reason != DLL_PROCESS_ATTACH) return TRUE;
    HMODULE sdl = LoadLibraryW(L"SDL3_launcher.dll"), program = GetModuleHandleW(NULL);
    if (!sdl) return FALSE;
#define REAL(target, name) target = (void *)GetProcAddress(sdl, name)
    REAL(real_wait, "SDL_WaitEventTimeout");
    REAL(real_poll, "SDL_PollEvent");
    REAL(real_button, "SDL_GetGamepadButton");
    REAL(real_axis, "SDL_GetGamepadAxis");
    REAL(real_window, "SDL_CreateWindow");
    REAL(real_show, "SDL_ShowWindow");
    REAL(release_keys, "SDL_ResetKeyboard");
    REAL(real_stream, "SDL_OpenAudioDeviceStream");
    REAL(real_destroy, "SDL_DestroyAudioStream");
    REAL(pause_stream, "SDL_PauseAudioStreamDevice");
    REAL(resume_stream, "SDL_ResumeAudioStreamDevice");
    REAL(set_hint, "SDL_SetHint");
    REAL(real_ram, "SDL_GetSystemRAM");
    REAL(key_from_scancode, "SDL_GetKeyFromScancode");
    game_frames = (void *)GetProcAddress(program, "renderer_present_count");
    native_menu = (void *)GetProcAddress(program, "menu_is_open");
    settings_load = (void *)GetProcAddress(program, "settings_load");
    settings_save = (void *)GetProcAddress(program, "settings_save");
    reboot_requested = (void *)GetProcAddress(program, "rt_reboot_requested");
    link_launcher();
    join_launcher();
    runs_at_edge = GetEnvironmentVariableA("LAUNCHER_RUN_EDGE", NULL, 0) > 0;
    if (linked()) fg_install();
    return real_wait && real_poll && real_button && real_axis && real_window && real_show && real_stream && real_destroy && pause_stream && resume_stream && key_from_scancode && release_keys && real_ram;
}
