/*
 * DS: o menu de batalha do FullDex (frontend/sm_buttons.h) com as cores dos próprios jogos de DS.
 *
 * Os quatro botões dele são chapados, com letras pretas. As cores ficam numa tabela do programa, e a das letras numa
 * instrução; trocadas antes da primeira batalha, o FullDex desenha tudo com as novas. O recorte da fila de Poké Bolas do
 * Black/White também é alargado: ele cortava a sexta. Se o programa mudar e algo não for achado, fica como ele o desenha.
 */
typedef struct { uint32_t fill, lip, outline, light; } Button;
static const Button FLAT[4] = { // LUTAR, POKÉMON, MOCHILA e FUGIR
    {0xE95245, 0x6C2622, 0x561E1B, 0xF47F72}, {0x48C783, 0x29694D, 0x21543E, 0x8CE2B4},
    {0xE2B32F, 0x6B5216, 0x564112, 0xF0D682}, {0x509AEA, 0x234766, 0x1C3952, 0x96C4F4},
};
static const Button DEEP[4] = {
    {0x6B2029, 0xE0525A, 0x0E1013, 0x93404A}, {0x17503C, 0x4FC08D, 0x0E1013, 0x2F7A5D},
    {0x6A4A12, 0xE8B23C, 0x0E1013, 0x94702C}, {0x1D427A, 0x5B9BEE, 0x0E1013, 0x3A65A8},
};

/** Troca bytes do programa, se eles aparecem nele uma única vez. */
static int swap_bytes(const void *old, const void *fresh, size_t size) {
    uint8_t *start = (uint8_t *)GetModuleHandleW(NULL), *found = NULL;
    const IMAGE_NT_HEADERS *head = (const IMAGE_NT_HEADERS *)(start + ((const IMAGE_DOS_HEADER *)start)->e_lfanew);
    const IMAGE_SECTION_HEADER *section = IMAGE_FIRST_SECTION(head);
    for (int index = 0; index < head->FileHeader.NumberOfSections; index++, section++) {
        if (memcmp(section->Name, ".text", 6) && memcmp(section->Name, ".rdata", 7)) continue;
        uint8_t *at = start + section->VirtualAddress, *end = at + section->Misc.VirtualSize - size;
        while (at <= end && (at = memchr(at, *(const uint8_t *)old, (size_t)(end - at) + 1))) {
            if (!memcmp(at, old, size)) { if (found) return 0; found = at; }
            at++;
        }
    }
    DWORD before;
    if (!found || !VirtualProtect(found, size, PAGE_EXECUTE_READWRITE, &before)) return 0;
    memcpy(found, fresh, size);
    VirtualProtect(found, size, before, &before);
    FlushInstructionCache(GetCurrentProcess(), found, size);
    return 1;
}

/** Chamada antes de o jogo abrir a janela. */
static void theme_battle(void) {
    uint8_t letters[] = {0x41, 0xBC, 0x12, 0x0E, 0x10, 0x00}, white[] = {0x41, 0xBC, 0xFF, 0xFF, 0xFF, 0x00}; // mov r12d, 0x100E12
    // Letras claras só servem com os botões novos: sem elas, tudo fica como estava.
    if (swap_bytes(letters, white, sizeof letters) && !swap_bytes(FLAT, DEEP, sizeof FLAT)) swap_bytes(white, letters, sizeof letters);
    static const float TIGHT = -0.07f, LOOSE = 0.01f; // espaço entre as letras: elas se encostavam
    swap_bytes(&TIGHT, &LOOSE, sizeof TIGHT);
    static const uint8_t BALLS[] = {0x48, 0xBA, 128, 0, 0, 0, 94, 0, 0, 0}, WHOLE[] = {0x48, 0xBA, 128, 0, 0, 0, 99, 0, 0, 0}; // mov rdx, {128, 94}
    swap_bytes(BALLS, WHOLE, sizeof BALLS);
}
