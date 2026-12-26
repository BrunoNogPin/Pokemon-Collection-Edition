// Para o iniciar.bat: sai com 1 se algo mudou desde a última montagem. Sem mudança, o launcher abre direto.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SOURCES = ['src', 'Assets', 'scripts', 'index.html', 'player.html', 'package.json', 'package-lock.json', 'vite.config.ts', 'tsconfig.json'];
const mark = path.join(root, 'dist', '.montado');

/** Nome, tamanho e data de cada arquivo: pega também o que foi apagado ou trocado por um mais antigo. */
function fingerprint() {
  const lines = [];
  for (const source of SOURCES) {
    const full = path.join(root, source);
    if (!fs.existsSync(full)) continue;
    const files = fs.statSync(full).isDirectory()
      ? fs.readdirSync(full, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile()).map(entry => path.join(entry.parentPath, entry.name))
      : [full];
    for (const file of files) { const stat = fs.statSync(file); lines.push(`${path.relative(root, file)} ${stat.size} ${Math.round(stat.mtimeMs)}`); }
  }
  return lines.sort().join('\n');
}

if (process.argv[2] === 'feito') fs.writeFileSync(mark, fingerprint());
else {
  const ready = fs.existsSync(path.join(root, 'dist', 'index.html')) && fs.existsSync(mark) && fs.readFileSync(mark, 'utf8') === fingerprint();
  process.exit(ready ? 0 : 1);
}
