// Smoke test do aplicativo Electron: inicia em modo headless e valida que o renderer carrega.
// Uso: npm run test:desktop (requer npm run build antes, ou rode npm start para uso manual).
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire(import.meta.url);

if (!existsSync(path.join(root, 'dist', 'index.html'))) {
  console.error('dist/index.html ausente. Execute "npm run build" antes do smoke test.');
  process.exit(1);
}

const electronBin = require('electron');
const child = spawn(electronBin, ['.'], {
  cwd: root,
  env: { ...process.env, ELECTRON_SMOKE: '1' },
  stdio: ['ignore', 'inherit', 'inherit'],
});

child.on('error', error => {
  console.error('Falha ao iniciar o Electron:', error.message);
  process.exit(1);
});
child.on('exit', code => {
  if (code === 0) console.log('Smoke do desktop OK: janela Electron abriu e renderizou o aplicativo.');
  else if (code === null) console.error('Smoke do desktop interrompido (sinal).');
  else console.error(`Smoke do desktop falhou com código ${code}.`);
  process.exit(code ?? 1);
});