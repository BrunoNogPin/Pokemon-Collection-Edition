// Abre o gerador.py com o Python que vem no lasgen, o programa do motor que traduz o código do jogo.
// O motor o chama no lugar do lasgen (LARECOMP_GEN), com os mesmos argumentos. GERADOR_PASTA é a pasta do lasgen ou, no
// motor de Legends: Arceus, que traz o mesmo tradutor em arquivos .py, a do motor.
// Se algo falhar, abre o lasgen original.
#include <stdio.h>
#include <wchar.h>
#include <windows.h>

#define LONG_PATH 4096
typedef int(__cdecl *PyMain)(int, wchar_t **);
typedef void(__cdecl *PySetPath)(const wchar_t *);

static wchar_t home[LONG_PATH], own[LONG_PATH];
static int loose; // Legends: Arceus: o tradutor são arquivos .py, com um Python ao lado

/** Roda o Python e devolve o código de saída; -1 se nem começou. */
static int run_python(int count, wchar_t **values) {
    wchar_t dll[LONG_PATH], script[LONG_PATH], search[LONG_PATH * 2];
    swprintf(dll, LONG_PATH, loose ? L"%ls\\python\\python312.dll" : L"%ls\\_internal\\python312.dll", home);
    HMODULE python = LoadLibraryExW(dll, NULL, LOAD_WITH_ALTERED_SEARCH_PATH);
    PyMain main_function = python ? (PyMain)(void *)GetProcAddress(python, "Py_Main") : NULL;
    PySetPath set_path = python ? (PySetPath)(void *)GetProcAddress(python, "Py_SetPath") : NULL;
    if (!main_function || !set_path || count > 60) return -1;
    swprintf(search, LONG_PATH * 2, loose ? L"%ls\\python\\python312.zip;%ls\\python" : L"%ls\\_internal\\base_library.zip;%ls\\_internal", home, home);
    set_path(search);
    wcscpy(script, own);
    wcscpy(wcsrchr(script, L'.'), L".py");
    wchar_t *arguments[72] = {own, L"-I", L"-S", L"-X", L"utf8", script, home};
    int total = 7;
    for (int index = 1; index < count; index++) arguments[total++] = values[index];
    return main_function(total, arguments);
}

/** O lasgen original, com a linha de comando recebida. */
static int run_original(int given_script) {
    static wchar_t program[LONG_PATH], script[LONG_PATH + 16], line[32768];
    swprintf(program, LONG_PATH, loose ? L"%ls\\python\\python.exe" : L"%ls\\lasgen.exe", home);
    const wchar_t *rest = GetCommandLineW();
    BOOL quoted = *rest == L'"';
    for (rest += quoted; *rest && (quoted ? *rest != L'"' : *rest != L' '); rest++);
    if (loose && !given_script) swprintf(script, LONG_PATH + 16, L" \"%ls\\gen\\gen.py\"", home);
    swprintf(line, 32768, L"\"%ls\"%ls%ls", program, script, rest + (quoted && *rest));
    STARTUPINFOW start = {.cb = sizeof start, .dwFlags = STARTF_USESTDHANDLES, .hStdInput = GetStdHandle(STD_INPUT_HANDLE),
                          .hStdOutput = GetStdHandle(STD_OUTPUT_HANDLE), .hStdError = GetStdHandle(STD_ERROR_HANDLE)};
    PROCESS_INFORMATION process;
    if (!CreateProcessW(program, line, NULL, NULL, TRUE, CREATE_NO_WINDOW, NULL, NULL, &start, &process)) return 1;
    // Se o preparo for interrompido, o original termina junto.
    HANDLE job = CreateJobObjectW(NULL, NULL);
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits = {.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE};
    SetInformationJobObject(job, JobObjectExtendedLimitInformation, &limits, sizeof limits);
    AssignProcessToJobObject(job, process.hProcess);
    WaitForSingleObject(process.hProcess, INFINITE);
    DWORD code = 1;
    GetExitCodeProcess(process.hProcess, &code);
    return (int)code;
}

int wmain(int count, wchar_t **values) {
    if (!GetEnvironmentVariableW(L"GERADOR_PASTA", home, LONG_PATH) || !GetModuleFileNameW(NULL, own, LONG_PATH)) return 1;
    SetEnvironmentVariableW(L"GERADOR_PROGRAMA", own);
    wchar_t script[LONG_PATH + 16];
    swprintf(script, LONG_PATH + 16, L"%ls\\gen\\gen.py", home);
    loose = GetFileAttributesW(script) != INVALID_FILE_ATTRIBUTES;
    int code = run_python(count, values);
    if (code == 0 || GetEnvironmentVariableW(L"GERADOR_TAREFA", NULL, 0)) return code;
    fprintf(stderr, "gerador: codigo %d; usando o lasgen original\n", code);
    fflush(stderr);
    return run_original(count > 1 && wcslen(values[1]) > 3 && !wcscmp(values[1] + wcslen(values[1]) - 3, L".py"));
}
