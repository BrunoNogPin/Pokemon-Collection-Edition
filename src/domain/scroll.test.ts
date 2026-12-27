import { afterEach, describe, expect, it } from 'vitest';
import { buttonName, setPadLayout, swapFace } from './input';
import { nearest, stickScroll } from './scroll';

const pad = (y: number) => [{ index: 0, id: '', axes: [0, 0, 0, y], buttons: [] }];
afterEach(() => setPadLayout('standard'));

describe('analógico direito e estilo do controle', () => {
  it('rola para o lado do analógico e ignora toques leves', () => {
    expect(stickScroll(pad(0.2), 1000, 16)).toBe(0);
    expect(stickScroll(pad(1), 1000, 1000)).toBe(1200);
    expect(stickScroll(pad(-0.6), 1000, 16)).toBeLessThan(0);
  });

  it('ganha velocidade enquanto não solta, até um limite', () => {
    const speed = (held: number) => stickScroll(pad(1), 1000, 1000, held);
    expect(speed(1000)).toBeGreaterThan(speed(0) * 2);
    expect(speed(60000)).toBe(speed(10000));
  });

  it('a seleção vai para o item inteiro à vista mais perto, na mesma coluna', () => {
    const cell = (row: number, column: number) => ({ top: row * 100, bottom: row * 100 + 90, left: column * 100, right: column * 100 + 90 });
    const cells = [-1, 0, 1, 2, 3].flatMap(row => [cell(row, 0), cell(row, 1)]);
    const view = { top: 0, bottom: 350, left: 0, right: 200 };
    expect(nearest(cells, view, 150, 130)).toBe(5);
    expect(nearest(cells, view, 40, 340)).toBe(6); // a de baixo está cortada
    expect(nearest([], view, 0, 0)).toBe(-1);
  });

  it('no estilo Nintendo, quem confirma é o botão da direita', () => {
    expect(buttonName('xbox', 0)).toBe('A');
    setPadLayout('nintendo');
    expect([0, 1, 2, 3, 4].map(swapFace)).toEqual([1, 0, 3, 2, 4]);
    expect(buttonName('nintendo', 0)).toBe('A');
    expect(buttonName('xbox', 0)).toBe('B');
  });
});
