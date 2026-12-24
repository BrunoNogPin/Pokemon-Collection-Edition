import { copyFile, mkdir, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const incomingDir = path.join(root, 'Assets', '_incoming');
const enhancedDir = path.join(root, 'Assets', '_enhanced');
const standardDir = path.join(root, 'Assets', '_standard');
const attentionDir = path.join(root, 'Assets', '_needs-attention');
await mkdir(incomingDir, { recursive: true });
await mkdir(standardDir, { recursive: true });
await mkdir(attentionDir, { recursive: true });

// Categorias dentro de _standard/ (pedido do autor): logo · mascote · trainers · background.
const KIND_DIRS = { logo: 'logo', mascot: 'mascote', trainer: 'trainers', background: 'background' };
for (const dir of Object.values(KIND_DIRS)) await mkdir(path.join(standardDir, dir), { recursive: true });

// Padrão profissional do ASSETS_GUIDE.md:
// logo PNG largura 1000 | mascote PNG altura 800 | fundo JPG 1920×1080 cover | treinador PNG altura 700.
function classify(file) {
  const name = file.toLowerCase();
  if (name.includes('logo') || name.includes('version') || /pok(%3f|é|e)mon[_\- ]/.test(name) || name.includes('hgss_logo')) return 'logo';
  if (name.startsWith('bg-') || name.includes('background') || name.includes('fundo')) return 'background';
  if (name.includes('trainer') || ['brendan', 'gold', 'hilbert', 'lucas', 'elio', 'florian', 'sword', 'x trainer'].some(t => name.startsWith(t))) return 'trainer';
  return 'mascot';
}

const files = (await readdir(incomingDir)).filter(f => !f.startsWith('.'));
if (files.length === 0) {
  console.log(`Nada em Assets/_incoming/. Coloque os arquivos brutos lá e rode de novo.`);
  process.exit(0);
}

let converted = 0;
let flagged = 0;
let enhancedUsed = 0;
for (const file of files) {
  const kind = classify(file);
  // Prefere a versão aprimorada (rembg/upscale) de Assets/_enhanced/, se existir.
  const enhancedCandidate = path.join(enhancedDir, `${path.parse(file).name}.png`);
  const useEnhanced = (await stat(enhancedCandidate).then(() => true).catch(() => false));
  const source = useEnhanced ? enhancedCandidate : path.join(incomingDir, file);
  if (useEnhanced) enhancedUsed += 1;
  const meta = await sharp(source).metadata();
  const hasAlpha = meta.hasAlpha === true;
  const ext = (meta.format ?? path.extname(file).slice(1)).toLowerCase();
  const base = path.basename(file, path.extname(file)).toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/pok%3fmon/g, 'pokemon').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

  if ((kind === 'logo' || kind === 'mascot' || kind === 'trainer') && !hasAlpha && ['jpg', 'jpeg'].includes(ext)) {
    await copyFile(source, path.join(attentionDir, file));
    console.log(`! ${file} → Assets/_needs-attention/ (JPG sem transparência; recorte o fundo e exporte PNG)`);
    flagged += 1;
    continue;
  }

  if (kind === 'logo') {
    const small = (meta.width ?? 0) < 1000;
    const out = path.join(standardDir, KIND_DIRS.logo, `${base || 'logo'}-logo.png`);
    await sharp(source).resize({ width: 1000, fit: 'inside', withoutEnlargement: true }).png().toFile(out);
    console.log(`${small ? '~' : '+'} ${file} → ${path.basename(out)} (logo 1000px)${small ? ' [fonte pequena — sem upscale]' : ''}`);
  } else if (kind === 'mascot') {
    const small = (meta.height ?? 0) < 800;
    const out = path.join(standardDir, KIND_DIRS.mascot, `${base || 'mascot'}.png`);
    await sharp(source).resize({ height: 800, fit: 'inside', withoutEnlargement: true }).png().toFile(out);
    console.log(`${small ? '~' : '+'} ${file} → ${path.basename(out)} (mascote 800px altura)${small ? ' [fonte pequena — sem upscale]' : ''}`);
  } else if (kind === 'trainer') {
    const small = (meta.height ?? 0) < 700;
    const out = path.join(standardDir, KIND_DIRS.trainer, `${base || 'trainer'}-trainer.png`);
    await sharp(source).resize({ height: 700, fit: 'inside', withoutEnlargement: true }).png().toFile(out);
    console.log(`${small ? '~' : '+'} ${file} → ${path.basename(out)} (treinador 700px altura)${small ? ' [fonte pequena — sem upscale]' : ''}`);
  } else {
    const out = path.join(standardDir, KIND_DIRS.background, `${base || 'bg'}.jpg`);
    await sharp(source).resize({ width: 1920, height: 1080, fit: 'cover', position: 'centre' }).jpeg({ quality: 82 }).toFile(out);
    console.log(`+ ${file} → ${path.basename(out)} (fundo 1920×1080 cover)`);
  }
  converted += 1;
}
console.log(`\nPadronizados: ${converted} em Assets/_standard/ (${enhancedUsed} vieram do enhance) | para tratar: ${flagged} em Assets/_needs-attention/.`);

