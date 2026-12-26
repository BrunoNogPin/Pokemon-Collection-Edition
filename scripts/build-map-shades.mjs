// Sombra das regiões ainda não visitadas no mapa-múndi: um pedaço da pintura em cinza escuro, no formato da costa.
// Rode de novo só se mudar a pintura (Assets/_standard/mapa/mundo.webp) ou o contorno em src/domain/world.ts.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { ART, coast, HALVES, landBox, REGION_IDS } from '../src/domain/world.ts';

const folder = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'Assets', '_standard', 'mapa');
const painting = path.join(folder, 'mundo.webp');
const scale = (await sharp(painting).metadata()).width / ART.width;
const OPACITY = 0.82;

await Promise.all(REGION_IDS.filter(id => id !== 'hisui').map(async id => {
  const box = landBox(id);
  const size = { width: Math.round(box.width * scale), height: Math.round(box.height * scale) };
  const half = HALVES[id];
  const mask = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}" viewBox="${box.x} ${box.y} ${box.width} ${box.height}">
    ${half ? `<clipPath id="half"><path d="${half}"/></clipPath>` : ''}
    <rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" fill="#000"/>
    <g fill="#fff" stroke="#fff" stroke-width="14" ${half ? 'clip-path="url(#half)"' : ''}>${coast(id).map(d => `<path d="${d}"/>`).join('')}</g>
  </svg>`)).blur(3 * scale).linear(OPACITY, 0).extractChannel(0).toBuffer();
  // Em duas etapas: a sharp aplicaria o escurecimento também à transparência.
  const dark = await sharp(painting)
    .extract({ left: Math.round((box.x - ART.x) * scale), top: Math.round((box.y - ART.y) * scale), ...size })
    .grayscale().linear(0.5, 0).toColourspace('srgb').png().toBuffer();
  await sharp(dark).joinChannel(mask).webp({ quality: 82 }).toFile(path.join(folder, `sombra-${id}.webp`));
}));
console.log('Sombras do mapa refeitas.');
