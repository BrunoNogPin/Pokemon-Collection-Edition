import { describe, expect, it } from 'vitest';
import { catalog } from './catalog';
import { filterDex, gameAreas, giantMeters, launcherAreas, NO_FILTERS, shownForms, type DexSpecies } from './dex';
import drawings from './formIcons.json';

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
  it('Gigantamax: vêm logo depois da forma comum, com a altura delas, e só onde existem', () => {
    const [bulbasaur, charmander] = list;
    const ids = (species: number, giants: boolean) => shownForms({ ...charmander, species, giants }).map(({ id }) => id);
    expect(ids(6, true).slice(0, 2)).toEqual(['0', 'gmax']);
    expect(ids(6, false)).not.toContain('gmax');
    expect(ids(892, true).slice(0, 3)).toEqual(['0', 'gmax', 'gmax1']);
    expect(shownForms({ ...bulbasaur, giants: true })).toHaveLength(1);
    expect([giantMeters(6, 'gmax'), giantMeters(892, 'gmax1'), giantMeters(6, '0')]).toEqual([28, 26, undefined]);
    const drawn = Object.entries(drawings).flatMap(([species, forms]) => forms.filter(id => id.startsWith('gmax')).map(id => giantMeters(Number(species), id)));
    expect(drawn).toHaveLength(34);
    expect(drawn.every(meters => meters! >= 14)).toBe(true);
  });
  it('divide a do launcher por região', () => {
    const areas = launcherAreas(1025);
    expect(areas[0].species).toHaveLength(1025);
    expect(areas.slice(1).flatMap(area => area.species)).toHaveLength(1025);
  });
});
