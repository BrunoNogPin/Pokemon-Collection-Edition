import { describe, expect, it } from 'vitest';
import { matchups } from './typeChart';

const [NORMAL, FIGHTING, FLYING, POISON, GROUND, ROCK, BUG, GHOST, STEEL, FIRE, WATER, GRASS, ELECTRIC, PSYCHIC, ICE, DRAGON, DARK, FAIRY] = Array.from({ length: 18 }, (_, type) => type);
const weak = (types: number[], generation?: number) => Object.fromEntries(matchups(types, generation).weak.map(({ type, times }) => [type, times]));

describe('fraquezas', () => {
  it('confere com casos conhecidos', () => {
    expect(weak([ELECTRIC])).toEqual({ [GROUND]: 2 });
    expect(weak([FIRE, FLYING])).toEqual({ [ROCK]: 4, [WATER]: 2, [ELECTRIC]: 2 }); // Charizard
    expect(weak([GRASS, POISON])).toEqual({ [FLYING]: 2, [FIRE]: 2, [PSYCHIC]: 2, [ICE]: 2 }); // Bulbasaur
    expect(weak([DRAGON, GROUND])).toEqual({ [ICE]: 4, [DRAGON]: 2, [FAIRY]: 2 }); // Garchomp
    expect(weak([GHOST, DARK])).toEqual({ [FAIRY]: 2 }); // Sableye
    expect(weak([WATER, GROUND])).toEqual({ [GRASS]: 4 }); // Swampert
    expect(weak([NORMAL])).toEqual({ [FIGHTING]: 2 });
    expect(matchups([GHOST, DARK]).immune).toEqual([NORMAL, FIGHTING, PSYCHIC]);
    expect(matchups([STEEL, FAIRY]).immune).toEqual([POISON, DRAGON]);
    expect(matchups([STEEL, FLYING]).resists).toContainEqual({ type: BUG, times: 0.25 });
  });
  it('segue as regras da geração do jogo', () => {
    expect(weak([PSYCHIC], 1)).toEqual({ [BUG]: 2 }); // Fantasma não funcionava, e Sombrio não existia
    expect(matchups([PSYCHIC], 1).immune).toEqual([GHOST]);
    expect(weak([STEEL, PSYCHIC], 5)).toEqual({ [GROUND]: 2, [FIRE]: 2 }); // Metagross: Aço ainda segurava Fantasma e Sombrio
    expect(weak([STEEL, PSYCHIC], 6)).toEqual({ [GROUND]: 2, [GHOST]: 2, [FIRE]: 2, [DARK]: 2 });
    expect(weak([DRAGON], 5)).toEqual({ [ICE]: 2, [DRAGON]: 2 });
  });
});
