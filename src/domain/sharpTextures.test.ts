import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const sharp = require('../../electron/sharp-textures.cjs');

interface Image { width: number; height: number; pixels: Uint8Array }
const make = (width: number, height: number, colour: (x: number, y: number) => number[]): Image => {
  const pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) pixels.set(colour(x, y), (y * width + x) * 4);
  return { width, height, pixels };
};
const at = (image: Image, x: number, y: number) => [...image.pixels.slice((y * image.width + x) * 4, (y * image.width + x) * 4 + 4)];

let root: string;
beforeEach(() => { root = mkdtempSync(path.join(os.tmpdir(), 'nitidas-')); });
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('menus e letras nítidos do 3DS', () => {
  it('lê o PNG que escreveu', () => {
    const image = make(9, 5, (x, y) => [x * 20, y * 40, 7, 255 - x]);
    expect(sharp.decodePng(sharp.encodePng(image))).toEqual(image);
  });

  it('recusa um arquivo que não é PNG', () => expect(() => sharp.decodePng(Buffer.from('nada disso aqui'))).toThrow());

  it('mantém a cor de uma imagem lisa, com 4 vezes o tamanho', () => {
    const image: Image = sharp.improve(make(16, 8, () => [40, 120, 200, 255]));
    expect([image.width, image.height]).toEqual([64, 32]);
    for (const [x, y] of [[0, 0], [31, 16], [63, 31]] as const) at(image, x, y).forEach((value, index) => expect(Math.abs(value - [40, 120, 200, 255][index]!)).toBeLessThanOrEqual(1));
  });

  it('mantém a borda firme entre duas cores', () => {
    const image: Image = sharp.improve(make(16, 16, x => (x < 8 ? [200, 30, 30, 255] : [30, 30, 200, 255])));
    const blurred = Array.from({ length: 24 }, (_, index) => at(image, 20 + index, 32)[0]!).filter(red => red > 45 && red < 185);
    expect(blurred.length).toBeLessThanOrEqual(3);
  });

  it('mantém a transparência em volta das letras', () => {
    const image: Image = sharp.improve(make(16, 16, x => [255, 255, 255, x >= 6 && x < 10 ? 255 : 0]));
    expect([at(image, 2, 30)[3], at(image, 32, 30)[3], at(image, 60, 30)[3]]).toEqual([0, 255, 0]);
  });

  it('só dobra as grandes e deixa de fora as minúsculas e as enormes', () => {
    const big: Image = sharp.improve(make(1024, 8, () => [255, 255, 255, 90]));
    expect([big.width, big.height]).toEqual([2048, 16]);
    expect(sharp.improve(make(4, 16, () => [0, 0, 0, 255]))).toBeNull();
    expect(sharp.improve(make(2048, 16, () => [0, 0, 0, 255]))).toBeNull();
  });

  it('só entra na abertura do jogo quando está ligado e a pessoa não tem um pacote dela', () => {
    expect(sharp.environment(root)).toEqual({});
    sharp.turn(root, true);
    const { originals, pack } = sharp.placesOf(root);
    expect(sharp.environment(root)).toEqual({ ZAKURO_HD_DUMP: originals, ZAKURO_HD_TEXTURES: pack });
    expect(readdirSync(pack)).toHaveLength(1);
    mkdirSync(path.join(root, 'data/hd-textures/jogo'), { recursive: true });
    writeFileSync(path.join(root, 'data/hd-textures/jogo/tex1_8x8_AA_0.png'), '');
    expect(sharp.environment(root)).toEqual({});
    sharp.turn(root, false);
    expect(sharp.isOn(root)).toBe(false);
  });

  it('refaz só as que faltam e passa por cima de um arquivo estragado', () => {
    sharp.turn(root, true);
    sharp.environment(root);
    const { originals, pack } = sharp.placesOf(root), image = sharp.encodePng(make(8, 8, () => [9, 9, 9, 255]));
    writeFileSync(path.join(originals, 'tex1_8x8_00AA_0.png'), image);
    writeFileSync(path.join(originals, 'tex1_8x8_00BB_0.png'), 'estragado');
    writeFileSync(path.join(originals, 'tex1_8x8_00CC_0.png'), image);
    writeFileSync(path.join(pack, 'tex1_8x8_00CC_0.png'), 'já feita');
    sharp.improveAll({ originals, pack });
    expect(sharp.decodePng(readFileSync(path.join(pack, 'tex1_8x8_00AA_0.png'))).width).toBe(32);
    expect(existsSync(path.join(pack, 'tex1_8x8_00BB_0.png'))).toBe(false);
    expect(readFileSync(path.join(pack, 'tex1_8x8_00CC_0.png'), 'utf8')).toBe('já feita');
  });
});
