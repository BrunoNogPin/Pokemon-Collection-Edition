// Monta o executável do launcher: "release/Pokemon Collection Launcher/" (com o .exe) e o .zip dela.
// Uso: npm run package. Só entram arquivos do launcher: nunca saves, ROMs, motores, músicas nem chaves.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager';
import { buildGuide } from './build-guide.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const release = path.join(root, 'release');
const NAME = 'Pokemon Collection Launcher';
const { name, version, description } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const CONTENT = ['dist', 'electron', 'src/data', 'tools/savetool/savetool.exe', 'node_modules/@thenick775/mgba-wasm'];
/** O que só serve para compilar as pontes. */
const LEFT_OUT = /electron[\\/](shim|gerador)[\\/].+\.(c|h|comp|def|txt)$|\.map$|[\\/]\.montado$/;
/** Nada disso pode sair daqui, mesmo que alguém deixe uma cópia numa das pastas acima. */
const PERSONAL = /\.(sav|dsv|gba?|gbc|nds|3ds|cci|cxi|cia|nsp|xci|nup|keys|ss\d|mp3|flac|ogg|wav)$|(^|[\\/])(Roms|saves|engines|music)([\\/]|$)/i;
/** As músicas do próprio launcher (scripts/compose-music.py). */
const OWN_MUSIC = /^dist[\\/]assets[\\/]musica-\w+\.ogg$/;

const run = script => { if (spawnSync(process.execPath, [path.join(root, 'scripts', script)], { cwd: root, stdio: 'inherit' }).status !== 0) process.exit(1); };
run('build-savetool.mjs');
/** O Windows não deixa escrever num programa aberto. */
function inUse(exe) {
  if (!fs.existsSync(exe)) return false;
  try { fs.closeSync(fs.openSync(exe, 'r+')); return false; } catch { return true; }
}

if (spawnSync('npm run build', { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], shell: true }).status !== 0) process.exit(1);

const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher-'));
try {
  const stage = path.join(temporary, 'app');
  for (const item of CONTENT) fs.cpSync(path.join(root, item), path.join(stage, item), { recursive: true, filter: file => !LEFT_OUT.test(file) });
  // O mesmo "name" do projeto: o executável usa as configurações que a pessoa já tem.
  fs.writeFileSync(path.join(stage, 'package.json'), JSON.stringify({ name, version, description, main: 'electron/main.cjs' }, null, 2));
  const personal = fs.readdirSync(stage, { recursive: true }).filter(file => PERSONAL.test(file) && !OWN_MUSIC.test(file));
  if (personal.length > 0) throw new Error(`Arquivos pessoais no pacote:\n${personal.join('\n')}`);

  const { version: electronVersion } = JSON.parse(fs.readFileSync(path.join(root, 'node_modules/electron/package.json'), 'utf8'));
  // Sem .asar: as pontes são copiadas para as pastas dos motores, e o leitor de saves é um programa.
  const [built] = await packager({
    dir: stage, out: temporary, name: NAME, executableName: NAME, platform: 'win32', arch: 'x64', electronVersion, asar: false, prune: false, quiet: true,
    icon: path.join(root, 'electron', 'icon.ico'), appVersion: version, win32metadata: { ProductName: 'Pokémon Collection Launcher', FileDescription: 'Pokémon Collection Launcher', CompanyName: 'Pokémon Collection Launcher' },
  });
  fs.copyFileSync(path.join(root, 'scripts', 'LEIA-ME.txt'), path.join(built, 'LEIA-ME.txt'));
  fs.writeFileSync(path.join(built, 'GUIA.html'), buildGuide());

  const zip = path.join(release, `Pokemon-Collection-Launcher-${version}.zip`);
  fs.rmSync(zip, { force: true });
  const folder = path.join(temporary, NAME);
  fs.renameSync(built, folder); // o .zip sai do que acabou de ser montado, nunca da pasta em uso
  execFileSync('C:/Windows/System32/tar.exe', ['-a', '-cf', zip, '-C', temporary, NAME]);
  console.log(`${zip} (${Math.round(fs.statSync(zip).size / 1024 / 1024)} MB)`);

  // Troca o programa sem tocar no que a pessoa tenha posto ao lado do .exe (Roms, saves, engines, music). Aberto, ele fica como está.
  const target = path.join(release, NAME);
  const exe = path.join(target, `${NAME}.exe`);
  if (inUse(exe)) console.log(`O launcher está aberto: ${target} continua na versão anterior. Feche-o e rode de novo, ou extraia o .zip por cima.`);
  else {
    fs.mkdirSync(target, { recursive: true });
    for (const entry of fs.readdirSync(folder)) {
      fs.rmSync(path.join(target, entry), { recursive: true, force: true });
      fs.cpSync(path.join(folder, entry), path.join(target, entry), { recursive: true });
    }
    console.log(exe);
  }
} finally { fs.rmSync(temporary, { recursive: true, force: true }); }
