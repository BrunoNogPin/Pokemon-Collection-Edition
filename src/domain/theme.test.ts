import { describe, expect, it } from 'vitest';
import { catalog } from './catalog';
import { skinOf, THEMES } from './theme';

const luminance = (color: string) => {
  const [r, g, b] = [1, 3, 5].map(start => {
    const channel = parseInt(color.slice(start, start + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y); return (high + 0.05) / (low + 0.05); };

describe('cores por jogo', () => {
  it('todo jogo tem as suas, legíveis', () => {
    for (const { id } of catalog.flatMap(group => group.games)) {
      expect(THEMES, id).toHaveProperty([id]);
      expect(skinOf(id), id).not.toBe('home');
    }
    for (const [id, [panel, pick, cursor]] of Object.entries(THEMES)) {
      expect(contrast(panel, '#ffffff'), `${id}: texto no painel`).toBeGreaterThan(7);
      expect(contrast(pick, '#0d1412'), `${id}: texto no escolhido`).toBeGreaterThan(6);
      expect(contrast(panel, cursor), `${id}: seta`).toBeGreaterThan(4);
    }
  });
});
