import { describe, expect, it } from 'vitest';
import { catalog } from './catalog';
import { filterDex, gameAreas, launcherAreas, NO_FILTERS, type DexSpecies } from './dex';

const list: DexSpecies[] = [
  { species: 1, name: 'Bulbasaur', state: 'caught', types: [11, 3], height: 70, weight: 69 },
  { species: 4, name: 'Charmander', state: 'seen', types: [9], height: 60, weight: 85 },
  { species: 143, name: 'Snorlax', state: 'none', types: [0], height: 210, weight: 4600 },
];
const names = (filters: Partial<typeof NO_FILTERS>) => filterDex(list, { ...NO_FILTERS, ...filters }).map(item => item.name);

describe('Pokédex', () => {
  it('filtra e ordena como nos jogos', () => {
    expect(names({ status: 'missing' })).toEqual(['Charmander', 'Snorlax']);
    expect(names({ status: 'unseen' })).toEqual(['Snorlax']);
    expect(names({ type: 9 })).toEqual(['Charmander']);
    expect(names({ letter: 'B' })).toEqual(['Bulbasaur']);
    expect(names({ order: 'heavy' })).toEqual(['Snorlax', 'Charmander', 'Bulbasaur']);
    expect(names({ order: 'short' })).toEqual(['Charmander', 'Bulbasaur', 'Snorlax']);
  });
  it('tem a lista regional de todos os jogos', () => {
    for (const group of catalog) {
      for (const game of group.games) expect(gameAreas(game.id, group.generation)[0]?.id, game.id).not.toBe('national');
    }
    const [unova] = gameAreas('black', 5);
    expect([unova.first, unova.species[0], unova.species.length]).toEqual([0, 494, 156]); // Victini é o número 0
    expect(gameAreas('scarlet', 9).map(area => area.species.length)).toEqual([400, 200, 243]);
    expect(gameAreas('shining-pearl', 8).at(-1)?.species).toHaveLength(493);
  });
  it('divide a do launcher por região', () => {
    const areas = launcherAreas(1025);
    expect(areas[0].species).toHaveLength(1025);
    expect(areas.slice(1).flatMap(area => area.species)).toHaveLength(1025);
  });
});
