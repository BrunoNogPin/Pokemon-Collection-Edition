// O nosso FullDex: o programa original mais as mudanças de forks/fulldex/*.patch. Ver forks/README.md.
//   node scripts/fork.mjs prepara     baixa o código e as peças para forks/codigo (cerca de 1,5 GB, fora do Git) e aplica as nossas mudanças
//   node scripts/fork.mjs compila     compila e põe o resultado em engines/fulldex, ao lado do original, que não muda
//   node scripts/fork.mjs telas3ds    só a peça das telas de 3DS, que compila em segundos
//   node scripts/fork.mjs guarda      grava em forks/fulldex as mudanças que estão em commit no código
//   node scripts/fork.mjs novidades   mostra se saiu versão nova do original e se as nossas mudanças ainda servem nela
// prepara usa a ROM americana de SoulSilver da pessoa (só para as tabelas de endereços) e o compilador que vem num jogo de 3DS já montado.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire(import.meta.url);
const { FULLDEX_FORK, N3DS_FORK } = require('../electron/forks.cjs');
const { engineExecutable } = require('../electron/engines.cjs');
const { readGameCode, scanRoms } = require('../electron/roms.cjs');

const BASE = 'v1.9.3';
const SOURCE = 'https://github.com/mamesj/fulldex.git';
const MGBA = { url: 'https://github.com/mgba-emu/mgba.git', commit: '649314925ab32193bbf65a52ef9fae87fbaccb47' };
const patches = path.join(root, 'forks', 'fulldex');
const code = path.join(root, 'forks', 'codigo', 'fulldex');
const parts = path.join(root, 'forks', 'codigo', 'pecas');
const compiler = path.join(parts, 'w64devkit', 'bin');
const tables = path.join(parts, 'tabelas');
const build = path.join(parts, 'build');

const fail = message => { console.error(message); process.exit(1); };
const env = { ...process.env, PATH: `${compiler};${process.env.PATH ?? ''}`, GBAW_WORK: parts };
const run = (command, args, cwd = root) => {
  const { status, error } = spawnSync(command, args, { cwd, env, stdio: 'inherit' });
  if (status !== 0) fail(`Parou em: ${path.basename(command)} ${args.slice(0, 4).join(' ')} ${error?.message ?? ''}`);
};
const git = (...args) => execFileSync('git', ['-C', code, ...args], { encoding: 'utf8' }).trim();
const slash = file => file.replaceAll('\\', '/');
const patchFiles = () => (fs.existsSync(patches) ? fs.readdirSync(patches).filter(name => name.endsWith('.patch')).sort().map(name => path.join(patches, name)) : []);

/** Baixa um commit só, com as quebras de linha do autor: os remendos não servem se o Git as trocar. */
function download(folder, url, ref) {
  if (fs.existsSync(path.join(folder, '.git'))) return false;
  fs.mkdirSync(folder, { recursive: true });
  run('git', ['init', '-q', folder]);
  for (const [key, value] of [['core.autocrlf', 'false'], ['core.eol', 'lf'], ['remote.origin.url', url]]) run('git', ['-C', folder, 'config', key, value]);
  run('git', ['-C', folder, 'fetch', '--depth', '1', 'origin', ref]);
  run('git', ['-C', folder, 'checkout', '-q', 'FETCH_HEAD']);
  return true;
}

async function prepara() {
  if (download(code, SOURCE, `+refs/tags/${BASE}:refs/tags/${BASE}`)) {
    run('git', ['-C', code, 'checkout', '-q', '-b', 'launcher', BASE]);
    if (patchFiles().length > 0) run('git', ['-C', code, '-c', 'user.name=Launcher', '-c', 'user.email=launcher@localhost', 'am', '--keep-cr', ...patchFiles()]);
  }
  if (download(path.join(parts, 'mgba'), MGBA.url, MGBA.commit)) run('git', ['-C', path.join(parts, 'mgba'), 'apply', path.join(code, 'gba', 'patches', 'mgba-wide.patch')]);

  if (!fs.existsSync(path.join(compiler, 'gcc.exe'))) {
    const engines = path.join(root, 'engines', 'fulldex');
    const [kit] = fs.globSync('**/w64devkit/bin/gcc.exe', { cwd: engines });
    if (!kit) fail('Falta o compilador: monte um jogo de 3DS pelo launcher (é o que vem com ele).');
    fs.cpSync(path.dirname(path.dirname(path.join(engines, kit))), path.dirname(compiler), { recursive: true });
  }

  const values = Object.fromEntries([...fs.readFileSync(path.join(code, 'tools', 'pc', 'build_all.sh'), 'utf8').matchAll(/^(SDL_\w+)="?([^"\r\n]*)"?/gm)].map(([, key, value]) => [key, value]));
  const sdl = path.join(parts, `SDL2-${values.SDL_VERSION}`);
  if (!fs.existsSync(sdl)) {
    const response = await fetch(values.SDL_URL.replaceAll(/\$\{?SDL_VERSION\}?/g, values.SDL_VERSION));
    if (!response.ok) fail(`SDL2: o download falhou (${response.status}).`);
    const data = Buffer.from(await response.arrayBuffer());
    if (createHash('sha256').update(data).digest('hex') !== values.SDL_SHA256) fail('SDL2: o arquivo baixado não é o esperado.');
    fs.writeFileSync(path.join(parts, 'sdl2.tar.gz'), data);
    run(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-xzf', 'sdl2.tar.gz'], parts);
  }

  if (!fs.existsSync(path.join(tables, 'sources.cmake'))) {
    const rom = scanRoms([path.join(root, 'Roms')]).soulsilver;
    if (!rom || readGameCode(rom) !== 'IPGE') fail('Falta a ROM americana de SoulSilver em Roms: as tabelas de endereços saem dela.');
    // A pasta gen recebe código do jogo: serve só para tirar as tabelas e sai em seguida.
    const python = (...args) => run('python', args, code);
    python('tools/recomp.py', '--rom', rom, '--layout', 'layouts/soulsilver-us.json', 'melonDS/src', 'gen');
    python('tools/apps.py', '--layout', 'layouts/soulsilver-us.json', 'gen');
    python('tools/soulsilver/tables_only.py', 'gen', tables);
    fs.rmSync(path.join(code, 'gen'), { recursive: true, force: true });
  }
  console.log('Código e peças prontos. Agora: node scripts/fork.mjs compila');
}

function compila() {
  if (!fs.existsSync(path.join(tables, 'sources.cmake'))) fail('Primeiro: node scripts/fork.mjs prepara');
  const [sdl] = fs.globSync('SDL2-*/x86_64-w64-mingw32', { cwd: parts });
  const options = {
    CMAKE_BUILD_TYPE: 'Release', CMAKE_C_COMPILER: path.join(compiler, 'gcc.exe'), CMAKE_CXX_COMPILER: path.join(compiler, 'g++.exe'),
    CMAKE_PROJECT_INCLUDE: path.join(root, 'forks', 'icone.cmake'),
    SSR_JIT: 'ON', SSR_PC_ALL_GAMES: 'ON', SSR_PNG: 'OFF', SSR_GPU3D: 'ON', SSR_PORTABLE_X86: 'ON', SSR_GENERATED_DIR: tables,
    SDL2_DIR: path.join(code, 'tools', 'pc', 'sdl2-mingw'), SSR_SDL2_ROOT: path.join(parts, sdl), SSR_GBA_DIR: path.join(code, 'gba'),
    GBAW_WORK: parts, GBAW_MGBA: path.join(parts, 'mgba'), GBAW_PATCHES: path.join(code, 'gba', 'wide-patches'),
  };
  run(path.join(compiler, 'cmake.exe'), ['-S', code, '-B', build, '-G', 'Ninja', ...Object.entries(options).map(([key, value]) => `-D${key}=${slash(value)}`)]);
  // Na primeira vez são cerca de 340 arquivos. frontend/main.cpp sozinho leva uns 5 minutos e 2,5 GB de memória.
  run(path.join(compiler, 'ninja.exe'), ['-C', build, 'ssrecomp']);
  const original = engineExecutable(root, 'fulldex');
  if (!original) fail('Falta instalar o FullDex pelo launcher: o nosso usa as peças dele.');
  const program = path.join(path.dirname(original), FULLDEX_FORK);
  try { run(path.join(compiler, 'strip.exe'), ['-o', `${program}.novo`, path.join(build, 'ssrecomp.exe')]); fs.renameSync(`${program}.novo`, program); }
  catch (error) { fail(`Não foi possível trocar o programa: feche o jogo aberto e tente de novo (${error.code}).`); }
  console.log(`Pronto: ${path.relative(root, program)}`);
  telas(path.dirname(program));
}

/** A peça das telas de 3DS (tools/pc/usum-addon), pelos mesmos passos do build.sh do original. Usa o que build-shim.mjs põe em tools/vulkan. */
function telas(folder) {
  const source = path.join(code, 'tools', 'pc', 'usum-addon'), work = path.join(parts, 'usum'), vulkan = path.join(root, 'tools', 'vulkan');
  const glslang = path.join(vulkan, 'glslang', 'bin', 'glslang.exe');
  if (!fs.existsSync(glslang)) fail('Falta o tools/vulkan (veja o começo de scripts/build-shim.mjs).');
  fs.mkdirSync(work, { recursive: true });
  run('python', ['-I', path.join(source, 'mkglsl.py'), path.join(source, 'usumfix.c'), '.'], work);
  for (const name of ['usumfix.vert', 'usumfix.frag']) run(glslang, ['-V', name, '-o', `${name}.spv`], work);
  fs.writeFileSync(path.join(work, 'vk_shaders.h'), execFileSync('python', ['-I', path.join(source, 'spv2h.py'), 'usumfix.vert.spv', 'usumfix.frag.spv'], { cwd: work }));
  run(path.join(compiler, 'gcc.exe'), ['-O2', '-Wall', '-Wno-unused-function', '-Wno-unused-variable', '-shared', '-s', '-I.', `-I${source}`, `-I${path.join(vulkan, 'headers', 'include')}`,
    '-o', 'SDL2.dll', path.join(source, 'usumfix.c'), path.join(source, 'usumfix.def'), '-static-libgcc'], work);
  fs.copyFileSync(path.join(work, 'SDL2.dll'), path.join(folder, N3DS_FORK));
  console.log(`Pronto: ${path.relative(root, path.join(folder, N3DS_FORK))}`);
}

function guarda() {
  // O que mudou no mGBA vai dentro do nosso código, como o original já faz.
  const mgba = execFileSync('git', ['-C', path.join(parts, 'mgba'), '-c', 'core.autocrlf=false', 'diff'], { maxBuffer: 1 << 26 });
  fs.writeFileSync(path.join(code, 'gba', 'patches', 'mgba-wide.patch'), mgba);
  if (git('status', '--porcelain', '--untracked-files=no')) fail('Há mudanças no código sem commit: faça o commit em forks/codigo/fulldex antes.');
  for (const file of patchFiles()) fs.rmSync(file);
  // Sem nome nem data de quem compila no fim do arquivo, para um commit repetido não mudar os remendos.
  git('format-patch', '--no-numbered', '--no-signature', '--zero-commit', '-o', patches, `${BASE}..launcher`);
  console.log(patchFiles().map(file => path.relative(root, file)).join('\n'));
}

function novidades() {
  const version = tag => tag.slice(1).split('.').map(Number);
  const newer = (a, b) => { for (let index = 0; index < 3; index += 1) if ((a[index] ?? 0) !== (b[index] ?? 0)) return (a[index] ?? 0) > (b[index] ?? 0); return false; };
  const tags = git('ls-remote', '--tags', '--refs', 'origin').split('\n').map(line => line.split('refs/tags/')[1]).filter(tag => /^v\d+(\.\d+)+$/.test(tag ?? ''));
  const latest = tags.reduce((best, tag) => (newer(version(tag), version(best)) ? tag : best), BASE);
  if (latest === BASE) { console.log(`Nada novo: a nossa cópia parte da ${BASE}, a mais recente.`); return; }
  git('fetch', '-q', '--depth', '1', 'origin', `+refs/tags/${latest}:refs/tags/${latest}`);
  const { status, stdout } = spawnSync('git', ['-C', code, 'merge-tree', '--write-tree', '--name-only', '--merge-base', BASE, latest, 'launcher'], { encoding: 'utf8' });
  console.log(`Saiu a ${latest} (a nossa parte da ${BASE}).`);
  console.log(status === 0 ? 'As nossas mudanças encaixam nela sem conflito.' : `As nossas mudanças precisam de ajuste:\n${stdout.split('\n\n')[0].split('\n').slice(1).join('\n')}`);
}

const telas3ds = () => telas(path.dirname(engineExecutable(root, 'fulldex') ?? fail('Falta instalar o FullDex pelo launcher.')));
const command = { prepara, compila, telas3ds, guarda, novidades }[process.argv[2]];
if (!command) fail('Uso: node scripts/fork.mjs prepara | compila | telas3ds | guarda | novidades');
await command();
