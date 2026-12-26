// Corta uma folha de ícones gerada (8 x 5 sobre magenta) em ícones de 68 x 56, no tamanho e no traço dos do pokesprite.
// Uso: node scripts/cut-icon-sheet.mjs <folha.png> <pasta de saída> <pixels da folha por pixel do ícone> <número da Pokédex de cada casa, na ordem>
// Um número seguido de "+" (como 957+) é de quem tem rosa ou roxo no corpo: nele, o que sobrar de roxo não é tratado como resto do fundo.
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const [sheet, out, block, ...ids] = process.argv.slice(2);
const COLUMNS = 8, ROWS = 5, WIDTH = 68, HEIGHT = 56, COLORS = 20;
const { data, info: { width, height } } = await sharp(sheet).removeAlpha().raw().toBuffer({ resolveWithObject: true });

const gap = (a, b) => 2 * (a[0] - b[0]) ** 2 + 4 * (a[1] - b[1]) ** 2 + 3 * (a[2] - b[2]) ** 2;
const light = ([r, g, b]) => 0.3 * r + 0.59 * g + 0.11 * b;
const mean = colors => [0, 1, 2].map(k => colors.reduce((sum, [color, weight]) => sum + color[k] * weight, 0) / colors.reduce((sum, [, weight]) => sum + weight, 0));
const outline = color => color.map(v => Math.min(30, ((color[1] * 2 + v) / 3) * 0.28));
const around = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];

const pixels = Array.from({ length: width * height }, (_, i) => [...data.subarray(i * 3, i * 3 + 3)]);
/** Quanto do fundo magenta há na cor, de 0 a 1. */
const key = pixels.map(([r, g, b]) => Math.max(0, Math.min(r, b) - g) / 255);
// Fundo: o magenta puro e a faixa borrada em volta dele. O roxo de dentro de um desenho fica.
const pure = pixels.map(([r, g, b]) => r > 222 && b > 222 && g < 70);
const solid = key.map((v, i) => !pure[i] && (v < 0.5 || ![-2, -1, 0, 1, 2].some(dy => [-2, -1, 0, 1, 2].some(dx => pure[i + dy * width + dx]))));
const inside = (x, y) => x >= 0 && y >= 0 && x < width && y < height && solid[y * width + x];
// Distância até o fundo, até 3 pixels: é onde a cor dele vaza.
const depth = solid.map(on => (on ? 4 : 0));
for (let step = 1; step <= 3; step++) solid.forEach((on, i) => {
  if (on && depth[i] === 4 && [i - 1, i + 1, i - width, i + width].some(j => depth[j] === step - 1)) depth[i] = step;
});

// Cada desenho é um grupo de pixels ligados; os grupos pertencem à casa onde está o seu centro.
const cells = ids.map(() => []);
const seen = new Set();
solid.forEach((on, start) => {
  if (!on || seen.has(start)) return;
  const part = [start];
  seen.add(start);
  for (const i of part) for (const [dx, dy] of around) {
    const x = (i % width) + dx, y = Math.floor(i / width) + dy, j = y * width + x;
    if (inside(x, y) && !seen.has(j)) { seen.add(j); part.push(j); }
  }
  if (part.length < 30) return;
  const middle = list => (list.reduce((a, b) => Math.min(a, b)) + list.reduce((a, b) => Math.max(a, b))) / 2;
  const column = Math.floor(middle(part.map(i => i % width)) / (width / COLUMNS)), row = Math.floor(middle(part.map(i => Math.floor(i / width))) / (height / ROWS));
  cells[row * COLUMNS + column]?.push(part);
});

await mkdir(out, { recursive: true });
await Promise.all(ids.map(async (name, cell) => {
  const id = name.replace('+', ''), purple = name.endsWith('+');
  const part = cells[cell].flat();
  if (!part.length) return console.log(`${id}: casa vazia`);
  const xs = part.map(i => i % width).sort((a, b) => a - b), ys = part.map(i => Math.floor(i / width)).sort((a, b) => a - b);
  const [x0, x1, y0, y1] = [xs[0], xs.at(-1) + 1, ys[0], ys.at(-1) + 1];
  const source = new Map(part.map(i => [i, (depth[i] < 4 || !purple) && (depth[i] === 1 || key[i] > (purple ? 0.1 : 0.14)) ? outline(pixels[i]) : pixels[i]]));
  // Redução que preserva olhos e traços: o escuro vence quando ocupa boa parte do pixel; senão, vale a média do resto.
  const size = Math.max(Number(block), (x1 - x0) / WIDTH, (y1 - y0) / HEIGHT);
  const w = Math.max(1, Math.round((x1 - x0) / size)), h = Math.max(1, Math.round((y1 - y0) / size));
  const small = new Map();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [l, r, t, b] = [x0 + (x * (x1 - x0)) / w, x0 + ((x + 1) * (x1 - x0)) / w, y0 + (y * (y1 - y0)) / h, y0 + ((y + 1) * (y1 - y0)) / h];
    const covered = [];
    for (let sy = Math.floor(t); sy < b; sy++) for (let sx = Math.floor(l); sx < r; sx++) {
      const color = source.get(sy * width + sx);
      if (color) covered.push([color, (Math.min(r, sx + 1) - Math.max(l, sx)) * (Math.min(b, sy + 1) - Math.max(t, sy))]);
    }
    const area = list => list.reduce((sum, [, weight]) => sum + weight, 0) / ((r - l) * (b - t));
    if (area(covered) < 0.5) continue;
    const dark = covered.filter(([color]) => light(color) < 70), rest = covered.filter(([color]) => light(color) >= 70);
    small.set(y * w + x, mean(area(dark) >= 0.42 * area(covered) ? dark : rest));
  }
  const filled = (x, y) => x >= 0 && x < w && y >= 0 && y < h && small.has(y * w + x);
  const clean = new Map([...small].map(([i, color]) => [i, around.slice(0, 4).every(([dx, dy]) => filled((i % w) + dx, Math.floor(i / w) + dy)) ? color : outline(color)]));
  // Poucas cores, tiradas do próprio desenho.
  const colors = [...clean.values()];
  let palette = [colors[0]];
  while (palette.length < COLORS) {
    const far = colors.reduce((best, color) => { const d = Math.min(...palette.map(p => gap(color, p))); return d > best[1] ? [color, d] : best; }, [null, 500]);
    if (!far[0]) break;
    palette.push(far[0]);
  }
  const nearest = color => palette.reduce((best, p, k) => { const d = gap(color, p); return d < best[1] ? [k, d] : best; }, [0, Infinity])[0];
  for (let round = 0; round < 10; round++) {
    const groups = palette.map(() => []);
    for (const color of colors) groups[nearest(color)].push([color, 1]);
    palette = palette.map((p, k) => (groups[k].length ? mean(groups[k]) : p));
  }
  // Centralizado, com os pés embaixo, como os outros ícones.
  const left = Math.floor((WIDTH - w) / 2), top = HEIGHT - h;
  const image = Buffer.alloc(WIDTH * HEIGHT * 4);
  for (const [i, color] of clean) image.set([...palette[nearest(color)].map(Math.round), 255], ((top + Math.floor(i / w)) * WIDTH + left + (i % w)) * 4);
  await sharp(image, { raw: { width: WIDTH, height: HEIGHT, channels: 4 } }).png({ compressionLevel: 9 }).toFile(path.join(out, `${id}.png`));
}));
