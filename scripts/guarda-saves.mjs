// Guarda dos saves: registra como estão os arquivos da pessoa e, depois de um teste, mostra o que mudou. Só lê.
//   node scripts/guarda-saves.mjs foto <registro.json>
//   node scripts/guarda-saves.mjs confere <registro.json>     (sai com 1 se algo mudou ou sumiu)
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const [mode, record] = process.argv.slice(2);
if (!['foto', 'confere'].includes(mode) || !record) {
  console.error('Uso: node scripts/guarda-saves.mjs foto|confere <registro.json>');
  process.exit(2);
}

const FULLDEX = 'engines/fulldex/pokemon-ds-wide';
const files = [];
const walk = (relative, wanted = () => true) => {
  const full = path.join(root, relative);
  if (!fs.existsSync(full)) return;
  if (fs.statSync(full).isFile()) { if (wanted(relative)) files.push(relative); return; }
  for (const name of fs.readdirSync(full)) walk(`${relative}/${name}`, wanted);
};
walk('saves');
walk('Roms');
walk(`${FULLDEX}/states`);
walk(`${FULLDEX}/settings.cfg`);
walk(`${FULLDEX}/gba-settings.ini`);
walk(`${FULLDEX}/3ds`, file => /\.state$|\/data\/|\/config\//.test(file));

const now = {};
for (const file of files) {
  const full = path.join(root, file);
  const { size, mtimeMs } = fs.statSync(full);
  // ROMs são grandes: tamanho e data bastam.
  now[file] = file.startsWith('Roms/') ? `${size}@${Math.round(mtimeMs)}` : createHash('sha1').update(fs.readFileSync(full)).digest('hex');
}
if (mode === 'foto') {
  fs.writeFileSync(record, JSON.stringify(now, null, 1));
  console.log(`${files.length} arquivos registrados.`);
} else {
  const before = JSON.parse(fs.readFileSync(record, 'utf8'));
  const lines = [
    ...Object.keys(before).filter(file => !(file in now)).map(file => `SUMIU   ${file}`),
    ...Object.keys(before).filter(file => file in now && now[file] !== before[file]).map(file => `MUDOU   ${file}  (${fs.statSync(path.join(root, file)).mtime.toLocaleString('pt-BR')})`),
    ...Object.keys(now).filter(file => !(file in before)).map(file => `NOVO    ${file}`),
  ];
  console.log(lines.length ? lines.join('\n') : `Tudo igual: ${files.length} arquivos.`);
  process.exitCode = lines.some(line => !line.startsWith('NOVO')) ? 1 : 0;
}
