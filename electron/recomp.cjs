// Jogos de Switch recompilados para PC. O programa monta o jogo uma única vez a partir da cópia da pessoa, em .nup ou na
// pasta extraída (exefs + romfs); os dois são abertos, então não há chaves envolvidas.
// Cada jogo tem uma pasta própria em engines/recomp-data/<jogo>; o save fica em saves/<jogo>.sav, como nos demais.
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { execFile, spawn } = require('node:child_process');
const { ENGINES } = require('./engines.cjs');
const { prepareGame } = require('./prepare.cjs');
const nup = require('./nup.cjs');
const { NUP_EXTENSION, SAME_ADDRESSES, switchGamesIn, titleOf } = require('./roms.cjs');
const { moveCache, repairCache } = require('./fast-cache.cjs');
const { syncSave } = require('./saves.cjs');
const { setOptions, ownFile } = require('./recomp-options.cjs');
const { applyPadLayout } = require('./engine-controls.cjs');
const { generatorEnv } = require('./generator.cjs');
const { installShim } = require('./shim.cjs');
const converted = require('./converted.cjs');

// Para acrescentar um jogo: o motor em engines.cjs, os IDs em roms.cjs e uma linha aqui. version: as que o motor aceita.
// files: onde o programa guarda o jogo montado; save: onde ele grava (os dois dentro da pasta do jogo).
// folder: o programa só lê a pasta extraída; o launcher abre o .nup para ele.
// importer: o programa que lê o .nup para o motor (ele também monta a DLC).
// windowed: o programa só prepara pela janela dele, que fica oculta; o andamento vem dos arquivos que ele gera.
// converted: não é recompilado; quem prepara e abre é converted.cjs.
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
  'brilliant-diamond': { engine: 'udpre', version: '1.3.0', folder: true, converted: true },
  // Tudo o mais já conhece o Shining Pearl; o uDPRE 0.5.15 é que recusa a cópia dele. Quando aceitar, basta esta linha
  // (e uma pasta de motor para cada um, porque o jogo convertido mora nela):
  // 'shining-pearl': { engine: 'udpre', version: '1.3.0', folder: true, converted: true },
};
const MIN_SAVE_BYTES = 64 * 1024; // os saves desses jogos têm alguns MB: menos que isso é um arquivo pela metade

// Registro do programa com janela: o fim do preparo e a pasta em que faltam exefs ou romfs.
const WINDOWED_ENDED = /\[setup\] ready/;
const WINDOWED_FAILED = /\[setup\] (failed|.*: exefs -,|.*romfs -, romfs\.bin -)/;

const dataFolder = (root, gameId) => path.join(root, 'engines', 'recomp-data', gameId);
const settingsFile = (root, gameId) => (GAMES[gameId].converted ? path.join(converted.profileFolder(), 'pc_settings.ini') : path.join(dataFolder(root, gameId), 'larecomp.ini'));
/** O save que o jogo aberto está usando. */
const liveSave = (root, gameId) => (GAMES[gameId].converted ? converted.innerSave(gameId) : path.join(dataFolder(root, gameId), GAMES[gameId].save));
const cacheFolder = (root, gameId) => path.join(dataFolder(root, gameId), 'cache');
/** O convertido mora na pasta do motor, e a marca também: sem a pasta, não há jogo pronto. */
const markerFile = (root, gameId) => path.join(GAMES[gameId].converted ? path.join(root, 'engines', GAMES[gameId].engine) : dataFolder(root, gameId), '.launcher-ready');
/** O Let's Go tem gerador de quadros próprio, e só ele precisa da borda do direcional alargada pela ponte. */
const engineEnv = (root, gameId) => ({ LARECOMP_DATA_ROOT: dataFolder(root, gameId), LARECOMP_NO_UPDATE_CHECK: '1', ...(GAMES[gameId].engine === 'letsgo' ? { LAUNCHER_RUN_EDGE: '1' } : { LAUNCHER_FRAMES: ownFile(settingsFile(root, gameId)) }) });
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

/**
 * Os ícones dos botões do controle, que o motor de Scarlet e Violet procura por último nos 10 GB do jogo, com o processador
 * parado: num HD são 3 minutos. O launcher os desenha enquanto o código compila, na pasta que o motor usa.
 */
function drawIcons(executable, data, files) {
  const tool = path.join(path.dirname(executable), 'zaprompts', 'zaprompts.exe');
  const game = path.join(files, 'romfs.bin');
  const made = path.join(data, 'textures', 'prompts', '.made');
  if (!fs.existsSync(tool) || !fs.existsSync(game) || fs.existsSync(made)) return null;
  fs.mkdirSync(path.join(data, 'textures'), { recursive: true });
  const child = spawn(tool, ['--romfs', game, '--settings', 'larecomp.ini', '--mods', 'mods', '--out', 'textures/prompts', '--install', 'launcher'], { cwd: data, windowsHide: true, stdio: 'ignore' });
  const stop = () => child.kill();
  process.once('exit', stop);
  const drawn = new Promise(resolve => { child.once('error', () => resolve(false)); child.once('exit', code => resolve(code === 0)); }).finally(() => process.off('exit', stop));
  const tried = path.join(data, 'textures', 'prompts.tried');
  const mark = () => { try { return /^(\S+) \d/.exec(fs.readFileSync(tried, 'utf8'))?.[1]; } catch { return undefined; } };
  return {
    stop,
    /** O motor avisa que vai desenhá-los um instante antes de escrever a marca: espera por ela, no máximo 5 segundos. */
    marked: async () => { for (let left = 50; left > 0 && !mark(); left -= 1) await new Promise(resolve => setTimeout(resolve, 100)); },
    /** Espera terminar e põe a marca do motor, que ele escreve quando vai desenhá-los. Sem ela, ele os refaz ao abrir o jogo. */
    finish: async () => {
      if (await drawn && mark()) fs.writeFileSync(made, mark());
    },
  };
}

const isNup = rom => path.extname(rom).toLowerCase() === NUP_EXTENSION;

function prepare(root, executable, gameId, rom, padLayout, onProgress) {
  const game = GAMES[gameId];
  const data = dataFolder(root, gameId);
  const files = path.join(data, game.files);
  const opened = path.join(data, 'origem'); // o .nup aberto, para quem só lê a pasta; some no fim
  if (game.converted) return convert(root, executable, gameId, rom, opened, onProgress);
  let icons = null; // os desenhos dos botões, feitos ao mesmo tempo
  return prepareGame(gameId, () => {
    const source = sourceOf(rom);
    fs.mkdirSync(data, { recursive: true });
    // Mesma cópia com motor novo: aproveita os arquivos já lidos. Outra cópia: começa do zero (o save fica fora daqui).
    if ((readMarker(root, gameId)?.source ?? source) !== source) fs.rmSync(files, { recursive: true, force: true });
    fs.rmSync(markerFile(root, gameId), { force: true });
    // Os ícones são desenhados para estes botões: se a escolha mudasse só ao abrir, seriam feitos de novo.
    applySettings(root, executable, gameId, { fullscreen: true, padLayout });
    installShim('sdl3', path.dirname(executable)); // é ela que deixa o programa abrir mais compiladores (LAUNCHER_RAM_MB)

    const opening = opensNup(executable, gameId, rom, files, opened);
    const input = opening?.input ?? rom;
    const from = opening ? OPENING_PERCENT : 0;
    const overall = value => from + (100 - from) * value / 100;
    return [...(opening ? [opening.step] : []), {
      program: executable,
      args: game.windowed ? [] : ['--prepare', ...game.args, ...(opening?.imported ? [] : [`--game=${input}`])],
      cwd: path.dirname(executable),
      env: { ...engineEnv(root, gameId), ...retryEnv(gameId), ...generatorEnv(path.dirname(executable)), ...(game.windowed && { LARECOMP_SETUP_DIR: input, LARECOMP_HIDDEN: '1' }) },
      ...(game.windowed && {
        failed: line => WINDOWED_FAILED.test(line),
        ended: line => WINDOWED_ENDED.test(line) || WINDOWED_FAILED.test(line),
        poll: () => { const value = buildPercent(path.join(files, '.gamebuild')); return value === null ? null : overall(value); },
      }),
      again: addressTaken,
      started: line => { if (game.engine === 'pokev' && !icons && /(Recompiling|Resuming compilation|Finishing)\.\.\./.test(line)) icons = drawIcons(executable, data, files); },
      ...(game.engine === 'pokev' && { ended: line => icons && /Drawing controller button icons/.test(line), settled: () => icons.marked() }),
      percent: line => { const progress = /^progress (\d+(?:\.\d+)?)/.exec(line); return progress ? overall(100 * Number(progress[1])) : null; },
      ready: async () => {
        await icons?.finish().catch(error => console.error('[switch]', error));
        if (!switchGamesIn(files).includes(gameId)) return false;
        // Sword e Shield leem a DLC de extracted/aoc/<ID>, que o preparo deles não preenche.
        const addons = path.join(opened, 'aoc');
        if (game.windowed && fs.existsSync(addons)) fs.cpSync(addons, path.join(files, 'aoc'), { recursive: true });
        fs.writeFileSync(markerFile(root, gameId), JSON.stringify({ engine: ENGINES[game.engine].tag, source }));
        return true;
      },
    }];
  }, progress => {
    if (progress.done) icons?.stop();
    if (progress.done) try { fs.rmSync(opened, { recursive: true, force: true }); } catch (error) { console.error('[switch]', error); }
    onProgress(progress.error ? { ...progress, version: game.version } : progress);
  });
}

const OPENING_PERCENT = 15;

function convert(root, executable, gameId, rom, opened, onProgress) {
  const { engine, version } = GAMES[gameId];
  return prepareGame(gameId, () => {
    const source = sourceOf(rom);
    fs.mkdirSync(path.dirname(opened), { recursive: true });
    fs.rmSync(markerFile(root, gameId), { force: true });
    const opening = opensNup(executable, gameId, rom, null, opened);
    const from = opening ? OPENING_PERCENT : 0;
    const step = converted.convertStep(executable, opening?.input ?? rom, value => from + (100 - from) * value / 100);
    return [...(opening ? [opening.step] : []), { ...step, ready: () => {
      if (!step.ready()) return false;
      fs.writeFileSync(markerFile(root, gameId), JSON.stringify({ engine: ENGINES[engine].tag, source }));
      return true;
    } }];
  }, progress => {
    if (progress.done) try { fs.rmSync(opened, { recursive: true, force: true }); } catch (error) { console.error('[switch]', error); }
    onProgress(progress.error ? { ...progress, version } : progress);
  });
}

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

const FAST_THREADS = 8; // a partir daqui o processador passa de 50 quadros por segundo em Legends: Z-A
/**
 * Num PC intermediário o motor de Legends: Z-A escolhe 30 fps, porque antes o jogo ficava lento abaixo de 60. Hoje a velocidade não
 * depende mais dos quadros: num Ryzen 7 5700G com RTX 2060 são 56 em média, na cidade. Troca a escolha dele por 60 uma única vez;
 * depois vale o que a pessoa puser nas opções. Num PC fraco, que ele deixa em 75% de resolução, nada muda.
 */
function smoother(root, gameId, threads = os.cpus().length) {
  const file = settingsFile(root, gameId);
  const done = path.join(dataFolder(root, gameId), '.launcher-60fps');
  if (GAMES[gameId].engine !== 'zarecomp' || fs.existsSync(done) || !fs.existsSync(file)) return;
  const text = fs.readFileSync(file, 'utf8');
  if (!/^video_recommended *= *done/m.test(text)) return; // ele só escolhe ao abrir o jogo pela primeira vez
  if (threads >= FAST_THREADS && /^resolution *= *1x/m.test(text) && /^fps60 *= *0/m.test(text)) fs.writeFileSync(file, setOptions(text, { fps60: 1, fps60_lock: 1 }));
  fs.writeFileSync(done, '');
}

const KEEPS_SHADERS_BYTES = 23.5 * 1024 ** 3; // com 24 GB o motor de Legends: Z-A guarda na memória o que preparou
/**
 * Legends: Z-A prepara 4 mil efeitos de vídeo a cada abertura e, com menos de 24 GB de memória, joga tudo fora em seguida:
 * o que serve é só o cache em disco. Com ele já feito por este motor e nesta placa, essa etapa é pulada.
 */
const shaders = {
  stamp: (root, gameId) => path.join(cacheFolder(root, gameId), 'launcher-shaders.txt'),
  /** O motor e a placa (com o driver) do cache que está no disco. */
  current(root, gameId) {
    try { return `${ENGINES[GAMES[gameId].engine].tag} ${fs.readFileSync(path.join(cacheFolder(root, gameId), 'vk_pipelines.bin.tag'), 'utf8')}`; } catch { return null; }
  },
  env(root, gameId) {
    if (GAMES[gameId].engine !== 'zarecomp' || os.totalmem() >= KEEPS_SHADERS_BYTES) return {};
    if (/^gpu_prepare_shaders\s*=\s*on\s*$/m.test(fs.readFileSync(settingsFile(root, gameId), 'utf8'))) return {};
    try { return fs.readFileSync(this.stamp(root, gameId), 'utf8') === this.current(root, gameId) ? { LARECOMP_SHADER_PREP: '0' } : {}; } catch { return {}; }
  },
  /** Depois de jogar: anota se esta abertura preparou tudo. */
  note(root, gameId, log) {
    const now = this.current(root, gameId);
    if (GAMES[gameId].engine === 'zarecomp' && now && /prepared shaders let go/.test(log)) fs.writeFileSync(this.stamp(root, gameId), now);
  },
};

let playing = 0; // conta as aberturas: uma mudança de disco em andamento desiste se um jogo abrir

/** Com o jogo fechado, passa o cache dele para o SSD, se houver um. fastFolder: a pasta do launcher no disco do Windows. */
async function speedUp(root, gameId, fastFolder) {
  const before = playing;
  try { return await moveCache(cacheFolder(root, gameId), path.join(fastFolder, gameId), () => playing === before); }
  catch (error) { console.error('[switch]', error); return false; }
}

/** Antes do primeiro preparo: as milhares de peças do código já nascem no SSD. Num HD, só juntá-las no fim levava 4 minutos. */
async function startFast(root, gameId, fastFolder) {
  if (fs.existsSync(cacheFolder(root, gameId))) return;
  fs.mkdirSync(cacheFolder(root, gameId), { recursive: true });
  await speedUp(root, gameId, fastFolder);
}

/** Abre o jogo já montado. onStart recebe o programa; onExit, o código de saída, com o save já de volta em saves/. */
async function play(root, executable, { gameId, save, fullscreen, padLayout, env }, onStart, onExit) {
  const game = GAMES[gameId];
  if (game.converted) { await converted.play(executable, { gameId, save, fullscreen, padLayout, settings: settingsFile(root, gameId), env: { ...env, LAUNCHER_FRAMES: ownFile(settingsFile(root, gameId)) } }, onStart, onExit); return; }
  const data = dataFolder(root, gameId);
  const sync = () => syncSave(save, path.join(data, game.save), content => content.length >= MIN_SAVE_BYTES);
  playing += 1;
  sync();
  repairCache(cacheFolder(root, gameId));
  smoother(root, gameId);
  applySettings(root, executable, gameId, { fullscreen, padLayout });
  fs.mkdirSync(path.join(data, 'logs'), { recursive: true });
  const logFile = path.join(data, 'logs', 'launcher.log');
  const open = async () => {
    const log = fs.openSync(logFile, 'w');
    let child;
    try {
      child = spawn(executable, ['--play', ...game.args], {
        cwd: path.dirname(executable), stdio: ['ignore', log, log],
        env: { ...process.env, ...env, ...shaders.env(root, gameId), ...engineEnv(root, gameId), ...(game.restarts ? {} : retryEnv(gameId)) },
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
    try { shaders.note(root, gameId, fs.readFileSync(logFile, 'utf8')); } catch (error) { console.error('[switch]', error); }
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

module.exports = { GAMES, dataFolder, settingsFile, liveSave, buildPercent, isPrepared, prepare, startFast, play, speedUp, shaders, smoother };
