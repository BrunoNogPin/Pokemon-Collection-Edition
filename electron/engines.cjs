// Motores de jogo: o launcher baixa o release oficial de cada projeto, confere o SHA-256
// e extrai em engines/<id>. Nada é redistribuído junto com o launcher.
// Versões fixadas de propósito: atualizar = trocar tag, asset e sha256 aqui.
const path = require('node:path');
const { programFolder } = require('./folders.cjs');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const run = promisify(execFile);

const ENGINES = {
  fulldex: {
    name: 'FullDex (DS widescreen)',
    repo: 'mamesj/fulldex',
    tag: 'v1.9.3',
    asset: 'pokemon-ds-wide-pc-windows-x86_64.zip',
    sha256: '099089214184429922b6e87af98133c3f2885b5374f5aed7851830efd5c5bf06',
    license: 'GPL-3.0',
    exe: 'Pokemon Fulldex.exe',
    sizeMb: 99,
  },
  mgba: {
    name: 'mGBA',
    repo: 'mgba-emu/mgba',
    tag: 'WebAssembly 2.7.1',
    license: 'MPL-2.0',
    sizeMb: 2,
    // Vem com o launcher (dependência do npm): o jogo roda na janela dele, ver player.cjs.
    builtin: 'node_modules/@thenick775/mgba-wasm/dist/mgba.wrapper.js',
  },
  melonds: {
    name: 'melonDS',
    repo: 'melonDS-emu/melonDS',
    tag: '1.1',
    asset: 'melonDS-1.1-windows-x86_64.zip',
    sha256: '9f3f8a244103be20b5b657af5b0ed1b2a66bb20a7181476a6d294c9a53d4f8c8',
    exe: 'melonDS.exe',
    license: 'GPL-3.0',
    sizeMb: 19,
  },
  azahar: {
    name: 'Azahar',
    repo: 'azahar-emu/azahar',
    tag: '2127.1.1',
    asset: 'azahar-windows-msvc-2127.1.1.zip',
    sha256: '8112649fa70d582d3df3659991b369b50278c37782cd2881d52cc462fbad22d1',
    exe: 'azahar.exe',
    license: 'GPL-3.0',
    sizeMb: 51,
    marker: 'user/',
  },
  pokev: {
    name: 'PokeV-Recomp (Scarlet, Violet)',
    repo: 'didslima/PokeV-Recomp',
    tag: 'v0.26.0',
    asset: 'PokeV-Recomp-windows-x64.zip',
    sha256: '3cb04fd8ad965143d3cbb96765cd09229e5e338cc0af93de61246a3738bab084',
    exe: 'PokeV-Recomp.exe',
    license: 'MIT',
    sizeMb: 285,
  },
  zarecomp: {
    name: 'ZA Recomp (Legends: Z-A)',
    repo: 'Hexveil404/PokeZ-ARecomp',
    tag: 'v0.1.33',
    asset: 'ZA-Recomp-windows.zip',
    sha256: '8acf3c077ecd37e692d83a06047074ff8a8981a2d6dde5f0d58da596bebb8161',
    exe: 'lasrecomp.exe',
    license: 'MIT',
    sizeMb: 192,
  },
  letsgo: {
    name: "AnotherLetsGoRecomp (Let's Go)",
    repo: 'WeslieDE/AnotherLetsGoRecomp',
    tag: 'v0.8.0',
    asset: 'AnotherLetsGoRecomp-0.8.0-Windows-x64.zip',
    sha256: '3eaa7a5e20d1a261a3c51dfdac8d50f711b2b255e531c928f6ff754ddd517ae0',
    exe: 'AnotherLetsGoRecomp.exe',
    license: 'MIT',
    sizeMb: 94,
  },
  plarecomp: {
    name: 'PL:A Recomp (Legends: Arceus)',
    repo: 'MrWifi1143/PLA-Recomp',
    tag: 'v1.5.0',
    asset: 'LZA-Recomp-PLA-windows-x64-v1.5.0.zip',
    sha256: '9b4e46988da50afdec9ae60aaffae43400ac2b7a9e8926dd1de3c8d7d22363de',
    exe: 'PLARecomp.exe',
    license: 'MIT',
    sizeMb: 104,
  },
  swsh: {
    name: 'SwSh Recomp (Sword, Shield)',
    repo: 'raulzrrs/swsh-recomp',
    tag: 'v0.3.3',
    asset: 'SwShRecomp-0.3.3-windows.zip',
    sha256: '276b12c869d248e1b38aab1180d03d760962d1f6aa6494e0edd83f793f2b8fec',
    exe: 'SwShRecomp.exe',
    license: 'MIT',
    sizeMb: 120,
  },
};

const engineDir = (root, id) => path.join(root, 'engines', id);

function findFile(dir, predicate, depth = 3) {
  if (!fs.existsSync(dir)) return null;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const hit = entries.find(entry => entry.isFile() && predicate(entry.name));
  if (hit) return path.join(dir, hit.name);
  if (depth === 0) return null;
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const found = findFile(path.join(dir, entry.name), predicate, depth - 1);
    if (found) return found;
  }
  return null;
}

/** Caminho do executável instalado, ou null. */
function engineExecutable(root, id) {
  const engine = ENGINES[id];
  if (!engine) return null;
  if (engine.builtin) {
    const file = path.join(programFolder, engine.builtin);
    return fs.existsSync(file) ? file : null;
  }
  const dir = engineDir(root, id);
  // .installed só existe depois de baixar, conferir e extrair sem erro.
  if (!fs.existsSync(path.join(dir, '.installed'))) return null;
  return findFile(dir, name => name.toLowerCase() === engine.exe.toLowerCase());
}

function listEngines(root) {
  return Object.entries(ENGINES).map(([id, engine]) => ({
    id,
    name: engine.name,
    version: engine.tag,
    license: engine.license,
    sizeMb: engine.sizeMb,
    source: `https://github.com/${engine.repo}`,
    installed: engineExecutable(root, id) !== null,
  }));
}

const pending = new Map();

async function download(root, id) {
  const engine = ENGINES[id];
  if (engine.builtin) throw new Error('Este motor vem com o launcher: rode "npm install".');
  const url = `https://github.com/${engine.repo}/releases/download/${engine.tag}/${engine.asset}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Download falhou (HTTP ${response.status}).`);
  const data = Buffer.from(await response.arrayBuffer());
  const sha256 = createHash('sha256').update(data).digest('hex');
  if (sha256 !== engine.sha256) throw new Error('O arquivo baixado não confere com o oficial (SHA-256). Nada foi instalado.');

  const dir = engineDir(root, id);
  const archive = path.join(root, 'engines', engine.asset);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(archive, data);
  try {
    // O tar do Windows (bsdtar) abre .zip e .7z.
    const tar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
    await run(tar, ['-xf', archive, '-C', dir], { windowsHide: true });
  } finally {
    fs.rmSync(archive, { force: true });
  }
  fs.writeFileSync(path.join(dir, '.installed'), `${engine.tag}\n`);
  const exe = engineExecutable(root, id);
  if (!exe) {
    fs.rmSync(path.join(dir, '.installed'), { force: true });
    throw new Error('O pacote não contém o executável esperado.');
  }
  // Modo portátil: configurações ficam dentro de engines/, não no perfil do Windows.
  if (engine.marker) {
    const marker = path.join(path.dirname(exe), engine.marker);
    if (engine.marker.endsWith('/')) fs.mkdirSync(marker, { recursive: true });
    else if (!fs.existsSync(marker)) fs.writeFileSync(marker, '');
  }
  return exe;
}

/** Instala um motor (chamadas simultâneas reaproveitam o mesmo download). */
function installEngine(root, id) {
  if (!Object.hasOwn(ENGINES, id)) return Promise.reject(new Error('Motor desconhecido.'));
  const installed = engineExecutable(root, id);
  if (installed) return Promise.resolve(installed);
  if (!pending.has(id)) pending.set(id, download(root, id).finally(() => pending.delete(id)));
  return pending.get(id);
}

module.exports = { ENGINES, engineExecutable, listEngines, installEngine };
