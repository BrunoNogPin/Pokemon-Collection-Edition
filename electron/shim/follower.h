/*
 * GBA: o Pokémon seguidor na frente do treinador quando vem abaixo dele.
 *
 * O FullDex (gba/frontend/pokedaisy/pk_wide.c, GPL-3.0) acrescenta o seguidor à lista de figuras do quadro (OAM) depois
 * de todas, e por isso o desenha sempre por baixo. Aqui ele sobe na lista até a frente de quem ele encobre: as figuras
 * que ele toca e que têm os pés mais acima na tela. No fim do quadro a lista volta ao que o jogo escreveu.
 */
#define FOLLOW_TILE 1008 // desenho reservado pelo FullDex, no fim da memória de figuras

typedef void (*WriteOam)(void *renderer, uint32_t at);
/** Começo de GBAVideoRenderer, da mGBA 0.11: catorze funções, e onde estão as cores, os desenhos e a lista de figuras. */
enum { CALLS = 14, WRITE_OAM = 9 };
typedef struct { void *calls[CALLS]; uint16_t *palette, *vram, *oam; } Renderer;

static WriteOam *oam_slot, next_write_oam;
static uint16_t kept_oam[128 * 4];
static int moved_first = -1, moved_last;

typedef struct { int left, top, right, bottom, layer; } Figure;

/** Onde a figura aparece; devolve 0 se está escondida. */
static int figure_box(const uint16_t *entry, Figure *box) {
    static const uint8_t WIDTH[3][4] = {{8, 16, 32, 64}, {16, 32, 32, 64}, {8, 8, 16, 32}}, HEIGHT[3][4] = {{8, 16, 32, 64}, {8, 8, 16, 32}, {16, 32, 32, 64}};
    int shape = entry[0] >> 14, size = entry[1] >> 14, x = entry[1] & 0x1FF, y = entry[0] & 0xFF;
    if (((entry[0] >> 8) & 3) == 2 || shape > 2) return 0;
    if (x >= 256) x -= 512;
    if (y >= 160) y -= 256;
    *box = (Figure){x, y, x + WIDTH[shape][size], y + HEIGHT[shape][size], (entry[2] >> 10) & 3};
    return 1;
}

static void rewrite(void *renderer, int first, int last) {
    for (int entry = first; entry <= last; entry++)
        for (int word = 0; word < 3; word++) next_write_oam(renderer, (uint32_t)(entry * 4 + word));
}

static void write_oam(void *renderer, uint32_t at) {
    uint16_t *oam = ((Renderer *)renderer)->oam;
    int entry = (int)(at >> 2);
    // Fim do quadro: o FullDex devolve a posição que o seguidor ocupava, e as outras voltam junto.
    if (moved_first >= 0 && entry == moved_last && !(at & 3)) {
        memcpy(oam + moved_first * 4, kept_oam + moved_first * 4, (size_t)(moved_last - moved_first) * 8);
        rewrite(renderer, moved_first, moved_last - 1);
        moved_first = -1;
    }
    next_write_oam(renderer, at);
    const uint16_t *mine = oam + (at & ~3u);
    Figure own, other;
    if ((at & 3) != 2 || entry > 127 || (mine[2] & 0x3FF) != FOLLOW_TILE || mine[1] >> 14 != 2 || !figure_box(mine, &own)) return;
    for (int index = 0; index < entry; index++) {
        if (!figure_box(oam + index * 4, &other) || other.layer != own.layer || other.bottom >= own.bottom - 2) continue;
        if (other.right <= own.left || other.left >= own.right || other.bottom <= own.top || other.top >= own.bottom) continue;
        uint16_t follower[4];
        memcpy(follower, mine, sizeof follower);
        memcpy(kept_oam + index * 4, oam + index * 4, (size_t)(entry - index) * 8);
        memmove(oam + (index + 1) * 4, oam + index * 4, (size_t)(entry - index) * 8);
        memcpy(oam + index * 4, follower, sizeof follower);
        moved_first = index;
        moved_last = entry;
        rewrite(renderer, index, entry);
        return;
    }
}

static int in_program(const void *address) {
    static const uint8_t *start, *end;
    if (!start) {
        start = (const uint8_t *)GetModuleHandleW(NULL);
        end = start + ((const IMAGE_NT_HEADERS *)(start + ((const IMAGE_DOS_HEADER *)start)->e_lfanew))->OptionalHeader.SizeOfImage;
    }
    return (const uint8_t *)address >= start && (const uint8_t *)address < end;
}

/**
 * A função do FullDex marca uma variável (movb $1, [rip+n]) e chama a da mGBA pelo endereço que guardou (jmp [rip+n]).
 * Devolve onde ele está, ou NULL se a função é outra: antes de o mapa abrir, ainda é a da própria mGBA.
 */
static WriteOam *kept_call(const uint8_t *code) {
    if (code[0] != 0xC6 || code[1] != 0x05 || code[6] != 1) return NULL;
    code += code[7] == 0x48 ? 8 : 7;
    int32_t distance;
    if (!((code[0] == 0xFF && code[1] == 0x25) || (code[0] == 0x8B && code[1] == 0x05))) return NULL; // direto ou por um registrador
    memcpy(&distance, code + 2, 4);
    void **slot = (void **)(code + 6 + distance);
    return in_program(slot) && in_program(*slot) ? (WriteOam *)slot : NULL;
}

static WriteOam *find_slot(void) {
    MEMORY_BASIC_INFORMATION info;
    for (uint8_t *at = NULL; VirtualQuery(at, &info, sizeof info); at = (uint8_t *)info.BaseAddress + info.RegionSize) {
        if (info.Type != MEM_PRIVATE || !readable(&info) || info.RegionSize < sizeof(Renderer)) continue;
        void **words = info.BaseAddress;
        for (SIZE_T index = 0; index + sizeof(Renderer) / 8 <= info.RegionSize / 8; index++) {
            if (!in_program(words[index + WRITE_OAM])) { index += WRITE_OAM; continue; } // nenhuma cópia começa antes daqui
            Renderer *found = (Renderer *)(words + index);
            int calls = 0;
            while (calls < CALLS && in_program(found->calls[calls])) calls++;
            // GBAVideo: as cores (1 KB), o endereço dos desenhos e, logo depois, a lista de figuras.
            if (calls < CALLS || !found->oam || found->oam != found->palette + 512 + 4) continue;
            WriteOam *slot = kept_call(found->calls[WRITE_OAM]);
            if (slot) return slot;
        }
    }
    return NULL;
}

/** Chamada a cada leitura de eventos. Sem o FullDex esperado nada é trocado, e o seguidor fica por baixo, como nele. */
static void fix_follower(void) {
    static ULONGLONG next, pause = 1000;
    if (!oam_slot && GetTickCount64() >= next) {
        oam_slot = next ? find_slot() : NULL;
        next = GetTickCount64() + pause;
        if (pause < 30000) pause += pause / 2; // com o seguidor desligado não há o que achar
    }
    if (!oam_slot || !*oam_slot || *oam_slot == write_oam) return;
    next_write_oam = *oam_slot;
    *oam_slot = write_oam;
}
