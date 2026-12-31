import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const sharp = require('../../electron/sharp-textures.cjs');
const remaster = require('../../electron/remaster.cjs');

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

describe('texturas nítidas do 3DS', () => {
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

  it('refaz só as que faltam e passa por cima de um arquivo estragado', async () => {
    sharp.turn(root, true);
    sharp.environment(root);
    const { originals, pack } = sharp.placesOf(root), image = sharp.encodePng(make(8, 8, () => [9, 9, 9, 255]));
    writeFileSync(path.join(originals, 'tex1_8x8_00AA_0.png'), image);
    writeFileSync(path.join(originals, 'tex1_8x8_00BB_0.png'), 'estragado');
    writeFileSync(path.join(originals, 'tex1_8x8_00CC_0.png'), image);
    writeFileSync(path.join(pack, 'tex1_8x8_00CC_0.png'), 'já feita');
    await sharp.improveAll({ originals, pack }, undefined, 1, false);
    expect(sharp.decodePng(readFileSync(path.join(pack, 'tex1_8x8_00AA_0.png'))).width).toBe(32);
    expect(existsSync(path.join(pack, 'tex1_8x8_00BB_0.png'))).toBe(false);
    expect(readFileSync(path.join(pack, 'tex1_8x8_00CC_0.png'), 'utf8')).toBe('já feita');
  });

  it('refaz com a IA os desenhos feitos antes dela, e só eles', () => {
    sharp.turn(root, true);
    sharp.environment(root);
    const places = sharp.placesOf(root), names = ['tex1_16x16_00AA_0.png', 'tex1_16x16_00BB_0.png', 'tex1_512x16_00CC_0.png'];
    for (const name of names) { writeFileSync(path.join(places.originals, name), ''); writeFileSync(path.join(places.pack, name), ''); utimesSync(path.join(places.pack, name), 1000, 1000); }
    expect(sharp.missingFrom(places)).toEqual([]);
    writeFileSync(places.recipe, '');
    utimesSync(places.recipe, 2000, 2000);
    utimesSync(path.join(places.pack, names[1]!), 3000, 3000);
    expect(sharp.missingFrom(places)).toEqual(remaster.isReady() ? [names[0]] : []);
  });

  it('guarda a transparência do jogo e a cor escondida embaixo dela', () => {
    const image = make(8, 8, x => (x < 4 ? [10, 200, 10, 255] : [0, 0, 0, 0]));
    const four = (from: (x: number, y: number) => number[]) => make(32, 32, (x, y) => from(x >> 2, y >> 2));
    const ours = four((x, y) => at(image, x, y));
    const out: Image = sharp.keepAlpha(image, four(x => (x < 4 ? [20, 210, 20, 255] : [10, 200, 10, 0])), ours);
    expect([at(out, 2, 2), at(out, 30, 2)]).toEqual([[20, 210, 20, 255], [0, 0, 0, 0]]);
    expect(at(sharp.keepAlpha(image, four(() => [20, 210, 20, 255]), ours), 30, 2)[3]).toBe(0);
  });

  it('só continua a imagem do outro lado quando ela se repete', () => {
    const ramp = make(16, 32, (_x, y) => [y * 8, 80, 255 - y * 8, 255]), tile = make(16, 16, (x, y) => ((x + y) % 4 < 2 ? [200, 60, 20, 255] : [30, 60, 90, 255]));
    expect([remaster.repeats(ramp), remaster.repeats(tile)]).toEqual([{ across: true, down: false }, { across: true, down: true }]);
    // A última linha é esticada pelo jogo em alguns botões: não pode puxar a cor da primeira.
    expect(Math.abs(at(sharp.improve(ramp), 20, 127)[0] - 248)).toBeLessThan(12);
  });

  it('não perde pontos soltos, como as estrelas de um céu', () => {
    const image = make(16, 16, (x, y) => (x === 8 && y === 8 ? [255, 255, 200, 255] : [255, 255, 200, 0])), four = (from: (x: number, y: number) => number[]) => make(64, 64, (x, y) => from(x >> 2, y >> 2));
    expect(at(sharp.keepAlpha(image, four(() => [255, 255, 200, 0]), four((x, y) => at(image, x, y))), 34, 34)[3]).toBe(255);
  });

  it('separa cor e transparência para a IA e devolve a cor do jogo', () => {
    const image = make(16, 16, x => (x < 8 ? [40, 120, 200, 255] : [255, 0, 255, 0]));
    const { colour, alpha } = remaster.split(image) as { colour: Image; alpha: Image };
    expect([colour.width, at(colour, 30, 16), at(alpha, 9, 16)[0], at(alpha, 30, 16)[0]]).toEqual([32, [40, 120, 200, 255], 255, 0]);
    // Uma "IA" que só repete os pontos e escurece tudo um pouco.
    const grow = (from: Image, loss: number): Image => make(from.width * 4, from.height * 4, (x, y) => at(from, x >> 2, y >> 2).map((value, index) => (index < 3 ? value - loss : value)));
    const out: Image = remaster.join(image, colour, grow(colour, 20), grow(alpha, 0), sharp.resize);
    expect([out.width, at(out, 10, 32), at(out, 50, 32)[3]]).toEqual([64, [40, 120, 200, 255], 0]);
  });
});
