import { describe, expect, it } from 'vitest';
import { pageStep, shownSize, stepCursor, type Cursor } from './bank';
import type { PokemonInfo } from './bridge';

const sizes = [30, 30] as const;
const parties = [true, false] as const;
const go = (cursor: Cursor, ...steps: ('left' | 'right' | 'up' | 'down')[]) => steps.reduce((current, step) => stepCursor(current, step, sizes, parties), cursor);

describe('navegação do Bank', () => {
  it('desce da caixa para a equipe e volta à mesma coluna', () => {
    const party = go({ side: 0, row: 'grid', index: 26 }, 'down');
    expect(party).toEqual({ side: 0, row: 'party', index: 2 });
    expect(go(party, 'up')).toEqual({ side: 0, row: 'grid', index: 26 });
  });
  it('não desce quando o lado não tem equipe', () => {
    expect(go({ side: 1, row: 'grid', index: 26 }, 'down')).toEqual({ side: 1, row: 'grid', index: 26 });
  });
  it('passa de um lado ao outro pela borda', () => {
    expect(go({ side: 0, row: 'grid', index: 11 }, 'right')).toEqual({ side: 1, row: 'grid', index: 6 });
    expect(go({ side: 1, row: 'grid', index: 6 }, 'left')).toEqual({ side: 0, row: 'grid', index: 11 });
    expect(go({ side: 0, row: 'party', index: 5 }, 'right')).toEqual({ side: 1, row: 'grid', index: 24 });
  });
  it('a caixa corrida mostra até o último e uma linha livre, e anda por páginas', () => {
    const box = (...at: number[]) => ({ name: '', size: 1000, mons: at.map(index => ({ index }) as PokemonInfo) });
    expect([shownSize(box()), shownSize(box(0, 299)), shownSize(box(998)), shownSize({ ...box(3), size: 30 })]).toEqual([30, 306, 1000, 30]);
    expect([pageStep(box(299), 10, 1), pageStep(box(299), 290, 1), pageStep(box(299), 10, -1)]).toEqual([40, 305, 0]);
  });
  it('com a equipe em cima (Let’s Go), passa por ela antes da caixa', () => {
    const long = (cursor: Cursor, ...steps: ('left' | 'right' | 'up' | 'down')[]) => steps.reduce((current, step) => stepCursor(current, step, [300, 30], parties, [true, false]), cursor);
    expect(long({ side: 0, row: 'box', index: 0 }, 'down')).toEqual({ side: 0, row: 'party', index: 0 });
    expect(long({ side: 0, row: 'party', index: 3 }, 'down')).toEqual({ side: 0, row: 'grid', index: 3 });
    expect(long({ side: 0, row: 'grid', index: 3 }, 'up')).toEqual({ side: 0, row: 'party', index: 3 });
    expect(long({ side: 0, row: 'party', index: 3 }, 'up')).toEqual({ side: 0, row: 'box', index: 0 });
    expect(long({ side: 0, row: 'grid', index: 297 }, 'down')).toEqual({ side: 0, row: 'grid', index: 297 });
    expect(long({ side: 0, row: 'party', index: 5 }, 'right')).toEqual({ side: 1, row: 'grid', index: 0 });
  });
  it('sobe até a caixa e o jogo', () => {
    expect(go({ side: 0, row: 'grid', index: 2 }, 'up', 'up', 'up')).toEqual({ side: 0, row: 'game', index: 0 });
  });
});
