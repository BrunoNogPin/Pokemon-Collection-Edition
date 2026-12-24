// Cheats e Pokédex ao vivo dos jogos de Game Boy. A lista segue a do FullDex (GPL-3.0), refeita para
// estes jogos com os endereços das decompilações da pret (pokered, pokeyellow, pokegold, pokecrystal).
import type { GameButton } from './config';
import type { GameMemory } from './memory';

export const CHEATS = ['walls', 'money', 'candies', 'balls', 'shiny', 'hp', 'pp', 'noWild', 'eggs', 'badges', 'tms', 'dex', 'fly'] as const;
export type Cheat = (typeof CHEATS)[number];

interface Layout {
  generation: 1 | 2;
  species: number;
  name: number; money: number; badges: number;
  items: number; balls: number; fly: number;
  caught: number; seen: number;
  battle: number; battleHp: number; battlePp: number; battleMoves: number;
  party: number; partySize: number; partyMoves: number; partyPp: number;
  noWild: number;
  /** Gen 1: controle simulado, que ignora colisões. Gen 2: os quatro pisos vizinhos. */
  walls: number;
  tms: number; dvs: number;
  /** Posição (Y, X) em casas e tamanho do mapa (altura, largura) em blocos de duas. */
  position: number; map: number;
  /** Início do bloco que o jogo copia para o save, e onde ele fica no arquivo. */
  block: number; saved: number; savedName: number;
}

const GEN1 = { generation: 1, species: 151, partySize: 0x2c, partyMoves: 0x08, partyPp: 0x1d, walls: 0xcd38, tms: 0, dvs: 0, balls: 0, saved: 0x25a3, savedName: 0x2598 } as const;
const GEN2 = { generation: 2, species: 251, partySize: 0x30, partyMoves: 0x02, partyPp: 0x17, saved: 0x2009, savedName: 0x200b } as const;
const RED: Layout = {
  ...GEN1, name: 0xd158, money: 0xd347, badges: 0xd356, items: 0xd31d, fly: 0xd70b, caught: 0xd2f7, seen: 0xd30a,
  battle: 0xd057, battleHp: 0xd015, battlePp: 0xd02d, battleMoves: 0xd01c, party: 0xd16b, noWild: 0xd13c, block: 0xd2f7, position: 0xd361, map: 0xd368,
};
const YELLOW: Layout = {
  ...GEN1, name: 0xd157, money: 0xd346, badges: 0xd355, items: 0xd31c, fly: 0xd70a, caught: 0xd2f6, seen: 0xd309,
  battle: 0xd056, battleHp: 0xd014, battlePp: 0xd02c, battleMoves: 0xd01b, party: 0xd16a, noWild: 0xd13b, block: 0xd2f6, position: 0xd360, map: 0xd367,
};
const GOLD: Layout = {
  ...GEN2, name: 0xd1a3, money: 0xd573, badges: 0xd57c, items: 0xd5b7, balls: 0xd5fc, fly: 0xd9ee, caught: 0xdbe4, seen: 0xdc04,
  battle: 0xd116, battleHp: 0xcb1c, battlePp: 0xcb14, battleMoves: 0xcb0e, party: 0xda2a, noWild: 0xd179, walls: 0xcea3,
  tms: 0xd57e, dvs: 0xd0f5, block: 0xd1a1, position: 0xda02, map: 0xd087,
};
const CRYSTAL: Layout = {
  ...GEN2, name: 0xd47d, money: 0xd84e, badges: 0xd857, items: 0xd892, balls: 0xd8d7, fly: 0xdca5, caught: 0xde99, seen: 0xdeb9,
  battle: 0xd22d, battleHp: 0xc63c, battlePp: 0xc634, battleMoves: 0xc62e, party: 0xdcdf, noWild: 0xd452, walls: 0xc2fa,
  tms: 0xd859, dvs: 0xd20c, block: 0xd47b, position: 0xdcb7, map: 0xd19e,
};
const LAYOUTS: Record<string, Layout> = { red: RED, blue: RED, yellow: YELLOW, gold: GOLD, silver: GOLD, crystal: CRYSTAL };

/** Cheats que existem neste jogo. */
export function cheatsFor(gameId: string): Cheat[] {
  const layout = LAYOUTS[gameId];
  if (!layout) return [];
  return CHEATS.filter(cheat => layout.generation === 2 || !['shiny', 'eggs', 'tms'].includes(cheat));
}

const NAME_LENGTH = 11;
const EGG = 0xfd;
const RARE_CANDY = { 1: 0x28, 2: 0x20 };
const MASTER_BALL = 0x01;
const QUANTITY = 99;
const EDGE = 2;

/**
 * O jogo carregado é mesmo o do save? Compara o nome do treinador nos dois lugares. Sem isso (tela de
 * título, jogo novo ainda sem salvar, versão com a memória em outro lugar) nada é lido nem alterado.
 */
export function matches(memory: Pick<GameMemory, 'slice'>, gameId: string, save: Uint8Array | null): boolean {
  const layout = LAYOUTS[gameId];
  if (!layout || !save) return false;
  const name = memory.slice(layout.name, NAME_LENGTH);
  return name[0] >= 0x80 && name[0] !== 0xff && name.every((value, index) => value === save[layout.savedName + index]);
}

/** Pokédex do jogo aberto; sem a memória, a do último save. */
export function readDex(gameId: string, memory: GameMemory | null, save: Uint8Array | null) {
  const layout = LAYOUTS[gameId];
  if (!layout) return null;
  const length = Math.ceil(layout.species / 8);
  // Cartucho sem jogo salvo: o arquivo vem preenchido com 0xFF, que pareceria uma Pokédex completa.
  const blank = !save || save[layout.savedName] < 0x80 || save[layout.savedName] === 0xff;
  const read = (address: number) => {
    if (blank) return new Set<number>();
    const bytes = memory && matches(memory, gameId, save)
      ? memory.slice(address, length)
      : save?.subarray(layout.saved + address - layout.block, layout.saved + address - layout.block + length);
    return new Set(Array.from({ length: layout.species }, (_, index) => index + 1).filter(species => bytes && bytes[(species - 1) >> 3] >> ((species - 1) & 7) & 1));
  };
  return { caught: read(layout.caught), seen: read(layout.seen) };
}

/** Aplica os cheats ligados; chamado a cada quadro. */
export class CheatEngine {
  private pp = new Map<number, { moves: string; pp: number[] }>();
  private walking = false;

  constructor(private memory: GameMemory, private gameId: string) {}

  apply(active: ReadonlySet<Cheat>, held: ReadonlySet<GameButton>) {
    const layout = LAYOUTS[this.gameId];
    const { memory } = this;
    const gen1 = layout.generation === 1;
    const fill = (address: number, values: number[]) => values.forEach((value, index) => memory.set(address + index, value));
    // 0xFF: batalha perdida na 1ª geração.
    const inBattle = memory.get(layout.battle) === 1 || memory.get(layout.battle) === 2;

    if (active.has('money')) fill(layout.money, gen1 ? [0x99, 0x99, 0x99] : [0x0f, 0x42, 0x3f]);
    if (active.has('badges')) fill(layout.badges, gen1 ? [0xff] : [0xff, 0xff]);
    if (active.has('fly')) fill(layout.fly, gen1 ? [0xff, 0x07] : [0xfc, 0xff, 0xff, 0x07]);
    if (active.has('candies')) this.stock(layout.items, 20, RARE_CANDY[layout.generation]);
    if (active.has('balls')) this.stock(gen1 ? layout.items : layout.balls, gen1 ? 20 : 12, MASTER_BALL);
    if (active.has('tms') && layout.tms) fill(layout.tms, Array.from({ length: 57 }, (_, index) => (index < 50 ? QUANTITY : 1)));
    if (active.has('dex')) {
      const all = Array.from({ length: Math.ceil(layout.species / 8) }, (_, index) => (index === layout.species >> 3 ? (1 << (layout.species & 7)) - 1 : 0xff));
      fill(layout.caught, all);
      fill(layout.seen, all);
    }
    if (active.has('noWild') && !inBattle) memory.set(layout.noWild, 5);
    if (active.has('shiny') && layout.dvs && memory.get(layout.battle) === 1) fill(layout.dvs, [0xea, 0xaa]);
    if (active.has('eggs')) this.hatch(layout);
    this.walls(active.has('walls') && held.has('b') && !inBattle && this.insideMap(layout, held), layout);
    if (active.has('hp') && inBattle) this.heal(layout);
    if (active.has('pp')) this.keepPp(layout, inBattle);
    else this.pp.clear();
  }

  /** Deixa 99 de um item na bolsa, se ele já está lá ou se há espaço. */
  private stock(bag: number, size: number, item: number) {
    const { memory } = this;
    const count = memory.get(bag);
    if (count > size) return;
    for (let slot = 0; slot < count; slot++) {
      if (memory.get(bag + 1 + slot * 2) === item) { memory.set(bag + 2 + slot * 2, QUANTITY); return; }
    }
    if (count === size) return;
    memory.set(bag + 3 + count * 2, 0xff);
    memory.set(bag + 2 + count * 2, QUANTITY);
    memory.set(bag + 1 + count * 2, item);
    memory.set(bag, count + 1);
  }

  private hatch(layout: Layout) {
    const list = layout.party - 7; // seis espécies e um terminador, logo antes da equipe
    const happiness = 0x1b; // nos ovos, passos que faltam
    for (let slot = 0; slot < 6 && this.memory.get(list + slot) !== 0xff; slot++) {
      if (this.memory.get(list + slot) === EGG) this.memory.set(layout.party + slot * layout.partySize + happiness, 1);
    }
  }

  /** Perto da borda valem as paredes: sair do mapa trava o jogo. */
  private insideMap({ position, map }: Layout, held: ReadonlySet<GameButton>) {
    const [y, x, height, width] = [position, position + 1, map, map + 1].map(address => this.memory.get(address));
    return !(held.has('up') && y < EDGE) && !(held.has('left') && x < EDGE)
      && !(held.has('down') && y >= height * 2 - EDGE) && !(held.has('right') && x >= width * 2 - EDGE);
  }

  private walls(on: boolean, layout: Layout) {
    if (on) for (let index = 0; index < (layout.generation === 1 ? 1 : 4); index++) this.memory.set(layout.walls + index, layout.generation === 1 ? 1 : 0);
    else if (this.walking && layout.generation === 1) this.memory.set(layout.walls, 0);
    this.walking = on;
  }

  private heal(layout: Layout) {
    const { memory } = this;
    // HP atual e, mais adiante, HP máximo (dois bytes cada).
    const max = layout.generation === 1 ? layout.battleHp + 0x0e : layout.battleHp + 2;
    if (memory.get(max) === 0 && memory.get(max + 1) === 0) return;
    memory.set(layout.battleHp, memory.get(max));
    memory.set(layout.battleHp + 1, memory.get(max + 1));
  }

  /** O PP nunca cai enquanto os golpes forem os mesmos. */
  private keepPp(layout: Layout, inBattle: boolean) {
    const places = Array.from({ length: 6 }, (_, slot) => layout.party + slot * layout.partySize).map(mon => [mon + layout.partyMoves, mon + layout.partyPp]);
    if (inBattle) places.push([layout.battleMoves, layout.battlePp]);
    else this.pp.delete(layout.battlePp);
    for (const [movesAt, ppAt] of places) {
      const moves = this.memory.slice(movesAt, 4).join();
      const now = [...this.memory.slice(ppAt, 4)];
      const before = this.pp.get(ppAt);
      if (before?.moves === moves) now.forEach((value, index) => { if (value < before.pp[index]) this.memory.set(ppAt + index, (now[index] = before.pp[index])); });
      this.pp.set(ppAt, { moves, pp: now });
    }
  }
}

const CHEATS_KEY = 'player.cheats.v1';
const saved = (): Record<string, Cheat[]> => { try { return JSON.parse(localStorage.getItem(CHEATS_KEY) ?? '{}') ?? {}; } catch { return {}; } };
export const loadCheats = (gameId: string) => new Set(cheatsFor(gameId).filter(cheat => Array.isArray(saved()[gameId]) && saved()[gameId].includes(cheat)));
export const saveCheats = (gameId: string, cheats: ReadonlySet<Cheat>) => localStorage.setItem(CHEATS_KEY, JSON.stringify({ ...saved(), [gameId]: [...cheats] }));
