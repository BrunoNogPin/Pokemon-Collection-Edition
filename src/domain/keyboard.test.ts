import { describe, expect, it } from 'vitest';
import { keyActions, keyRows, moveKey, turnKeys, WIDTH, type KeyPage } from './keyboard';

describe('teclado na tela', () => {
  it('todas as linhas têm a mesma largura, sem letra repetida', () => {
    for (const page of ['lower', 'upper', 'symbols', 'digits'] as KeyPage[]) {
      const rows = keyRows(page);
      expect(rows.every(row => row.length === WIDTH), page).toBe(true);
      expect(new Set(rows.flat()).size).toBe(rows.flat().length);
    }
  });

  it('dá a volta nas pontas e chega às teclas largas de baixo', () => {
    expect(moveKey({ row: 0, column: 0 }, 'left', 'lower')).toEqual({ row: 0, column: 9 });
    expect(moveKey({ row: 3, column: 9 }, 'down', 'lower')).toEqual({ row: 4, column: 4 });
    expect(keyActions('lower')[4]).toBe('done');
    expect(moveKey({ row: 4, column: 2 }, 'up', 'lower')).toEqual({ row: 3, column: 5 });
    expect(moveKey({ row: 4, column: 4 }, 'right', 'lower')).toEqual({ row: 4, column: 0 });
    expect(moveKey({ row: 0, column: 3 }, 'up', 'lower')).toEqual({ row: 4, column: 1 });
    expect(moveKey({ row: 0, column: 9 }, 'down', 'digits')).toEqual({ row: 1, column: 1 });
  });

  it('LB e RB trocam entre minúsculas, maiúsculas e símbolos', () => {
    expect([turnKeys('lower', 1), turnKeys('upper', 1), turnKeys('symbols', 1), turnKeys('lower', -1), turnKeys('digits', 1)]).toEqual(['upper', 'symbols', 'lower', 'symbols', 'digits']);
  });
});
