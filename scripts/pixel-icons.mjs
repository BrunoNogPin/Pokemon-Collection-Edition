// Transforma ícones de borda suave em pixel art no padrão dos demais: borda dura, contorno escuro e poucas cores.
// Uso: node scripts/pixel-icons.mjs <pasta de entrada> <pasta de saída> [lado em pixels, para itens]
import { mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const toLab = rgb => {
  const [r, g, b] = rgb.map(v => (v /= 255) > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92);
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b);
  const m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b);
  const s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.026 * l + 0.7828 * m - 0.8087 * s];
};
const toRgb = ([L, a, b]) => {
  const l = (L + 0.3963 * a + 0.2158 * b) ** 3, m = (L - 0.1056 * a - 0.0639 * b) ** 3, s = (L - 0.0895 * a - 1.2914 * b) ** 3;
  return [4.0767 * l - 3.3077 * m + 0.231 * s, -1.2684 * l + 2.6098 * m - 0.3413 * s, -0.0042 * l - 0.7034 * m + 1.7076 * s]
    .map(v => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))));
};
const distance = (a, b) => (a[0] - b[0]) ** 2 + 2.2 * ((a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);

export async function pixelate(input, colors = 16) {
  const { data, info: { width, height } } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const solid = Uint8Array.from({ length: width * height }, (_, i) => (data[i * 4 + 3] >= 120 ? 1 : 0));
  const at = (x, y) => x >= 0 && y >= 0 && x < width && y < height && solid[y * width + x] === 1;
  const around = (x, y) => [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)];
  // Pixels soltos somem.
  for (let i = 0; i < solid.length; i++) if (solid[i] && !around(i % width, Math.floor(i / width)).some(Boolean)) solid[i] = 0;
  const original = new Map();
  for (let i = 0; i < solid.length; i++) if (solid[i]) original.set(i, toLab([...data.subarray(i * 4, i * 4 + 3)]));
  // Nitidez: afasta cada pixel da média dos vizinhos.
  const pixels = [...original].map(([i, color]) => {
    const near = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = i % width + dx, y = Math.floor(i / width) + dy;
      if (at(x, y)) near.push(original.get(y * width + x));
    }
    return [i, color.map((v, k) => (v + (v - near.reduce((sum, c) => sum + c[k], 0) / near.length) * (k ? 0.5 : 0.9)) * (k ? 1.12 : 1))];
  });
  // Poucas cores: agrupa as parecidas (k-means a partir das mais distantes entre si).
  let palette = [pixels.reduce((dark, [, c]) => (c[0] < dark[0] ? c : dark), [9, 0, 0])];
  while (palette.length < colors) {
    const [far, gap] = pixels.reduce((best, [, c]) => { const d = Math.min(...palette.map(p => distance(c, p))); return d > best[1] ? [c, d] : best; }, [null, 0.0004]);
    if (!far) break;
    palette.push(far);
  }
  const nearest = color => palette.reduce((best, p, k) => { const d = distance(color, p); return d < best[1] ? [k, d] : best; }, [0, Infinity])[0];
  for (let round = 0; round < 14; round++) {
    const sums = palette.map(() => [0, 0, 0, 0]);
    for (const [, c] of pixels) { const sum = sums[nearest(c)]; c.forEach((v, k) => { sum[k] += v; }); sum[3]++; }
    palette = palette.map((p, k) => (sums[k][3] ? p.map((_, axis) => sums[k][axis] / sums[k][3]) : p));
  }
  const out = Buffer.alloc(width * height * 4);
  for (const [i, c] of pixels) {
    const [L, a, b] = palette[nearest(c)];
    const edge = !around(i % width, Math.floor(i / width)).every(Boolean);
    out.set([...toRgb(edge ? [Math.min(0.17, L * 0.3), a * 0.25, b * 0.25] : [L, a, b]), 255], i * 4);
  }
  return sharp(out, { raw: { width, height, channels: 4 } }).png({ compressionLevel: 9 }).toBuffer();
}

if (process.argv[1] === import.meta.filename) {
  const [from, to, side] = process.argv.slice(2);
  await mkdir(to, { recursive: true });
  const files = (await readdir(from)).filter(file => file.endsWith('.png'));
  await Promise.all(files.map(async file => {
    let input = path.join(from, file);
    if (side) {
      // Item: centralizado num quadro quadrado, com um pixel livre em volta para o contorno.
      const fitted = await sharp(await sharp(input).trim().toBuffer()).resize(side - 4, side - 4, { fit: 'inside', withoutEnlargement: true }).toBuffer();
      input = await sharp({ create: { width: Number(side), height: Number(side), channels: 4, background: '#0000' } }).composite([{ input: fitted }]).png().toBuffer();
    }
    await sharp(await pixelate(input, side ? 12 : 16)).toFile(path.join(to, file));
  }));
  console.log(`${files.length} ícones convertidos.`);
}
