import { describe, expect, it } from 'vitest';
import { CheatEngine, cheatsFor, matches, readDex, type Cheat } from './cheats';
import type { GameButton } from './config';
import type { GameMemory } from './memory';

const NAME = [0x81, 0xb1, 0xb4, 0xad, 0xae, 0x50, 0, 0, 0, 0, 0];

function game(name: number, savedName: number) {
  const wram = new Uint8Array(0x2000);
  const memory = {
    get: (address: number) => wram[address - 0xc000],
    set: (address: number, value: number) => { wram[address - 0xc000] = value; },
    slice: (address: number, length: number) => wram.slice(address - 0xc000, address - 0xc000 + length),
  };
  const save = new Uint8Array(0x8000);
  NAME.forEach((value, index) => { memory.set(name + index, value); save[savedName + index] = value; });
  return { memory: memory as unknown as GameMemory, save };
}
const none = new Set<GameButton>();
const on = (...cheats: Cheat[]) => new Set(cheats);

describe('cheats dos jogos de Game Boy', () => {
  it('só mexe na memória quando o jogo carregado é o do save', () => {
    const { memory, save } = game(0xd157, 0x2598);
    expect(matches(memory, 'yellow', save)).toBe(true);
    expect(matches(memory, 'red', save)).toBe(false);
    expect(matches(memory, 'yellow', null)).toBe(false);
    save[0x2598] = 0x82;
    expect(matches(memory, 'yellow', save)).toBe(false);
  });

  it('não mostra a Pokédex completa num cartucho sem jogo salvo', () => {
    const dex = readDex('yellow', null, new Uint8Array(0x8000).fill(0xff));
    expect([dex?.caught.size, dex?.seen.size]).toEqual([0, 0]);
  });

  it('oferece shiny, ovos e TMs só na 2ª geração', () => {
    expect(cheatsFor('yellow')).not.toContain('shiny');
    expect(cheatsFor('crystal')).toHaveLength(13);
    expect(cheatsFor('emerald')).toEqual([]);
  });

  it('coloca 99 na bolsa sem repetir nem passar do limite', () => {
    const { memory } = game(0xd157, 0x2598);
    const bag = 0xd31c;
    [1, 0x28, 3, 0xff].forEach((value, index) => memory.set(bag + index, value));
    const engine = new CheatEngine(memory, 'yellow');
    engine.apply(on('candies', 'balls'), none);
    engine.apply(on('candies', 'balls'), none);
    expect([...memory.slice(bag, 6)]).toEqual([2, 0x28, 99, 0x01, 99, 0xff]);
    memory.set(bag, 20);
    memory.set(bag + 3, 0x05);
    engine.apply(on('balls'), none);
    expect(memory.get(bag)).toBe(20);
  });

  it('mantém vida e PP em batalha', () => {
    const { memory } = game(0xd47d, 0x200b);
    const engine = new CheatEngine(memory, 'crystal');
    memory.set(0xd22d, 1);
    [0, 20, 1, 44].forEach((value, index) => memory.set(0xc63c + index, value));
    memory.set(0xc62e, 33);
    memory.set(0xc634, 35);
    engine.apply(on('hp', 'pp'), none);
    memory.set(0xc634, 34);
    engine.apply(on('hp', 'pp'), none);
    expect([...memory.slice(0xc63c, 2)]).toEqual([1, 44]);
    expect(memory.get(0xc634)).toBe(35);
    // Golpe trocado: o PP novo vale, mesmo sendo menor.
    memory.set(0xc62e, 57);
    memory.set(0xc634, 15);
    engine.apply(on('hp', 'pp'), none);
    expect(memory.get(0xc634)).toBe(15);
  });

  it('completa a Pokédex sem passar do último Pokémon', () => {
    for (const [id, name, saved, total] of [['yellow', 0xd157, 0x2598, 151], ['gold', 0xd1a3, 0x200b, 251]] as const) {
      const { memory, save } = game(name, saved);
      expect(readDex(id, memory, save)?.caught.size).toBe(0);
      new CheatEngine(memory, id).apply(on('dex'), none);
      expect(readDex(id, memory, save)?.caught.size).toBe(total);
      expect(readDex(id, null, save)?.caught.size).toBe(0);
    }
  });

  it('atravessa paredes só com B e longe da borda do mapa', () => {
    const { memory } = game(0xd157, 0x2598);
    const engine = new CheatEngine(memory, 'yellow');
    [10, 10, 9, 10].forEach((value, index) => memory.set([0xd360, 0xd361, 0xd367, 0xd368][index], value));
    engine.apply(on('walls'), new Set<GameButton>(['b', 'up']));
    expect(memory.get(0xcd38)).toBe(1);
    engine.apply(on('walls'), none);
    expect(memory.get(0xcd38)).toBe(0);
    memory.set(0xd360, 1);
    engine.apply(on('walls'), new Set<GameButton>(['b', 'up']));
    expect(memory.get(0xcd38)).toBe(0);
  });
});
