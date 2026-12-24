import { describe, expect, it } from 'vitest';
import { stepCursor, type Cursor } from './bank';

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
  it('sobe até a caixa e o jogo', () => {
    expect(go({ side: 0, row: 'grid', index: 2 }, 'up', 'up', 'up')).toEqual({ side: 0, row: 'game', index: 0 });
  });
});
