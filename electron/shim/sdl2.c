// Ponte entre o launcher e os programas do FullDex (DS, GBA e 3DS). Fica no lugar da SDL2.dll e repassa tudo à original
// (SDL2_fulldex.dll), menos a leitura de eventos, botões e som. Serve para:
//   - LAUNCHER_PIPE (common.h): Start/Esc param o jogo e abrem o menu do launcher, que responde com ordens (ver "command");
//   - LAUNCHER_ENGINE=ds|gba|gb|3ds: o que muda em cada um. No GBA, X do controle é o START do jogo. O gb é o Game Boy em
//     tela larga, no nosso FullDex (forks/README.md): igual ao GBA, menos onde fica a memória;
//   - LAUNCHER_FULLSCREEN=1: no 3DS, aperta F11 assim que o jogo abre (os outros leem do arquivo de configurações);
//   - LAUNCHER_RESUME=<arquivo> (3DS): volta para esse estado ao abrir;
//   - LAUNCHER_STATE=<arquivo> (3DS): guarda um estado ao fechar.
//   - LAUNCHER_KEYS e LAUNCHER_PADS (3DS): "a:b,a:b...". O programa não deixa trocar os controles, então a troca é aqui: a tecla ou o
//     botão "a" do programa passa a ser o "b" da pessoa. Teclas são códigos do SDL; botões também, mais 15 e 16 para os gatilhos.
// O programa de 3DS procura OMEGA_NX_SAVESTATE e OMEGA_NX_LOADSTATE ("quadro:arquivo") uma vez por quadro; respondemos na hora.
#include "common.h"

enum { QUIT = 0x100, WINDOW_EVENT = 0x200, KEYDOWN = 0x300, KEYUP = 0x301, TEXT = 0x303, MOUSE_FIRST = 0x400, MOUSE_LAST = 0x403, PADAXIS = 0x650, PADDOWN = 0x651, PADUP = 0x652, JOY_REMOVED = 0x606, PAD_REMOVED = 0x654 };
enum { SCAN_A = 27, SCAN_BACKSPACE = 42, SCAN_H = 11, SCAN_N = 17, SCAN_O = 18, SCAN_RETURN = 40, SCAN_ESCAPE = 41, SCAN_F11 = 68 };
enum { PAD_BACK = 4, PAD_GUIDE = 5, PAD_START = 6, PAD_LSTICK = 7, PAD_RSTICK = 8, PAD_BUTTONS = 15, AXIS_LT = 4, AXIS_RT = 5 };
#define HIDDEN 8                 // SDL_WINDOW_HIDDEN
#define RESUME_FRAME 30          // o jogo já ligou, mas ainda está na tela preta
#define FRAME_MARGIN 2
#define SAVE_TIMEOUT_MS 6000
#define REVEAL_TIMEOUT_MS 10000 // janela sem nenhum quadro
#define MAX_KEPT 64
#define MAX_PADS 8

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
static int16_t (*real_axis)(void *, int);
static int (*real_queue)(uint32_t, const void *, uint32_t);
static uint32_t (*real_open)(const char *, int, const void *, void *, int);
static int32_t (*key_from_scancode)(int32_t);
static void *(*real_window)(const char *, int, int, int, int, uint32_t);
static void (*real_present)(void *);
static void (*real_show)(void *);
static void (*release_keys)(void);
static DWORD (WINAPI *real_getenv)(LPCWSTR, LPWSTR, DWORD);

static enum { DS, GBA, N3DS } engine;
static int game_boy; // com engine == GBA
static int menu_wanted, quitting, fullscreen;
static ULONGLONG menu_after;

// ---------- Estados (3DS) ----------
static wchar_t state_file[1024], temporary[1040], load_file[1024], slot_file[1024];
static volatile LONG64 frame = -1, save_at, load_at;
static volatile LONG wanted, paused;
static DWORD window_thread;
static ULONGLONG asked_at;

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

// ---------- Controles trocados (3DS) ----------
enum { PAD_LT = 15, PAD_RT = 16, PAD_INPUTS = 17, PRESSED = 32767, HALFWAY = 8000 };
static short key_source[512], pad_source[PAD_INPUTS]; // para cada tecla ou botão do programa, o da pessoa
static uint8_t key_moved[512], key_taken[512];         // teclas que entram na troca; as que só a pessoa usa não valem pela posição original
static int keys_moved, pads_moved;

static void read_moves(const wchar_t *name, short *source, int count, int *moved) {
    wchar_t text[1024];
    for (int i = 0; i < count; i++) source[i] = (short)i;
    DWORD length = GetEnvironmentVariableW(name, text, 1024);
    if (!length || length >= 1024) return;
    for (wchar_t *part = text; part; part = wcschr(part, L',')) {
        int to, from;
        if (*part == L',') part++;
        if (swscanf(part, L"%d:%d", &to, &from) != 2 || to < 0 || to >= count || from < 0 || from >= count) continue;
        source[to] = (short)from;
        *moved = 1;
    }
}

static void *pads[MAX_PADS];

static int pad_pressed(void *pad, int input) {
    return input < PAD_LT ? real_button(pad, input) : real_axis(pad, input == PAD_LT ? AXIS_LT : AXIS_RT) > HALFWAY;
}

/** As teclas como o programa as espera. Uma que a pessoa usa para outra ação deixa de valer pela posição original. */
static void move_keys(uint8_t *keys) {
    uint8_t real[512];
    memcpy(real, keys, sizeof real);
    for (int i = 0; i < 512; i++) if (key_moved[i]) keys[i] = key_taken[i] ? 0 : real[key_source[i]];
}

/**
 * O programa não entrega o START e o SELECT ao jogo: as teclas deles abrem a pausa própria, que fica preta atrás da nossa. Então o START
 * da pessoa vale pelo A, que é o que o "PRESS START" aceita, e o SELECT não faz nada. O reinício do launcher segura as duas de verdade.
 */
static int no_pause(int scan) { return engine != N3DS ? scan : scan == SCAN_RETURN ? SCAN_A : scan == SCAN_BACKSPACE ? -1 : scan; }

/** A tecla do programa que esta aciona; -1 se nenhuma. */
static int moved_key(int scan) {
    if (!keys_moved || scan < 0 || scan >= 512 || !key_moved[scan]) return scan;
    for (int i = 0; i < 512; i++) if (key_moved[i] && !key_taken[i] && key_source[i] == scan) return i;
    return -1;
}

// ---------- Teclas apertadas pelo launcher ----------
static uint8_t forced[512];

/**
 * Sun e Moon: o programa só mostra os menus deles com a tela de baixo ligada (ZL), e a desliga sozinho ao trocar de cena.
 * A ponte a liga sempre que ela some, e a nossa peça de telas (usumfix_map) põe os menus por cima do jogo; o ZL da pessoa
 * mostra ou esconde só o mapa. Na batalha, o ZL do programa é outro (troca as telas de lugar): lá ele fica como é.
 */
enum { SCAN_BOTTOM = 30, BOTTOM_FRAME = 60 };
static int (*screens_map)(int turn);
static int bottom_down, bottom_held;

static int own_screens(void) { return screens_map && screens_map(0); }

/** O jogo está numa batalha? O programa escreve a cena em data/log.txt a cada troca; lê só o que chegou desde a última vez. */
static int in_battle(void) {
    static const char mark[] = "] scene: ";
    static long seen;
    static int battle;
    static LONG64 next;
    char text[4097], *at;
    if (frame < next) return battle;
    next = frame + 10;
    FILE *log = _wfopen(L"data\\log.txt", L"rb");
    if (!log) return battle;
    size_t length;
    while (!fseek(log, seen, SEEK_SET) && (length = fread(text, 1, sizeof text - 1, log)) > 0) {
        text[length] = 0;
        char *end = strrchr(text, '\n'); // uma linha pela metade fica para a próxima leitura
        if (!end) { if (length < sizeof text - 1) break; end = text + length - 1; }
        end[0] = 0;
        for (at = text; (at = strstr(at, mark)); ) { at += sizeof mark - 1; battle = !strncmp(at, "Battle", 6); }
        seen += (long)(end - text) + 1;
    }
    fclose(log);
    return battle;
}

static void key_event(Event *event, int scan, int down) {
    memset(event, 0, sizeof *event);
    event->key.type = down ? KEYDOWN : KEYUP;
    event->key.state = (uint8_t)down;
    event->key.scancode = scan;
    event->key.sym = key_from_scancode(scan);
}

static int next_step(Event *event) {
    Step step;
    if (!take_step(&step)) return 0;
    forced[step.scan] = (uint8_t)step.down;
    int scan = moved_key(step.scan);
    key_event(event, scan < 0 ? step.scan : scan, step.down);
    return 1;
}

// ---------- Setas nos menus de batalha desenhados por nós (Ultra Sun e Ultra Moon) ----------
/**
 * No jogo, as setas são atalhos nos comandos (para baixo já foge) e os golpes são uma lista. Nos nossos menus eles ficam
 * lado a lado: a peça de telas (usumfix_key) diz o que cada aperto faz: 0 vai para o jogo, 1 fica com ela. Vale para teclado, direcional e analógico esquerdo.
 */
enum { STEER = 5, L_SCAN = 20, L_PAD = 9, STICK_ON = 16000, STICK_OFF = 11000 };
static const int steer_scan[STEER] = { 82, 81, 80, 79, 27 }, steer_pad[STEER] = { 11, 12, 13, 14, 1 }; // cima, baixo, esquerda, direita, A do programa
static int (*screens_key)(int key);
static uint8_t steer_was[STEER], steer_kept[STEER], stick_on[STEER];

static int steer_pressed(const uint8_t *keys, int key) {
    if (keys[steer_scan[key]]) return 1;
    int pressed = 0;
    if (key < 4) stick_on[key] = 0;
    for (int i = 0; i < MAX_PADS && pads[i]; i++) {
        pressed |= pad_pressed(pads[i], pads_moved ? pad_source[steer_pad[key]] : steer_pad[key]);
        if (key == 4) continue;
        int value = real_axis(pads[i], key < 2 ? 1 : 0), limit = steer_was[key] ? STICK_OFF : STICK_ON;
        if (key & 1 ? value > limit : value < -limit) stick_on[key] = 1;
    }
    return pressed || (key < 4 && stick_on[key]);
}

static int l_held(const uint8_t *keys) {
    int held = keys[L_SCAN];
    for (int i = 0; i < MAX_PADS && pads[i]; i++) held |= pad_pressed(pads[i], pads_moved ? pad_source[L_PAD] : L_PAD);
    return held;
}

static void steer(void) {
    if (!screens_key) return;
    uint8_t keys[512] = { 0 };
    int total = 0;
    const uint8_t *real = real_keys(&total);
    if (real && !step_count) memcpy(keys, real, total < 512 ? total : 512);
    if (keys_moved) move_keys(keys);
    for (int key = 0; key < STEER; key++) {
        int now = !step_count && steer_pressed(keys, key);
        if (now && !steer_was[key]) {
            int info = key == 4 && l_held(keys); // L + A: os detalhes do golpe
            steer_kept[key] = (uint8_t)screens_key(info ? 5 : key);
        }
        if (!now) steer_kept[key] = 0;
        steer_was[key] = (uint8_t)now;
    }
}

static int kept_key(int scan) {
    for (int key = 0; key < STEER; key++) if (steer_scan[key] == scan) return steer_kept[key];
    return 0;
}
static int kept_button(int button) {
    for (int key = 0; key < STEER; key++) if (steer_pad[key] == button) return steer_kept[key];
    return 0;
}

/** Liga a tela de baixo: aperta e solta o ZL do programa, com alguns quadros entre um e outro. */
static int bottom_event(Event *event) {
    static LONG64 next = BOTTOM_FRAME;
    if (frame < next || (!bottom_down && (!screens_map || screens_map(0) != 1 || in_battle()))) return 0;
    bottom_down = !bottom_down;
    next = frame + (bottom_down ? 4 : BOTTOM_FRAME);
    key_event(event, SCAN_BOTTOM, bottom_down);
    return 1;
}

// ---------- Memória do jogo, para a Pokédex e o Companion ----------
static int readable(const MEMORY_BASIC_INFORMATION *info) {
    return info->State == MEM_COMMIT && info->Protect == PAGE_READWRITE; // sem as áreas da placa de vídeo, lentas de ler
}

/**
 * Próxima área de memória que pode ser a do jogo, a partir de *at; NULL quando acabam.
 * GBA: o bloco de 256 + 32 KB do mGBA. Game Boy: blocos de 32 KB, entre eles a memória do jogo. DS: blocos de 4 a 33 MB com a marca da Pokédex (0xBEEFCAFE).
 */
static uint8_t *next_area(uint8_t **at, DWORD *length) {
    MEMORY_BASIC_INFORMATION info;
    while (VirtualQuery(*at, &info, sizeof info)) {
        SIZE_T size = info.RegionSize;
        *at = (uint8_t *)info.BaseAddress + size;
        if (!readable(&info)) continue;
        if (game_boy) { if (size != 0x8000 || info.Type != MEM_PRIVATE || info.AllocationBase != info.BaseAddress) continue; }
        else if (engine == GBA) { if (size < 0x40000 || size > 0x50000) continue; }
        else {
            if (size < 0x400000 || size > 0x2100000) continue;
            const uint32_t *words = info.BaseAddress;
            SIZE_T index = 0, total = size / 4;
            while (index < total && words[index] != 0xBEEFCAFE) index++;
            if (index == total) continue;
        }
        *length = (DWORD)size;
        return info.BaseAddress;
    }
    return NULL;
}

#define MAX_AREAS 16

/** Grava essas áreas num arquivo: [tamanho (4 bytes)][conteúdo] cada uma. */
static int dump_memory(const wchar_t *file) {
    HANDLE out = CreateFileW(file, GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
    if (out == INVALID_HANDLE_VALUE) return 0;
    int count = 0;
    DWORD length, written;
    for (uint8_t *at = NULL, *area; count < MAX_AREAS && (area = next_area(&at, &length)); count++)
        if (!WriteFile(out, &length, 4, &written, NULL) || !WriteFile(out, area, length, &written, NULL)) break;
    CloseHandle(out);
    return count;
}

/**
 * Muda trechos da memória do jogo, que está parado desde a cópia: [área, na ordem de dump_memory][posição][tamanho][bytes].
 * Só grava se todos couberem.
 */
static int patch_memory(const wchar_t *file) {
    uint8_t *areas[MAX_AREAS], *at = NULL;
    DWORD lengths[MAX_AREAS], size, got = 0;
    int count = 0;
    while (count < MAX_AREAS && (areas[count] = next_area(&at, &lengths[count]))) count++;
    HANDLE in = CreateFileW(file, GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING, 0, NULL);
    if (in == INVALID_HANDLE_VALUE) return 0;
    size = GetFileSize(in, NULL);
    uint8_t *data = size && size < 0x1000000 ? malloc(size) : NULL;
    int good = data && ReadFile(in, data, size, &got, NULL) && got == size;
    CloseHandle(in);
    for (int pass = 0; good && pass < 2; pass++)
        for (DWORD next = 0; good && next < size;) {
            uint32_t head[3];
            if (size - next < sizeof head) { good = 0; break; }
            memcpy(head, data + next, sizeof head);
            next += sizeof head;
            good = head[0] < (uint32_t)count && head[2] <= size - next && head[1] <= lengths[head[0]] && head[2] <= lengths[head[0]] - head[1];
            if (good && pass) memcpy(areas[head[0]] + head[1], data + next, head[2]);
            next += head[2];
        }
    free(data);
    return good;
}

#include "follower.h"
#include "battle.h"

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
static Event kept[MAX_KEPT];
static int kept_count;

static int anything_held(void) {
    if (key_held()) return 1;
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
    if (!strcmp(line, "menu")) { menu_wanted = 1; menu_after = 0; }
    else if (!strcmp(line, "quit")) { quitting = 1; return 1; }
    else if (sscanf(line, "guard %d", &value) == 1) guarded = value;
    else if (sscanf(line, "volume %d", &value) == 1) volume = value;
    else if (sscanf(line, "tap %d %d", &scan, &value) == 2) { add_step(scan, 1, value); add_step(scan, 0, 90); }
    else if (sscanf(line, "hold %d %d %d", &scan, &value, &wait) == 3) add_step(scan, value, wait);
    else if (!strncmp(line, "ram ", 4)) { to_wide(line + 4, file); tell("ram %d", dump_memory(file)); }
    else if (!strncmp(line, "patch ", 6)) { to_wide(line + 6, file); tell("patched %d", patch_memory(file)); }
    else if (!strncmp(line, "state ", 6)) { to_wide(line + 6, file); ask_state(file); return 1; }
    else if (!strncmp(line, "load ", 5)) { to_wide(line + 5, file); load_at = frame + FRAME_MARGIN; wcscpy(load_file, file); return 1; }
    return 0;
}

/** O jogo fica parado aqui dentro, no meio da leitura de eventos, enquanto o menu do launcher está aberto. */
static void menu(void) {
    char line[1100];
    HWND window = own_window();
    menu_wanted = 0;
    if (!ask_menu(window)) return;
    int done = 0, away = 0;
    window_thread = GetCurrentThreadId();
    paused = 1;
    while (!done && !quitting && linked()) {
        drain();
        watch_return(window, &away);
        while (!done && next_command(line, sizeof line)) done = command(line);
        if (!done) Sleep(8);
    }
    paused = 0;
    take_focus(window);
    ULONGLONG start = GetTickCount64();
    do { drain(); Sleep(8); } while (!quitting && GetTickCount64() - start < RELEASE_TIMEOUT_MS && anything_held());
    release_keys(); // uma tecla solta com o menu na frente ficaria apertada para o jogo, e o próximo Esc seria tomado por repetição
    drain();
    menu_after = GetTickCount64() + 100;
    menu_wanted = 0; // um pedido que chegou com o menu já aberto
    tell("closed");
}

/** Teclas que abrem o menu e os painéis do próprio FullDex: quem cuida disso é o menu do launcher. */
static int menu_key(int scan) {
    return scan == SCAN_ESCAPE || scan == SCAN_N || (engine == GBA && (scan == SCAN_H || scan == SCAN_O));
}

__declspec(dllexport) const uint8_t *SDL_GetKeyboardState(int *count) {
    static uint8_t keys[512];
    int total = 0;
    const uint8_t *real = real_keys(&total);
    if (count) *count = total;
    if (!real) return real;
    // Enquanto o launcher aperta teclas, as da pessoa não valem: juntas, poderiam escolher outra coisa no menu do FullDex.
    if (step_count) memset(keys, 0, sizeof keys);
    else memcpy(keys, real, total < 512 ? total : 512);
    if (linked()) for (int i = 0; i < 512; i++) if (menu_key(i)) keys[i] = 0;
    for (int i = 0; i < 512; i++) keys[i] |= forced[i];
    if (keys_moved) move_keys(keys);
    if (engine == N3DS && linked() && !step_count && !memchr(forced, 1, sizeof forced)) {
        keys[SCAN_A] |= keys[SCAN_RETURN];
        keys[SCAN_RETURN] = keys[SCAN_BACKSPACE] = 0;
    }
    steer();
    for (int key = 0; key < STEER; key++) if (steer_kept[key]) keys[steer_scan[key]] = 0;
    if (own_screens() && (bottom_down || !in_battle())) keys[SCAN_BOTTOM] = (uint8_t)bottom_down;
    return keys;
}

static int start_pad = -1, start_key = SCAN_RETURN, zoom = 1, sticks; // sticks: 1 o esquerdo, 2 o direito

static int menu_button(int button) {
    return button == PAD_START || button == PAD_GUIDE || (engine == N3DS && button == PAD_BACK);
}

/** O START do controle abre o menu; o do jogo fica em outro botão, que aperta a tecla dele. */
static int is_start(int button) { return engine != N3DS && button == start_pad; }

/** Clique dos analógicos: o FullDex abriria os painéis dele. No GBA, o direito afasta a câmera, se o zoom estiver ligado. */
static int stick_click(int button) {
    return engine != N3DS && (button == PAD_LSTICK || (engine == GBA && button == PAD_RSTICK && (!zoom || sticks & 2)));
}
/** O jogo ainda o vê apertado quando alguma ação usa o clique. */
static int dead_button(int button) { return stick_click(button) && !(sticks & (button == PAD_LSTICK ? 1 : 2)); }

__declspec(dllexport) uint8_t SDL_GameControllerGetButton(void *pad, int button) {
    for (int i = 0; i < MAX_PADS && pads[i] != pad; i++) if (!pads[i]) { pads[i] = pad; break; }
    if (linked() && (step_count || menu_button(button) || dead_button(button) || is_start(button))) return 0;
    steer();
    if (kept_button(button)) return 0;
    return pads_moved && button >= 0 && button < PAD_LT ? (uint8_t)pad_pressed(pad, pad_source[button]) : real_button(pad, button);
}

__declspec(dllexport) int16_t SDL_GameControllerGetAxis(void *pad, int axis) {
    if (screens_key && (axis == 0 || axis == 1)) {
        steer();
        int first = axis ? 0 : 2;
        if ((stick_on[first] && steer_kept[first]) || (stick_on[first + 1] && steer_kept[first + 1])) return 0;
    }
    int trigger = axis == AXIS_LT ? PAD_LT : axis == AXIS_RT ? PAD_RT : -1;
    if (trigger == PAD_LT && own_screens()) {
        static int battle;
        int held = pad_pressed(pad, pads_moved ? pad_source[PAD_LT] : PAD_LT);
        if (held && !bottom_held && !(battle = in_battle())) screens_map(1);
        bottom_held = held;
        return held && battle ? PRESSED : 0;
    }
    if (!pads_moved || trigger < 0 || pad_source[trigger] == trigger) return real_axis(pad, axis);
    return pad_pressed(pad, pad_source[trigger]) ? PRESSED : 0;
}

__declspec(dllexport) void *SDL_CreateWindow(const char *title, int x, int y, int width, int height, uint32_t flags) {
    static int themed_once;
    if (engine == DS && !themed_once++) theme_battle();
    int hide = linked() && !revealed && !(flags & HIDDEN);
    void *window = real_window(window_title(title), x, y, width, height, hide ? flags | HIDDEN : flags);
    if (window && hide) { window_opened(); real_show(window); }
    return window;
}

__declspec(dllexport) void SDL_RenderPresent(void *renderer) {
    static int frames;
    real_present(renderer);
    if (!revealed && ++frames > 1) reveal();
}

__declspec(dllexport) int SDL_PollEvent(Event *event) {
    char line[1100];
    if (!event) return real_poll(event);
    // O 3DS desenha em outra linha de execução, sem passar por aqui: valem os quadros dele. Se nada vier, a janela aparece assim mesmo.
    if (!revealed && (frame > 1 || (own_window() && GetTickCount64() - opened_at > REVEAL_TIMEOUT_MS))) reveal();
    check_state();
    watch_window();
    if (engine == GBA && !game_boy) fix_follower();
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
    steer();
    if (next_step(event) || bottom_event(event)) return 1;
    // Fechando: o estado do Quick Resume é pedido antes, e só depois de gravado o jogo recebe o aviso.
    if (quitting == 1) { quitting = 2; if (state_file[0] && frame > RESUME_FRAME * 2) ask_state(state_file); }
    if (quitting == 2 && !wanted) {
        quitting = 3;
        memset(event, 0, sizeof *event);
        event->type = QUIT;
        return 1;
    }
    while (real_poll(event)) {
        // O programa solta o controle desligado depois deste aviso; os que continuam voltam à lista na próxima leitura.
        if (event->type == JOY_REMOVED || event->type == PAD_REMOVED) memset(pads, 0, sizeof pads);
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
        if ((event->type == KEYDOWN || event->type == KEYUP) && menu_key(event->key.scancode)) continue;
        if (event->type == PADUP && menu_button(event->pad.button)) continue;
        if (engine == GBA && event->type == PADAXIS && event->axis.axis == AXIS_LT) continue;
        if (event->type == PADDOWN || event->type == PADUP) {
            int down = event->type == PADDOWN;
            if (is_start(event->pad.button)) {
                forced[start_key] = (uint8_t)down;
                key_event(event, start_key, down);
            } else if (stick_click(event->pad.button)) continue;
        }
        if ((keys_moved || engine == N3DS) && (event->type == KEYDOWN || event->type == KEYUP)) {
            int scan = no_pause(moved_key(event->key.scancode));
            if (scan < 0) continue;
            if (scan != event->key.scancode) { event->key.scancode = scan; event->key.sym = key_from_scancode(scan); }
        }
        if ((event->type == KEYDOWN || event->type == KEYUP) && event->key.scancode == SCAN_BOTTOM && own_screens() && !in_battle()) {
            if (event->type == KEYDOWN && !event->key.repeat) screens_map(1);
            continue;
        }
        steer();
        if ((event->type == KEYDOWN || event->type == KEYUP) && kept_key(event->key.scancode)) continue;
        if ((event->type == PADDOWN || event->type == PADUP) && kept_button(event->pad.button)) continue;
        return 1;
    }
    return 0;
}

// O FullDex avisa na tela que retomou o jogo. Com o texto vazio ele não desenha nada; os avisos de erro ficam.
static void silence(const char *text) {
    uint8_t *base = (uint8_t *)GetModuleHandleW(NULL);
    IMAGE_NT_HEADERS *nt = (IMAGE_NT_HEADERS *)(base + ((IMAGE_DOS_HEADER *)base)->e_lfanew);
    IMAGE_SECTION_HEADER *part = IMAGE_FIRST_SECTION(nt);
    size_t size = strlen(text) + 1;
    for (int i = 0; i < nt->FileHeader.NumberOfSections; i++, part++) {
        if (memcmp(part->Name, ".rdata", 7)) continue;
        uint8_t *at = base + part->VirtualAddress, *end = at + part->Misc.VirtualSize;
        while (at + size < end && (at = memchr(at + 1, text[0], end - at - size))) {
            if (at[-1] || memcmp(at, text, size)) continue;
            DWORD old;
            if (!VirtualProtect(at, 1, PAGE_READWRITE, &old)) return;
            *at = 0;
            VirtualProtect(at, 1, old, &old);
        }
    }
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
    REAL(real_axis, "SDL_GameControllerGetAxis");
    REAL(real_queue, "SDL_QueueAudio");
    REAL(real_open, "SDL_OpenAudioDevice");
    REAL(key_from_scancode, "SDL_GetKeyFromScancode");
    REAL(real_window, "SDL_CreateWindow");
    REAL(real_present, "SDL_RenderPresent");
    REAL(real_show, "SDL_ShowWindow");
    REAL(release_keys, "SDL_ResetKeyboard");
    REAL(screens_map, "usumfix_map"); // só a nossa versão da peça de telas tem as duas
    REAL(screens_key, "usumfix_key");
    real_getenv = GetEnvironmentVariableW;
    wchar_t text[1024];
    if (GetEnvironmentVariableW(L"LAUNCHER_ENGINE", text, 8)) {
        game_boy = !wcscmp(text, L"gb");
        engine = game_boy || !wcscmp(text, L"gba") ? GBA : !wcscmp(text, L"3ds") ? N3DS : DS;
    }
    if (GetEnvironmentVariableW(L"LAUNCHER_START_PAD", text, 8)) start_pad = _wtoi(text);
    if (GetEnvironmentVariableW(L"LAUNCHER_START_KEY", text, 8)) start_key = _wtoi(text) & 511;
    if (GetEnvironmentVariableW(L"LAUNCHER_STICKS", text, 8)) sticks = _wtoi(text);
    if (GetEnvironmentVariableW(L"LAUNCHER_ZOOM", text, 8)) zoom = _wtoi(text);
    if (engine == N3DS) {
        read_moves(L"LAUNCHER_KEYS", key_source, 512, &keys_moved);
        read_moves(L"LAUNCHER_PADS", pad_source, PAD_INPUTS, &pads_moved);
        for (int i = 0; i < 512; i++) if (key_source[i] != i) {
            int from = key_source[i];
            key_moved[i] = key_moved[from] = 1;
            if (key_source[from] == from) key_taken[from] = 1;
        }
    }
    if (engine == N3DS && asked_fullscreen()) fullscreen = 2;
    if (GetEnvironmentVariableW(L"LAUNCHER_VOLUME", text, 8)) volume = _wtoi(text);
    if (GetEnvironmentVariableW(L"LAUNCHER_RESUME", load_file, 1000) >= 1000) load_file[0] = 0;
    load_at = RESUME_FRAME;
    if (GetEnvironmentVariableW(L"LAUNCHER_STATE", state_file, 1000) >= 1000) state_file[0] = 0;
    link_launcher();
    join_launcher();
    silence("AUTO STATE RESUMED - IN-GAME SAVE KEPT");
    if (engine == N3DS) {
        hook_import("GetEnvironmentVariableW", hooked_getenv);
        hook_import("CreateProcessW", hooked_process);
    }
    return real_poll && real_keys && real_button && real_axis && real_queue && real_open && key_from_scancode && release_keys && real_window && real_present && real_show;
}
