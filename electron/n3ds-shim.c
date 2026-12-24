// Ponte entre o launcher e o programa de 3DS do FullDex. Fica no lugar da SDL2.dll dele e repassa tudo à original
// (SDL2_fulldex.dll), menos a leitura de eventos e botões. Serve para três coisas:
//   - LAUNCHER_FULLSCREEN=1: aperta F11 assim que o jogo abre;
//   - LAUNCHER_RESUME=<arquivo>: volta para esse estado ao abrir;
//   - LAUNCHER_STATE=<arquivo>: guarda um estado ao pausar e ao fechar a janela.
// O programa procura OMEGA_NX_SAVESTATE e OMEGA_NX_LOADSTATE ("quadro:arquivo") uma vez por quadro; respondemos na hora.
// Compilada por electron/n3ds.cjs com o gcc que vem no próprio FullDex.
#include <windows.h>
#include <stdint.h>
#include <stdio.h>
#include <wchar.h>

enum { QUIT = 0x100, KEYDOWN = 0x300, KEYUP = 0x301, PADDOWN = 0x650 };
enum { SCAN_RETURN = 40, SCAN_ESCAPE = 41, SCAN_BACKSPACE = 42, SCAN_F11 = 68, PAD_BACK = 4, PAD_START = 6 };
#define KEYCODE_F11 0x40000044
#define RESUME_FRAME 30          // o jogo já ligou, mas ainda está na tela preta
#define FRAME_MARGIN 2
#define SAVE_TIMEOUT_MS 6000
#define FROZEN_MS 700            // sem quadros novos: menu de pausa aberto
#define PRESS_MS 120             // quanto dura o aperto repassado
#define PAUSE_INTERVAL_MS 20000  // pausar várias vezes seguidas não regrava

typedef union {
    uint32_t type;
    struct { uint32_t type, timestamp, window; uint8_t state, repeat, pad[2]; int32_t scancode, sym; uint16_t mod; uint32_t unused; } key;
    struct { uint32_t type, timestamp; int32_t which; uint8_t button; } pad;
    uint8_t raw[56];
} Event;

static int (*real_poll)(Event *);
static const uint8_t *(*real_keys)(int *);
static uint8_t (*real_button)(void *, int);
static DWORD (WINAPI *real_getenv)(LPCWSTR, LPWSTR, DWORD);
static wchar_t state_file[1024], temporary[1040], resume_file[1024];
static volatile LONG64 frame = -1, target;
static volatile LONG wanted;
static int fullscreen, quitting, held_event;
static ULONGLONG asked_at, last_save, last_frame;
static Event pending;

// O estado é gravado num arquivo temporário e só depois troca o anterior. Quando o programa chega ao quadro seguinte, terminou.
static int state_ready(void) {
    return target && frame > target && GetFileAttributesW(temporary) != INVALID_FILE_ATTRIBUTES
        && MoveFileExW(temporary, state_file, MOVEFILE_REPLACE_EXISTING);
}

static void ask_state(void) {
    if (!state_file[0] || wanted) return;
    DeleteFileW(temporary);
    target = 0;
    asked_at = GetTickCount64();
    wanted = 1;
}

static void check_state(void) {
    if (!wanted) return;
    if (state_ready()) { wanted = 0; last_save = GetTickCount64(); }
    // Gravando, o programa também para, mas o arquivo já existe.
    else if (GetTickCount64() - last_frame > FROZEN_MS && GetFileAttributesW(temporary) == INVALID_FILE_ATTRIBUTES) wanted = 0;
    else if (GetTickCount64() - asked_at > SAVE_TIMEOUT_MS) wanted = 0;
}

static DWORD WINAPI hooked_getenv(LPCWSTR name, LPWSTR buffer, DWORD size) {
    wchar_t value[1100];
    if (!name || wcsncmp(name, L"OMEGA_NX_", 9)) return real_getenv(name, buffer, size);
    if (!wcscmp(name, L"OMEGA_NX_SAVESTATE")) {
        frame++;
        last_frame = GetTickCount64();
        if (!wanted) { SetLastError(ERROR_ENVVAR_NOT_FOUND); return 0; }
        // Só vale o número exato do quadro: pede um logo adiante e o mantém até chegar.
        if (!target) target = frame + FRAME_MARGIN;
        swprintf(value, 1100, L"%lld:%ls", (long long)target, temporary);
    } else if (!wcscmp(name, L"OMEGA_NX_LOADSTATE")) {
        if (!resume_file[0] || frame > RESUME_FRAME) { SetLastError(ERROR_ENVVAR_NOT_FOUND); return 0; }
        swprintf(value, 1100, L"%d:%ls", RESUME_FRAME, resume_file);
    } else return real_getenv(name, buffer, size);
    DWORD length = (DWORD)wcslen(value);
    if (size <= length) return length + 1;
    wcscpy(buffer, value);
    SetLastError(0);
    return length;
}

/** Troca GetEnvironmentVariableW na tabela de importação do programa. */
static void hook_getenv(void) {
    uint8_t *base = (uint8_t *)GetModuleHandleW(NULL);
    IMAGE_NT_HEADERS *nt = (IMAGE_NT_HEADERS *)(base + ((IMAGE_DOS_HEADER *)base)->e_lfanew);
    IMAGE_DATA_DIRECTORY dir = nt->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_IMPORT];
    for (IMAGE_IMPORT_DESCRIPTOR *lib = (IMAGE_IMPORT_DESCRIPTOR *)(base + dir.VirtualAddress); dir.Size && lib->Name; lib++) {
        IMAGE_THUNK_DATA *names = (IMAGE_THUNK_DATA *)(base + lib->OriginalFirstThunk);
        IMAGE_THUNK_DATA *slots = (IMAGE_THUNK_DATA *)(base + lib->FirstThunk);
        for (; lib->OriginalFirstThunk && names->u1.AddressOfData; names++, slots++) {
            if (IMAGE_SNAP_BY_ORDINAL(names->u1.Ordinal)) continue;
            if (strcmp((char *)((IMAGE_IMPORT_BY_NAME *)(base + names->u1.AddressOfData))->Name, "GetEnvironmentVariableW")) continue;
            DWORD old;
            if (!VirtualProtect(&slots->u1.Function, sizeof(void *), PAGE_READWRITE, &old)) return;
            slots->u1.Function = (ULONG_PTR)hooked_getenv;
            VirtualProtect(&slots->u1.Function, sizeof(void *), old, &old);
        }
    }
}

static int can_ask(void) {
    return state_file[0] && !wanted && !quitting && frame > RESUME_FRAME * 2 && GetTickCount64() - last_save > PAUSE_INTERVAL_MS;
}

// O menu de pausa também pode fechar o jogo, sem avisar, e com ele aberto o programa não guarda estados.
// Por isso o estado é pedido no aperto do botão, que só chega ao jogo depois de gravado (mesmo que já tenha sido solto).
typedef struct { int down; ULONGLONG release; } Gate;

static int gate(Gate *key, int down) {
    ULONGLONG now = GetTickCount64();
    check_state();
    if (down && !key->down && can_ask()) ask_state();
    key->down = down;
    if (wanted) {
        if (down) key->release = 1;
        return 0;
    }
    if (key->release == 1) key->release = now + PRESS_MS;
    if (key->release > now) return 1;
    key->release = 0;
    return down;
}

__declspec(dllexport) const uint8_t *SDL_GetKeyboardState(int *count) {
    static uint8_t keys[512];
    static Gate gates[3];
    static const int menu[3] = { SCAN_RETURN, SCAN_ESCAPE, SCAN_BACKSPACE };
    int total = 0;
    const uint8_t *real = real_keys(&total);
    if (count) *count = total;
    if (!state_file[0] || !real) return real;
    memcpy(keys, real, total < 512 ? total : 512);
    for (int i = 0; i < 3; i++) keys[menu[i]] = (uint8_t)gate(&gates[i], keys[menu[i]]);
    return keys;
}

__declspec(dllexport) uint8_t SDL_GameControllerGetButton(void *pad, int button) {
    static Gate gates[2];
    uint8_t down = real_button(pad, button);
    if (!state_file[0] || (button != PAD_BACK && button != PAD_START)) return down;
    return (uint8_t)gate(&gates[button == PAD_START], down);
}

static int opens_menu(const Event *event) {
    if (event->type == KEYDOWN) return !event->key.repeat && (event->key.scancode == SCAN_RETURN || event->key.scancode == SCAN_ESCAPE || event->key.scancode == SCAN_BACKSPACE);
    return event->type == PADDOWN && (event->pad.button == PAD_BACK || event->pad.button == PAD_START);
}

__declspec(dllexport) int SDL_PollEvent(Event *event) {
    if (!event) return real_poll(event);
    check_state();
    if (held_event) {
        if (wanted) return 0; // espera o estado ficar pronto
        held_event = 0;
        *event = pending;
        return 1;
    }
    if (fullscreen && frame >= 0) {
        memset(event, 0, sizeof *event);
        event->key.type = fullscreen == 2 ? KEYDOWN : KEYUP;
        event->key.state = fullscreen == 2;
        event->key.scancode = SCAN_F11;
        event->key.sym = KEYCODE_F11;
        fullscreen--;
        return 1;
    }
    int got = real_poll(event);
    if (!got || !state_file[0]) return got;
    int closing = event->type == QUIT && !quitting;
    if (closing) quitting = 1;
    if (closing || (opens_menu(event) && (wanted || can_ask()))) {
        ask_state();
        pending = *event;
        held_event = 1;
        return 0;
    }
    return got;
}

BOOL WINAPI DllMain(HINSTANCE self, DWORD reason, LPVOID reserved) {
    (void)self; (void)reserved;
    if (reason != DLL_PROCESS_ATTACH) return TRUE;
    HMODULE sdl = LoadLibraryW(L"SDL2_fulldex.dll");
    if (!sdl) return FALSE;
    real_poll = (int (*)(Event *))(void *)GetProcAddress(sdl, "SDL_PollEvent");
    real_keys = (const uint8_t *(*)(int *))(void *)GetProcAddress(sdl, "SDL_GetKeyboardState");
    real_button = (uint8_t (*)(void *, int))(void *)GetProcAddress(sdl, "SDL_GameControllerGetButton");
    real_getenv = GetEnvironmentVariableW;
    wchar_t flag[4];
    if (GetEnvironmentVariableW(L"LAUNCHER_FULLSCREEN", flag, 4) == 1 && flag[0] == L'1') fullscreen = 2;
    if (GetEnvironmentVariableW(L"LAUNCHER_RESUME", resume_file, 1024) >= 1024) resume_file[0] = 0;
    if (GetEnvironmentVariableW(L"LAUNCHER_STATE", state_file, 1024) >= 1024) state_file[0] = 0;
    swprintf(temporary, 1040, L"%ls.tmp", state_file);
    hook_getenv();
    return real_poll && real_keys && real_button;
}
