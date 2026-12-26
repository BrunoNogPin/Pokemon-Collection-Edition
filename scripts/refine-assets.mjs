// Padroniza os Pokémon de capa e os logos: tira o contorno claro que sobrou do recorte, amplia os pequenos com o
// Real-ESRGAN (tools/realesrgan) e corta a sobra transparente, para todos chegarem à tela com a mesma nitidez.
//   node scripts/refine-assets.mjs [nome…]      lê Assets/_standard/{mascote,logo} e grava em Assets/_standard/refinado/
// Rode depois de trocar uma arte e antes do sync-assets. Os originais ficam como estão.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const standard = path.join(root, 'Assets', '_standard');
const upscaler = path.join(root, 'tools', 'realesrgan', 'realesrgan-ncnn-vulkan.exe');
const MAX_SIDE = 1600;
const PLAIN = 0.35; // parte da ampliação simples na mistura
const GHOST = 24; // transparência que não se vê
const SPECK = 40; // pixels de uma sujeira solta
/** Largura, em pixels da arte original, do contorno claro que veio com o recorte. */
const FRINGE = { giratina: 2, eevee: 3, pikachu: 2, 'pikachu-letsgo': 3, zekrom: 1, 'necrozma-moon': 1, 'kyurem-black': 1, rayquaza: 1 };
/** Red, Green e Blue: o "Pokémon" do logo de Gold e o nome da versão de cada um, na mesma altura e na mesma distância. */
const LETTERS = 150; // altura das letras da versão, para um logo de 1600 de largura
const LETTERS_TOP = 568;
const OUTLINE = 18;
const FIRST = { 'red-version': true, 'green-version-logo': true, 'blue-version': true };

const only = process.argv.slice(2);
const load = async file => { const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, width: info.width, height: info.height }; };
const image = ({ data, width, height }, channels = 4) => sharp(data, { raw: { width, height, channels } });

/** Peças separadas da arte, cada uma com a lista dos seus pontos. */
function pieces({ data, width, height }) {
  const seen = new Uint8Array(width * height);
  const list = [];
  for (let start = 0; start < seen.length; start++) {
    if (seen[start] || data[start * 4 + 3] <= GHOST) continue;
    const group = [start];
    seen[start] = 1;
    for (let at = 0; at < group.length; at++) {
      const x = group[at] % width;
      for (const next of [x > 0 ? group[at] - 1 : -1, x < width - 1 ? group[at] + 1 : -1, group[at] - width, group[at] + width]) {
        if (next < 0 || next >= seen.length || seen[next] || data[next * 4 + 3] <= GHOST) continue;
        seen[next] = 1;
        group.push(next);
      }
    }
    list.push(group);
  }
  return list;
}
const erase = ({ data }, group) => { for (const pixel of group) data[pixel * 4 + 3] = 0; };

/** Apaga resíduos quase invisíveis e sujeiras soltas. */
function clean(art) {
  for (let index = 3; index < art.data.length; index += 4) if (art.data[index] <= GHOST) art.data[index] = 0;
  for (const group of pieces(art)) if (group.length < SPECK) erase(art, group);
}
function keepLargest(art) {
  const [, ...rest] = pieces(art).sort((one, other) => other.length - one.length);
  for (const group of rest) erase(art, group);
}

/** Encolhe a silhueta em 1 pixel: cada ponto fica com a menor opacidade da vizinhança. */
function shrink({ data, width, height }) {
  const alpha = Uint8Array.from({ length: width * height }, (_, index) => data[index * 4 + 3]);
  const at = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : alpha[y * width + x]);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data[(y * width + x) * 4 + 3] = Math.min(at(x, y), at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1));
}

/** Estende as cores da borda para fora da silhueta, pela média dos vizinhos, para nada de estranho vazar ao ampliar. */
function bleed({ data, width, height }, rounds) {
  const known = Uint8Array.from({ length: width * height }, (_, index) => Number(data[index * 4 + 3] > 200));
  const around = index => {
    const [x, y] = [index % width, Math.floor(index / width)];
    const list = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && x + dx >= 0 && x + dx < width && y + dy >= 0 && y + dy < height) list.push(index + dy * width + dx);
    return list;
  };
  let edge = [];
  for (let index = 0; index < known.length; index++) if (known[index]) edge.push(index);
  for (let round = 0; round < rounds && edge.length; round++) {
    const next = [...new Set(edge.flatMap(index => around(index).filter(other => !known[other])))];
    const colors = next.map(index => {
      const near = around(index).filter(other => known[other]);
      return [0, 1, 2].map(channel => Math.round(near.reduce((sum, other) => sum + data[other * 4 + channel], 0) / near.length));
    });
    next.forEach((index, order) => { known[index] = 1; data.set(colors[order], index * 4); });
    edge = next;
  }
}

/** Corta a sobra transparente. */
async function trimmed(art) {
  let left = art.width, top = art.height, right = -1, bottom = -1;
  for (let y = 0; y < art.height; y++) for (let x = 0; x < art.width; x++) if (art.data[(y * art.width + x) * 4 + 3] > GHOST) { left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); }
  const { data, info } = await image(art).extract({ left, top, width: right - left + 1, height: bottom - top + 1 }).raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

const run = (program, args) => new Promise((done, fail) => { const child = spawn(program, args, { stdio: 'ignore', windowsHide: true }); child.on('error', fail); child.on('exit', code => (code === 0 ? done() : fail(new Error(`Real-ESRGAN: ${code}`)))); });

/** Amplia 4 vezes: as cores pelo Real-ESRGAN; a silhueta à parte, com a borda firme. */
async function enlarge(art, work, name) {
  bleed(art, 12);
  const [from, to] = [path.join(work, `${name}.png`), path.join(work, `${name}-4x.png`)];
  await image(art).removeAlpha().png().toFile(from);
  await run(upscaler, ['-i', from, '-o', to, '-n', 'realesrgan-x4plus-anime', '-s', '4']);
  const [width, height] = [art.width * 4, art.height * 4];
  // O desfoque desmancha os degraus do recorte original; a curva abaixo devolve a firmeza.
  const alpha = await image(art).extractChannel(3).resize(width, height, { kernel: 'cubic' }).blur(3).raw().toBuffer();
  // Um pouco da ampliação simples por cima: o Real-ESRGAN sozinho transforma grão em bolinhas.
  const plain = await image(art).removeAlpha().resize(width, height, { kernel: 'cubic' }).ensureAlpha(PLAIN).png().toBuffer();
  const color = await sharp(to).removeAlpha().composite([{ input: plain }]).removeAlpha().raw().toBuffer();
  const data = Buffer.alloc(width * height * 4);
  for (let index = 0; index < alpha.length; index++) {
    color.copy(data, index * 4, index * 3, index * 3 + 3);
    const edge = Math.min(1, Math.max(0, (alpha[index] / 255 - 0.36) / 0.34));
    data[index * 4 + 3] = Math.round(255 * edge * edge * (3 - 2 * edge));
  }
  return { data, width, height };
}

async function refine(file, name, work) {
  let art = await load(file);
  clean(art);
  for (let step = 0; step < (FRINGE[name] ?? 0); step++) shrink(art);
  art = await trimmed(art);
  const small = Math.max(art.width, art.height) < MAX_SIDE * 0.85;
  if (small) art = await trimmed(await enlarge(art, work, name));
  return { art, small };
}
const save = (art, file) => image(art).resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true }).webp({ quality: 92, alphaQuality: 100, smartSubsample: true }).toFile(file);

const mask = (width, height, value) => ({ data: Buffer.from(Uint8Array.from({ length: width * height }, (_, index) => Math.round(255 * Math.min(1, Math.max(0, value(index)))))), width, height });
const resized = async (one, width, height) => ({ data: await image(one, 1).resize(width, height, { fit: 'fill' }).extractChannel(0).raw().toBuffer(), width, height });

/** O logo de uma das três primeiras versões: letras brancas recortadas do original, com o mesmo contorno, sob o mesmo "Pokémon". */
async function firstLogo(file, word, work, name) {
  const { data, width, height } = await enlarge(await load(file), work, name);
  // Só as letras da versão são brancas no pé destes logos.
  const letters = mask(width, height, index => (index < width * height * 0.71 || data[index * 4 + 3] < 128 ? 0 : (Math.min(data[index * 4], data[index * 4 + 1], data[index * 4 + 2]) - 110) / 60));
  let left = width, top = height, right = 0, bottom = 0;
  letters.data.forEach((value, index) => { if (value > 128) { const [x, y] = [index % width, Math.floor(index / width)]; left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); } });
  const cut = { data: await image(letters, 1).extract({ left, top, width: right - left + 1, height: bottom - top + 1 }).extractChannel(0).raw().toBuffer(), width: right - left + 1, height: bottom - top + 1 };
  const text = await resized(cut, Math.round(cut.width * LETTERS / cut.height), LETTERS);
  const full = [text.width + OUTLINE * 4, LETTERS + OUTLINE * 4];
  const inside = await sharp({ create: { width: full[0], height: full[1], channels: 3, background: '#000' } }).composite([{ input: await image(text, 1).png().toBuffer(), left: OUTLINE * 2, top: OUTLINE * 2 }]).extractChannel(0).raw().toBuffer();
  const spread = await image({ data: inside, width: full[0], height: full[1] }, 1).blur(OUTLINE * 0.62).extractChannel(0).raw().toBuffer();
  const plate = Buffer.alloc(full[0] * full[1] * 4);
  for (let index = 0; index < inside.length; index++) {
    const around = Math.max(inside[index] / 255, Math.min(1, Math.max(0, (spread[index] / 255 - 0.05) / 0.05)));
    const white = inside[index] / 255;
    for (const [channel, dark] of [23, 21, 29].entries()) plate[index * 4 + channel] = Math.round(dark + (255 - dark) * white);
    plate[index * 4 + 3] = Math.round(255 * around);
  }
  const canvas = sharp({ create: { width: MAX_SIDE, height: LETTERS_TOP + LETTERS + OUTLINE * 2, channels: 4, background: '#0000' } });
  return load(await canvas.composite([{ input: word, left: 0, top: 0 }, { input: await image({ data: plate, width: full[0], height: full[1] }).png().toBuffer(), left: Math.round((MAX_SIDE - full[0]) / 2), top: LETTERS_TOP - OUTLINE * 2 }]).png().toBuffer());
}
/** O "Pokémon" sozinho, do logo de Gold: a maior peça dele. */
async function wordmark(work) {
  const art = await load(path.join(standard, 'logo', 'pokemongoldlogo-logo.png'));
  keepLargest(art);
  return image(await trimmed(await enlarge(await trimmed(art), work, 'pokemon'))).resize({ width: MAX_SIDE }).png().toBuffer();
}

const work = mkdtempSync(path.join(os.tmpdir(), 'artes-'));
try {
  const jobs = ['mascote', 'logo'].flatMap(kind => {
    mkdirSync(path.join(standard, 'refinado', kind), { recursive: true });
    return readdirSync(path.join(standard, kind)).filter(file => /\.(png|webp)$/.test(file)).map(file => ({ kind, file, name: path.parse(file).name }));
  }).filter(({ name }) => (only.length ? only.includes(name) : true));
  if (!existsSync(upscaler)) throw new Error('Falta tools/realesrgan (o programa que amplia as artes).');
  const word = jobs.some(({ name }) => FIRST[name]) ? await wordmark(work) : null;
  // Dois por vez: o Real-ESRGAN usa a placa de vídeo.
  await Promise.all([0, 1].map(async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const file = path.join(standard, job.kind, job.file);
      const { art, small } = FIRST[job.name] ? { art: await firstLogo(file, word, work, job.name), small: true } : await refine(file, job.name, work);
      const { width, height } = await save(art, path.join(standard, 'refinado', job.kind, `${job.name}.webp`));
      console.log(`${small ? 'ampliado ' : 'aparado  '} ${job.kind}/${job.name} ${width}×${height}`);
    }
  }));
} finally { rmSync(work, { recursive: true, force: true }); }
