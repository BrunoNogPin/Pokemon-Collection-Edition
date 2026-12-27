import { describe, expect, it } from 'vitest';
import type { EditedPokemon } from './bridge';
import { fixedStat, LETTERS, problemGroups, quickChanges, quickDone, quickFor, splitsTraining, turnLetter } from './editor';
import { isTextKey } from './i18n';

const edited = (patch: Partial<EditedPokemon> = {}, level = 50): EditedPokemon => ({
  draft: '', fields: ['nature', 'shiny', 'friendship'], evMax: 252, evTotal: 510, legal: true, problems: [],
  mon: { level, shiny: false, sheet: { ivs: [31, 31, 0, 31, 31, 31], ivMax: 31, friendship: 70 } }, ...patch,
} as unknown as EditedPokemon);

describe('editor de Pokémon', () => {
  it('as mudanças prontas valem numa ordem que não se atrapalha', () => {
    expect(quickChanges(['heal', 'moves', 'level', 'training'], 'special').map(change => change.op)).toEqual(['level', 'train', 'levelMoves', 'heal']);
    expect(quickChanges(['training'], 'special')).toEqual([{ op: 'train', text: 'special' }]);
  });

  it('cada jogo só oferece o que tem', () => {
    expect(quickFor(edited({ fields: [] }))).toEqual(['level', 'talent', 'training', 'moves', 'heal']);
    expect(splitsTraining(edited({ evTotal: 1200 }))).toBe(false);
  });

  it('reconhece o que já está pronto', () => {
    expect(quickDone('level', edited({}, 100))).toBe(true);
    expect(quickDone('talent', edited())).toBe(false);
    expect(quickDone('training', edited())).toBe(false);
  });

  it('nos jogos de Game Boy, o que o jogo calcula não se muda', () => {
    expect(fixedStat(1, 0, 0)).toBe(true);
    expect(fixedStat(1, 4, 0)).toBe(false); // a Velocidade é a quinta
    expect(fixedStat(2, 4, 1)).toBe(true);
    expect(fixedStat(3, 0, 0)).toBe(false);
  });

  it('todo problema tem um nome que a pessoa entende', () => {
    expect(problemGroups(['CurrentMove', 'RelearnMove', 'PID', 'Novidade'])).toEqual(['moves', 'mix', 'other']);
    for (const group of problemGroups(['CurrentMove', 'Shiny', 'PID', 'Gender', 'EVs', 'IVs', 'Level', 'Ball', 'Form', 'Ability', 'HeldItem', 'Nickname', 'Encounter', 'Misc'])) expect(isTextKey(`odd_${group}`), group).toBe(true);
  });

  it('o apelido pelo controle: a casa nova começa por uma letra, e a lista dá a volta', () => {
    expect(turnLetter('', 0, 1)).toBe('A');
    expect(turnLetter('A', 1, 1)).toBe('Aa');
    expect(turnLetter('A', 0, -1)).toBe(LETTERS.at(-1));
  });
});
