// Jogos de Switch recompilados para PC. O programa monta o jogo uma única vez a partir da cópia da pessoa, em .nup ou na
// pasta extraída (exefs + romfs); os dois são abertos, então não há chaves envolvidas.
// Cada jogo tem uma pasta própria em engines/recomp-data/<jogo>; o save fica em saves/<jogo>.sav, como nos demais.
const path = require('node:path');
const fs = require('node:fs');
const { execFile, spawn } = require('node:child_process');
const { ENGINES } = require('./engines.cjs');
const { prepareGame } = require('./prepare.cjs');
const nup = require('./nup.cjs');
const { NUP_EXTENSION, SAME_ADDRESSES, switchGamesIn, titleOf } = require('./roms.cjs');
const { moveCache, repairCache } = require('./fast-cache.cjs');
const { syncSave } = require('./saves.cjs');
const { setOptions, ownFile } = require('./recomp-options.cjs');
const { applyPadLayout } = require('./engine-controls.cjs');

// Para acrescentar um jogo: o motor em engines.cjs, os IDs em roms.cjs e uma linha aqui. version: as que o motor aceita.
// files: onde o programa guarda o jogo montado; save: onde ele grava (os dois dentro da pasta do jogo).
// folder: o programa só lê a pasta extraída; o launcher abre o .nup para ele.
// importer: o programa que lê o .nup para o motor (ele também monta a DLC).
// windowed: o programa só prepara pela janela dele, que fica oculta; o andamento vem dos arquivos que ele gera.
// restarts: "Tela de título", no menu do jogo, abre o programa de novo e fecha o primeiro.
const GAMES = {
  scarlet: { engine: 'pokev', version: '4.0.0', args: ['--game-slot=scarlet'], files: 'games/scarlet', save: 'save/scarlet/save_0/main' },
  violet: { engine: 'pokev', version: '4.0.0', args: ['--game-slot=violet'], files: 'extracted', save: 'save/save_0/main' },
  'legends-za': { engine: 'zarecomp', version: '1.0.0, 2.0.0, 2.0.1, 2.0.2', importer: 'zaimport/zaimport.exe', args: [], files: 'extracted', save: 'save/save_0/main' },
  'lets-go-pikachu': { engine: 'letsgo', version: '1.0.0, 1.0.2', folder: true, args: [], files: 'extracted', save: 'save-pikachu/save_0/savedata.bin' },
  'lets-go-eevee': { engine: 'letsgo', version: '1.0.0, 1.0.2', folder: true, args: [], files: 'extracted', save: 'save/save_0/savedata.bin' },
  'legends-arceus': { engine: 'plarecomp', version: '1.1.1', folder: true, args: [], files: 'extracted', save: 'save/save_0/main', restarts: true },
  sword: { engine: 'swsh', version: '1.3.2', folder: true, args: [], files: 'extracted', save: 'save-sword/save_0/main', windowed: true },
  shield: { engine: 'swsh', version: '1.3.2', folder: true, args: [], files: 'extracted', save: 'save-shield/save_0/main', windowed: true },
};
const MIN_SAVE_BYTES = 64 * 1024; // os saves desses jogos têm alguns MB: menos que isso é um arquivo pela metade

// Registro do programa com janela: o fim do preparo e a pasta em que faltam exefs ou romfs.
const WINDOWED_ENDED = /\[setup\] ready/;
const WINDOWED_FAILED = /\[setup\] (failed|.*: exefs -,|.*romfs -, romfs\.bin -)/;

const dataFolder = (root, gameId) => path.join(root, 'engines', 'recomp-data', gameId);
const settingsFile = (root, gameId) => path.join(dataFolder(root, gameId), 'larecomp.ini');
/** O save que o jogo aberto está usando. */
const liveSave = (root, gameId) => path.join(dataFolder(root, gameId), GAMES[gameId].save);
const cacheFolder = (root, gameId) => path.join(dataFolder(root, gameId), 'cache');
const markerFile = (root, gameId) => path.join(dataFolder(root, gameId), '.launcher-ready');
const engineEnv = (root, gameId) => ({ LARECOMP_DATA_ROOT: dataFolder(root, gameId), LARECOMP_NO_UPDATE_CHECK: '1', ...(GAMES[gameId].engine === 'letsgo' ? {} : { LAUNCHER_FRAMES: ownFile(settingsFile(root, gameId)) }) });
// Às vezes o endereço de memória que o jogo pede está ocupado. Estes programas se reabririam num processo solto, fora do
// alcance do launcher; com as tentativas esgotadas eles só avisam e saem, e quem abre de novo é o launcher.
const OWN_RETRY = new Set(['letsgo', 'plarecomp', 'swsh']);
const MAX_ATTEMPTS = 20;
const retryEnv = gameId => (OWN_RETRY.has(GAMES[gameId].engine) ? { LARECOMP_REEXEC: '20' } : {});
const addressTaken = text => /FATAL: guest address range .* is not free/.test(text);

/** O que identifica a cópia: trocar de arquivo (por exemplo, por um com a DLC) monta o jogo de novo. */
function sourceOf(rom) {
  const stat = fs.statSync(rom);
  return stat.isDirectory() ? `pasta ${fs.statSync(path.join(rom, 'exefs', 'main')).size}` : `arquivo ${stat.size}`;
}
const readMarker = (root, gameId) => {
  try { return JSON.parse(fs.readFileSync(markerFile(root, gameId), 'utf8')); } catch { return null; }
};

/** Montado por esta versão do motor e a partir desta cópia. */
function isPrepared(root, gameId, rom) {
  const marker = readMarker(root, gameId);
  return marker?.engine === ENGINES[GAMES[gameId].engine].tag && marker.source === sourceOf(rom);
}

/** Andamento da montagem pelos arquivos de trabalho: funções traduzidas e partes já compiladas. null antes de começar. */
function buildPercent(folder) {
  let names;
  try { names = fs.readdirSync(folder); } catch { return null; }
  let translated = 0;
  let written = 0;
  for (const module of ['main', 'sdk', 'subsdk0', 'subsdk1']) {
    let log = '';
    try { log = fs.readFileSync(path.join(folder, `gen_${module}.log`), 'utf8'); } catch { /* ainda não começou */ }
    const last = [...log.matchAll(/progress (\d+)\/(\d+) files (\d+)/g)].at(-1);
    const total = /wrote (\d+) chunks/.exec(log);
    if (total) { translated += 1 / 4; written += Number(total[1]); }
    else if (last) { translated += Number(last[1]) / Number(last[2]) / 4; written += Number(last[3]); }
  }
  const compiled = written ? Math.min(1, names.filter(name => name.endsWith('.o')).length * translated / written) : 0;
  return 15 + 85 * (0.2 * translated + 0.75 * compiled);
}

const isNup = rom => path.extname(rom).toLowerCase() === NUP_EXTENSION;

function prepare(root, executable, gameId, rom, onProgress) {
  const game = GAMES[gameId];
  const data = dataFolder(root, gameId);
  const files = path.join(data, game.files);
  const opened = path.join(data, 'origem'); // o .nup aberto, para quem só lê a pasta; some no fim
  return prepareGame(gameId, () => {
    const source = sourceOf(rom);
    fs.mkdirSync(data, { recursive: true });
    // Mesma cópia com motor novo: aproveita os arquivos já lidos. Outra cópia: começa do zero (o save fica fora daqui).
    if ((readMarker(root, gameId)?.source ?? source) !== source) fs.rmSync(files, { recursive: true, force: true });
    fs.rmSync(markerFile(root, gameId), { force: true });

    const opening = opensNup(executable, gameId, rom, files, opened);
    const input = opening?.input ?? rom;
    const from = opening ? OPENING_PERCENT : 0;
    const overall = value => from + (100 - from) * value / 100;
    return [...(opening ? [opening.step] : []), {
      program: executable,
      args: game.windowed ? [] : ['--prepare', ...game.args, ...(opening?.imported ? [] : [`--game=${input}`])],
      cwd: path.dirname(executable),
      env: { ...engineEnv(root, gameId), ...retryEnv(gameId), ...(game.windowed && { LARECOMP_SETUP_DIR: input, LARECOMP_HIDDEN: '1' }) },
      ...(game.windowed && {
        failed: line => WINDOWED_FAILED.test(line),
        ended: line => WINDOWED_ENDED.test(line) || WINDOWED_FAILED.test(line),
        poll: () => { const value = buildPercent(path.join(files, '.gamebuild')); return value === null ? null : overall(value); },
      }),
      again: addressTaken,
      percent: line => { const progress = /^progress (\d+(?:\.\d+)?)/.exec(line); return progress ? overall(100 * Number(progress[1])) : null; },
      ready: () => {
        if (!switchGamesIn(files).includes(gameId)) return false;
        // Sword e Shield leem a DLC de extracted/aoc/<ID>, que o preparo deles não preenche.
        const addons = path.join(opened, 'aoc');
        if (game.windowed && fs.existsSync(addons)) fs.cpSync(addons, path.join(files, 'aoc'), { recursive: true });
        fs.writeFileSync(markerFile(root, gameId), JSON.stringify({ engine: ENGINES[game.engine].tag, source }));
        return true;
      },
    }];
  }, progress => {
    if (progress.done) try { fs.rmSync(opened, { recursive: true, force: true }); } catch (error) { console.error('[switch]', error); }
    onProgress(progress.error ? { ...progress, version: game.version } : progress);
  });
}

const OPENING_PERCENT = 15;

/** Etapa que abre o .nup antes do motor. null quando ele mesmo dá conta. imported: os arquivos já ficam onde o motor os procura. */
function opensNup(executable, gameId, rom, files, opened) {
  const game = GAMES[gameId];
  if (!isNup(rom)) return null;
  if (game.folder) {
    return { input: opened, step: {
      program: process.execPath, args: [path.join(__dirname, 'nup.cjs'), rom, titleOf(gameId), opened], env: { ELECTRON_RUN_AS_NODE: '1' },
      percent: line => { const progress = /^progress (\d+)$/.exec(line); return progress ? OPENING_PERCENT * Number(progress[1]) / 100 : null; },
      ready: () => true,
    } };
  }
  // Versão que o motor não conhece mas consegue abrir: importa como ele faria e põe na cópia de trabalho o ID da versão equivalente.
  const build = nup.buildOf(rom, BigInt(`0x${titleOf(gameId)}`));
  const known = SAME_ADDRESSES[build];
  if (!known) return null;
  const importer = path.join(path.dirname(executable), game.importer);
  return { imported: true, step: {
    program: importer, args: ['--no-keys', files, rom], cwd: path.dirname(importer),
    percent: line => { const progress = /^progress (\d+) (\d+)$/.exec(line); return progress ? OPENING_PERCENT * Number(progress[1]) / Number(progress[2]) : null; },
    ready: () => changeBuild(path.join(files, 'exefs', 'main'), build, known),
  } };
}

/** Troca o começo do ID de compilação, só se for o esperado. O código do jogo não muda. */
function changeBuild(file, from, to) {
  const handle = fs.openSync(file, 'r+');
  try {
    const current = Buffer.alloc(8);
    fs.readSync(handle, current, 0, 8, 0x40);
    if (current.toString('hex') !== from) return false;
    fs.writeSync(handle, Buffer.from(to, 'hex'), 0, 8, 0x40);
    return true;
  } finally { fs.closeSync(handle); }
}

function applySettings(root, executable, gameId, { fullscreen, padLayout }) {
  const file = settingsFile(root, gameId);
  // Sem configuração ainda: parte da que vem com o programa, como ele mesmo faria.
  const base = [file, path.join(path.dirname(executable), 'za-default.ini')].find(name => fs.existsSync(name));
  const text = base ? fs.readFileSync(base, 'utf8') : '';
  // pad_layout: a base dos controles de Let's Go, Sword e Shield; quem escolhe os botões são as linhas bind_pad.
  const layout = GAMES[gameId].engine === 'letsgo' || GAMES[gameId].engine === 'swsh' ? { pad_layout: 'nintendo' } : {};
  fs.writeFileSync(file, setOptions(text, { fullscreen: fullscreen ? 1 : 0, check_updates: 0, ...layout, ...applyPadLayout(text, padLayout) }));
}

let playing = 0; // conta as aberturas: uma mudança de disco em andamento desiste se um jogo abrir

/** Com o jogo fechado, passa o cache dele para o SSD, se houver um. fastFolder: a pasta do launcher no disco do Windows. */
async function speedUp(root, gameId, fastFolder) {
  const before = playing;
  try { return await moveCache(cacheFolder(root, gameId), path.join(fastFolder, gameId), () => playing === before); }
  catch (error) { console.error('[switch]', error); return false; }
}

/** Abre o jogo já montado. onStart recebe o programa; onExit, o código de saída, com o save já de volta em saves/. */
async function play(root, executable, { gameId, save, fullscreen, padLayout, env }, onStart, onExit) {
  const game = GAMES[gameId];
  const data = dataFolder(root, gameId);
  const sync = () => syncSave(save, path.join(data, game.save), content => content.length >= MIN_SAVE_BYTES);
  playing += 1;
  sync();
  repairCache(cacheFolder(root, gameId));
  applySettings(root, executable, gameId, { fullscreen, padLayout });
  fs.mkdirSync(path.join(data, 'logs'), { recursive: true });
  const logFile = path.join(data, 'logs', 'launcher.log');
  const open = async () => {
    const log = fs.openSync(logFile, 'w');
    let child;
    try {
      child = spawn(executable, ['--play', ...game.args], {
        cwd: path.dirname(executable), stdio: ['ignore', log, log],
        env: { ...process.env, ...env, ...engineEnv(root, gameId), ...(game.restarts ? {} : retryEnv(gameId)) },
      });
    } finally { fs.closeSync(log); }
    await new Promise((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject); });
    onStart(child);
    child.once('exit', closed);
  };
  let attempts = 0;
  const closed = async code => {
    if (code === 1 && attempts++ < MAX_ATTEMPTS && addressTaken(fs.readFileSync(logFile, 'utf8'))) {
      try { await open(); return; } catch (error) { console.error('[switch]', error); }
    }
    const restarted = game.restarts && await waitProgram(path.basename(executable));
    try { sync(); } catch (error) { console.error('[switch]', error); }
    onExit(restarted ? 0 : code);
  };
  await open();
}

/** Espera fechar o programa que se reabriu sozinho. Devolve false se não havia nenhum. */
async function waitProgram(name) {
  const isOpen = () => new Promise(resolve => execFile('tasklist', ['/FI', `IMAGENAME eq ${name}`, '/NH', '/FO', 'CSV'], { windowsHide: true },
    (error, output) => resolve(!error && output.toLowerCase().includes(name.toLowerCase()))));
  let found = false;
  while (await isOpen()) {
    found = true;
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
  return found;
}

module.exports = { GAMES, dataFolder, settingsFile, liveSave, buildPercent, isPrepared, prepare, play, speedUp };
