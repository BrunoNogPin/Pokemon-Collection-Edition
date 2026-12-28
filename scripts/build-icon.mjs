// Desenha o ícone do launcher (electron/icon.ico e public/icon.png): a mesma Poké Ball em todos os tamanhos que o Windows usa.
// Nos pequenos o contorno é mais grosso, para não sumir na barra de tarefas. Uso: node scripts/build-icon.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DARK = '#0f2826';

function ball(size) {
  const line = size <= 24 ? 9 : size <= 48 ? 7.5 : 6; // em centésimos do ícone
  const radius = 50 - line / 2 - (size <= 48 ? 0 : 1);
  const button = size <= 24 ? 15 : 14;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
    <defs>
      <radialGradient id="r" cx=".36" cy=".2" r=".9"><stop offset="0" stop-color="#ff6b5e"/><stop offset=".5" stop-color="#e8392f"/><stop offset="1" stop-color="#b41f1f"/></radialGradient>
      <radialGradient id="w" cx=".4" cy=".3" r=".9"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#f1f4f4"/><stop offset="1" stop-color="#c9d3d3"/></radialGradient>
      <clipPath id="c"><circle cx="50" cy="50" r="${radius}"/></clipPath>
    </defs>
    <g clip-path="url(#c)"><rect width="100" height="50" fill="url(#r)"/><rect y="50" width="100" height="50" fill="url(#w)"/><rect y="${50 - line / 2}" width="100" height="${line}" fill="${DARK}"/></g>
    <circle cx="50" cy="50" r="${radius}" fill="none" stroke="${DARK}" stroke-width="${line}"/>
    <circle cx="50" cy="50" r="${button}" fill="#fff" stroke="${DARK}" stroke-width="${line}"/>
    ${size > 48 ? '<circle cx="50" cy="50" r="6.5" fill="#dfe7e6"/>' : ''}
  </svg>`);
}

const SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256];
const images = await Promise.all(SIZES.map(size => sharp(ball(size)).png().toBuffer()));
const head = Buffer.alloc(6 + 16 * SIZES.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(SIZES.length, 4);
let at = head.length;
SIZES.forEach((size, index) => {
  const entry = 6 + 16 * index;
  head.writeUInt8(size % 256, entry);
  head.writeUInt8(size % 256, entry + 1);
  head.writeUInt16LE(1, entry + 4);
  head.writeUInt16LE(32, entry + 6);
  head.writeUInt32LE(images[index].length, entry + 8);
  head.writeUInt32LE(at, entry + 12);
  at += images[index].length;
});
fs.writeFileSync(path.join(root, 'electron', 'icon.ico'), Buffer.concat([head, ...images]));
fs.writeFileSync(path.join(root, 'public', 'icon.png'), images[SIZES.indexOf(64)]);
console.log(`Ícone em ${SIZES.length} tamanhos.`);
