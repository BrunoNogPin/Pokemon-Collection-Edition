import { describe, expect, it } from 'vitest';
import type { PokemonInfo } from './bridge';
import { found, searching, searchOptions } from './bankSearch';

const mon = (species: number, name: string, more: Partial<PokemonInfo> = {}): PokemonInfo => ({ index: 0, species, name, nickname: name, level: 5, shiny: false, egg: false, item: null, trainer: '', gender: 0, ...more });
const charizard = mon(6, 'Charizard', { types: [9, 2], nature: 'Adamant', shiny: true, moves: [{ id: 53, name: 'Flamethrower', type: 9, pp: 1, maxPp: 1 }] });
const pikachu = mon(25, 'Pikachu', { types: [12], item: 'Light Ball', gender: 1 });
const egg = mon(25, 'Egg', { egg: true, types: [12] });

describe('procurar no Bank', () => {
  it('todas as condições precisam valer, e ovos não contam', () => {
    expect(found(charizard, { typeA: 9, typeB: 2 })).toBe(true);
    expect(found(charizard, { typeA: 9, typeB: 12 })).toBe(false);
    expect(found(charizard, { move: 53, nature: 'Adamant', shiny: 1 })).toBe(true);
    expect(found(pikachu, { shiny: 0, gender: 1, item: 'Light Ball' })).toBe(true);
    expect(found(charizard, { item: '' })).toBe(true);
    expect(found(egg, { typeA: 12 })).toBe(false);
  });
  it('sem condições não há procura', () => {
    expect(searching({})).toBe(false);
    expect(searching({ shiny: 0 })).toBe(true);
  });
  it('as listas só têm o que existe nas caixas', () => {
    expect(searchOptions([pikachu, charizard, pikachu, egg], 'species').map(option => option.label)).toEqual(['Charizard', 'Pikachu']);
    expect(searchOptions([pikachu, charizard], 'move')).toEqual([{ value: 53, label: 'Flamethrower', type: 9 }]);
    expect(searchOptions([pikachu, charizard], 'ability')).toEqual([]);
  });
});
