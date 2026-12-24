import { describe, expect, it } from 'vitest';
import { defaultConfig, defaultPad, heldActions, parseConfig, pictureSize, rebind, type Pad } from './config';

const pad = (pressed: number[], axes = [0, 0]) => ({ axes, buttons: Array.from({ length: 17 }, (_, index) => ({ pressed: pressed.includes(index) })) });

describe('controles do jogo', () => {
  it('troca os botões entre as ações, sem deixar nenhuma vazia', () => {
    const next: Pad = rebind(defaultPad, 'start', 9);
    expect(next.start).toBe(9);
    expect(next.menu).toBe(2);
    expect(new Set(Object.values(next)).size).toBe(Object.keys(next).length);
  });

  it('soma teclado, direcional, analógico e mais de um controle', () => {
    const held = heldActions(defaultConfig(), new Set(['KeyX', 'KeyP']), [pad([1]), pad([9], [-0.9, 0])]);
    expect([...held].sort()).toEqual(['a', 'b', 'left', 'menu']);
  });

  it('recupera o padrão quando a configuração salva é inválida', () => {
    expect(parseConfig('{quebrado')).toEqual(defaultConfig());
    expect(parseConfig(JSON.stringify({ pad: { ...defaultPad, a: 1 }, filter: 'x', volume: 30 }))).toEqual({ ...defaultConfig(), volume: 30 });
    const custom = { ...defaultConfig(), pad: rebind(defaultPad, 'a', 3), size: 'stretch' as const };
    expect(parseConfig(JSON.stringify(custom))).toEqual(custom);
  });

  it('calcula o tamanho da imagem', () => {
    const game = { width: 160, height: 144 };
    expect(pictureSize('integer', game, { width: 1920, height: 1080 })).toEqual({ width: 1120, height: 1008 });
    expect(pictureSize('fit', game, { width: 1920, height: 1080 })).toEqual({ width: 1200, height: 1080 });
  });
});
