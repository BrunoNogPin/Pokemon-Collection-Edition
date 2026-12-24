// Jogos de 3DS pelo FullDex. Cada jogo tem uma pasta própria (3ds/<título>), com uma cópia do programa,
// onde o código é montado uma única vez a partir da ROM do usuário; depois disso abre direto.
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { archiveSave, writeSave } = require('./saves.cjs');
const { installShim } = require('./shim.cjs');

const TITLES = {
  x: '0004000000055D00', y: '0004000000055E00', 'omega-ruby': '000400000011C400', 'alpha-sapphire': '000400000011C500',
  'ultra-sun': '00040000001B5000', 'ultra-moon': '00040000001B5100',
};
const PROGRAM = 'Pokemon ORAS.exe';
const RESTART_CODE = 3; // o jogo pediu para reiniciar (menu dele ou L + R + START); a ponte impede que ele se reabra sozinho
const SAVE_SIZES = [0x65600, 0x76000, 0x6cc00];
const SAVE_FORMAT = Buffer.from([0, 0, 4, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
const LANGUAGES = { es: 'es', ja: 'ja' }; // o menu desses jogos ainda não existe em português

const kitFolder = fulldex => path.join(path.dirname(fulldex), '3ds', 'program');
const gameFolder = (fulldex, gameId) => path.join(path.dirname(fulldex), '3ds', TITLES[gameId]);
const isPrepared = (fulldex, gameId) => fs.existsSync(path.join(gameFolder(fulldex, gameId), 'title.dll'));

/**
 * Situação da ROM: 'marked' (pronta), 'plain' (conteúdo aberto, mas o cabeçalho diz que não) ou 'encrypted'.
 * Aberto, o ID do programa no cabeçalho estendido é igual ao do NCCH.
 */
function dumpState(file) {
  const handle = fs.openSync(file, 'r');
  try {
    const read = (size, at) => { const buffer = Buffer.alloc(size); fs.readSync(handle, buffer, 0, size, at); return buffer; };
    const first = read(0x200, 0);
    const at = first.toString('latin1', 0x100, 0x104) === 'NCSD' ? first.readUInt32LE(0x120) * 0x200 : 0;
    const header = read(0x408, at);
    if (header.toString('latin1', 0x100, 0x104) !== 'NCCH') return { state: 'marked' }; // outro formato: quem abre decide
    if (header[0x18f] & 4) return { state: 'marked' };
    const plain = header.subarray(0x118, 0x120).equals(header.subarray(0x400, 0x408));
    return { state: plain ? 'plain' : 'encrypted', flagAt: at + 0x18f, flag: header[0x18f] };
  } finally { fs.closeSync(handle); }
}

/** Corrige a marcação (um byte) de uma ROM já aberta, como o próprio FullDex faz. Nunca toca numa criptografada. */
function markPlainDump(file) {
  const { state, flagAt, flag } = dumpState(file);
  if (state !== 'plain') return;
  const handle = fs.openSync(file, 'r+');
  try { fs.writeSync(handle, Buffer.from([flag | 4]), 0, 1, flagAt); } finally { fs.closeSync(handle); }
}

function makeFolder(fulldex, gameId, rom) {
  const folder = gameFolder(fulldex, gameId);
  fs.cpSync(kitFolder(fulldex), folder, { recursive: true, force: false });
  fs.writeFileSync(path.join(folder, 'rom.txt'), `${rom}\n`);
  markPlainDump(rom);
  return folder;
}

let preparing = null;

/** Monta o código do jogo. onProgress recebe { gameId, percent } e, no fim, { gameId, done, error }. */
function prepare(fulldex, gameId, rom, onProgress) {
  if (preparing) return preparing === gameId;
  preparing = gameId;
  const finish = error => { preparing = null; onProgress({ gameId, done: true, error }); };
  try {
    const folder = makeFolder(fulldex, gameId, rom);
    const child = spawn(path.join(folder, PROGRAM), ['--prepare', rom], { cwd: folder, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let pending = '';
    let error = false;
    const read = chunk => {
      const lines = (pending + chunk).split(/\r?\n/);
      pending = lines.pop();
      for (const line of lines) {
        const progress = /^progress (\d+) (\d+)/.exec(line);
        if (progress) onProgress({ gameId, percent: Math.min(99, Math.floor((100 * Number(progress[1])) / Math.max(1, Number(progress[2])))) });
        if (line.startsWith('error ')) { error = true; console.error('[3ds]', line); }
      }
    };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.once('error', reason => { console.error('[3ds]', reason); finish(true); });
    child.once('close', code => finish(error || code !== 0 || !isPrepared(fulldex, gameId)));
    onProgress({ gameId, percent: 0 });
    return true;
  } catch (reason) {
    console.error('[3ds]', reason);
    finish(true);
    return true;
  }
}

const stateFile = folder => path.join(folder, 'launcher.state');

const innerSave = (folder, gameId) => path.join(folder, 'data', 'user', 'savedata', TITLES[gameId], 'main');
const readValid = file => {
  if (!fs.existsSync(file)) return null;
  const data = fs.readFileSync(file);
  return SAVE_SIZES.includes(data.length) ? data : null;
};

/** O jogo guarda o save na pasta dele e o launcher na pasta saves/: vale o gravado por último, e o outro vira backup. */
function syncSave(folder, gameId, save) {
  const inner = innerSave(folder, gameId);
  const [mine, theirs] = [readValid(save), readValid(inner)];
  if ((!mine && !theirs) || (mine && theirs && mine.equals(theirs))) return;
  if (theirs && (!mine || fs.statSync(inner).mtimeMs >= fs.statSync(save).mtimeMs)) {
    archiveSave(save);
    writeSave(save, theirs);
    return;
  }
  fs.mkdirSync(path.dirname(inner), { recursive: true });
  const format = `${path.dirname(inner)}.format`;
  if (!fs.existsSync(format)) fs.writeFileSync(format, SAVE_FORMAT);
  writeSave(inner, mine);
}

/**
 * Abre o jogo já montado. onStart recebe cada processo (o menu do jogo pode pedir para reabrir);
 * onExit recebe o código de saída e se ficou guardado um estado para o Quick Resume.
 */
async function play(fulldex, { gameId, rom, save, language, fullscreen, keep, resume, env }, onStart, onExit) {
  const folder = makeFolder(fulldex, gameId, rom);
  syncSave(folder, gameId, save);
  const shim = installShim(fulldex, folder);
  const state = stateFile(folder);
  const open = async resuming => {
    const startedAt = Date.now();
    const child = spawn(path.join(folder, PROGRAM), [], {
      cwd: folder, stdio: 'ignore', env: { ...process.env, ...(shim ? env() : {}), OMEGA_NX_SAVE: save, FULLDEX_LANG: LANGUAGES[language] ?? 'en',
        ...(shim && fullscreen ? { LAUNCHER_FULLSCREEN: '1' } : {}),
        ...(shim && keep ? { LAUNCHER_STATE: state } : {}),
        ...(shim && resuming ? { LAUNCHER_RESUME: state } : {}) },
    });
    await new Promise((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject); });
    onStart(child);
    child.once('exit', code => {
      if (code === RESTART_CODE) { open(false).catch(error => { console.error('[3ds]', error); onExit(1); }); return; }
      try { syncSave(folder, gameId, save); } catch (error) { console.error('[3ds]', error); }
      onExit(code, shim && fs.existsSync(state) && fs.statSync(state).mtimeMs >= startedAt);
    });
  };
  await open(Boolean(resume) && fs.existsSync(state));
  return shim && Boolean(resume) && fs.existsSync(state);
}

module.exports = { TITLES, gameFolder, dumpState, markPlainDump, isPrepared, prepare, play, syncSave };
