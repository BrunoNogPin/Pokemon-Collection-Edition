// Gera as letras e os desenhos dos menus novos dos jogos de 3DS (usum_ui.bin e usum_ui.h, ao lado de usumfix.c).
//   node forks/ferramentas/menus-3ds.mjs <fredoka-latin-standard-normal.woff2> <pasta usum-addon>
// A fonte é a Fredoka (SIL Open Font License), do pacote @fontsource-variable/fredoka. O resto é desenhado aqui.
import { chromium } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [font, target] = process.argv.slice(2);
const EM = 40, BIG = 8; // tamanho das letras guardadas; a figura de onde a distância é medida é BIG vezes maior
const CHARS = [...new Set([...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), ...Array.from({ length: 64 }, (_, i) => String.fromCharCode(0xc0 + i)), ...'¡¿ª°ºŒœ’‘“”–—…'])];
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'menus-3ds-'));

const flame = (x, y, s, r = 0) => `<path fill="#fff" d="M0 60C-46 40-40-4-14-26C-16-6-2-4-2-18C-2-42 14-56 34-66C24-42 48-30 46 2C45 30 26 54 0 60Z" transform="translate(${x} ${y}) rotate(${r}) scale(${s})"/>`;
const paw = (x, y, s) => `<g fill="#fff" transform="translate(${x} ${y}) rotate(18) scale(${s})"><ellipse rx="26" ry="19" cy="16"/>${[-27, -10, 9, 27].map((a, i) => `<circle cx="${a}" cy="${[-6, -17, -18, -7][i]}" r="7.5"/>`).join('')}</g>`;
const ring = (x, y, r, w, o = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#fff" stroke-width="${w}" opacity="${o}"/>`;
const ball = (x, y, r, o) => `<g opacity="${o}">${ring(x, y, r, r * 0.16)}<path d="M${x - r} ${y}h${r * 0.62}M${x + r} ${y}h${-r * 0.62}" stroke="#fff" stroke-width="${r * 0.16}"/>${ring(x, y, r * 0.36, r * 0.16)}</g>`;
/** Desenhos: [nome, largura e altura guardadas, área do desenho, conteúdo]. Só a cobertura fica; a cor é posta no jogo. */
const ART = [
  ['FLAMES', 360, 128, '0 0 404 144', [0, 1, 2, 3, 4, 5].map(i => flame(30 + i * 74, 102 + (i % 2) * 14, 1.05, i * 9 - 22)).join('')],
  ['EMBERS', 360, 128, '0 0 404 144', [0, 1, 2, 3].map(i => flame(60 + i * 100, 8, 0.7, 180)).join('')],
  ['BALL', 256, 108, '0 0 290 122', ball(153, 61, 96, 1) + ball(153, 61, 150, 0.55)],
  ['RAYS', 240, 108, '0 0 270 122', ring(135, 152, 120, 16) + ring(135, 152, 82, 12) + [-70, -35, 0, 35, 70].map(a => `<path fill="#fff" opacity=".6" d="M-9 0L0-190L9 0Z" transform="translate(135 152) rotate(${a})"/>`).join('')],
  ['PAWS', 240, 108, '0 0 270 122', paw(66, 88, 1) + paw(210, 30, 0.95) + '<path d="M-10 96q70-40 140 0t150 0" fill="none" stroke="#fff" stroke-width="7" opacity=".55"/>'],
  ['WAVE', 360, 100, '0 0 592 164', '<path fill="#fff" d="M-4 118C170 96 230 26 430 30S596 60 596 60V168H-4Z"/>'],
  ['RINGS', 120, 100, '0 0 197 164', ring(127, 70, 92, 14) + ring(127, 70, 56, 10)],
  ['ARROW', 64, 64, '0 0 100 100', '<path d="M38 44h30a15 15 0 0 1 0 32H42" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round"/><path fill="#fff" d="M46 18L14 44L46 70Z"/>'],
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 1600 } });
await page.setContent(`<style>@font-face{font-family:F;src:url(data:font/woff2;base64,${fs.readFileSync(font).toString('base64')});font-weight:300 700;font-stretch:75% 125%}body{margin:0;background:#000}</style><canvas id=c></canvas>`);
const size = EM * BIG;
const glyphs = await page.evaluate(async ({ chars, size }) => {
  const style = `600 ${size}px F`;
  await document.fonts.load(style);
  const canvas = document.getElementById('c'), pen = canvas.getContext('2d', { willReadFrequently: true });
  canvas.width = canvas.height = size * 2;
  const out = [];
  for (const char of chars) {
    pen.fillStyle = '#000'; pen.fillRect(0, 0, size * 2, size * 2);
    pen.font = style; pen.fontStretch = 'semi-condensed'; pen.fillStyle = '#fff';
    pen.fillText(char, size / 2, size * 1.3);
    out.push({ char, advance: pen.measureText(char).width, png: canvas.toDataURL('image/png').split(',')[1] });
  }
  return out;
}, { chars: CHARS, size });
glyphs.forEach((glyph, index) => fs.writeFileSync(path.join(work, `g${index}.png`), Buffer.from(glyph.png, 'base64')));
for (const [name, width, height, box, body] of ART) {
  await page.setViewportSize({ width, height });
  await page.setContent(`<style>body{margin:0;background:#000}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${box}" preserveAspectRatio="none">${body}</svg>`);
  await page.screenshot({ path: path.join(work, `${name}.png`) });
}
await browser.close();
fs.writeFileSync(path.join(work, 'pieces.json'), JSON.stringify({ em: EM, big: BIG, glyphs: glyphs.map(({ char, advance }) => [char.codePointAt(0), advance]), art: ART.map(([name]) => name) }));
const done = spawnSync('python', [path.join(path.dirname(fileURLToPath(import.meta.url)), 'menus-3ds.py'), work, target], { stdio: 'inherit' });
process.exit(done.status ?? 1);
