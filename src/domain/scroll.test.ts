import { afterEach, describe, expect, it } from 'vitest';
import { buttonName, setPadLayout, swapFace } from './input';
import { stickScroll } from './scroll';

const pad = (y: number) => [{ index: 0, id: '', axes: [0, 0, 0, y], buttons: [] }];
afterEach(() => setPadLayout('standard'));

describe('analógico direito e estilo do controle', () => {
  it('rola para o lado do analógico e ignora toques leves', () => {
    expect(stickScroll(pad(0.2), 1000, 16)).toBe(0);
    expect(stickScroll(pad(1), 1000, 1000)).toBe(1600);
    expect(stickScroll(pad(-0.6), 1000, 16)).toBeLessThan(0);
  });

  it('no estilo Nintendo, quem confirma é o botão da direita', () => {
    expect(buttonName('xbox', 0)).toBe('A');
    setPadLayout('nintendo');
    expect([0, 1, 2, 3, 4].map(swapFace)).toEqual([1, 0, 3, 2, 4]);
    expect(buttonName('nintendo', 0)).toBe('A');
    expect(buttonName('xbox', 0)).toBe('B');
  });
});
