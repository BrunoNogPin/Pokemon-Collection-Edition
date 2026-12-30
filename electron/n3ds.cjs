// Jogos de 3DS pelo FullDex. Cada jogo tem uma pasta própria (3ds/<título>), com uma cópia do programa,
// onde o código é montado uma única vez a partir da ROM do usuário; depois disso abre direto.
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { prepareGame } = require('./prepare.cjs');
const { syncSave } = require('./saves.cjs');
const { SHIMS, installShim } = require('./shim.cjs');
const { installScreens } = require('./forks.cjs');
const { applyLaunch } = require('./n3ds-options.cjs');
const { environment } = require('./sharp-textures.cjs');

const TITLES = {
  x: '0004000000055D00', y: '0004000000055E00', 'omega-ruby': '000400000011C400', 'alpha-sapphire': '000400000011C500',
  'ultra-sun': '00040000001B5000', 'ultra-moon': '00040000001B5100', sun: '0004000000164800', moon: '0004000000175E00',
};
/** O programa abre estes, mas não os monta sozinho: o launcher usa a ferramenta que vem com ele (tools/3dsrecomp.exe) e escreve o perfil. */
const BUILT_HERE = { sun: 'Pokémon Sun', moon: 'Pokémon Moon' };
const BUILD = 'launcher-montagem';
const JOB_BYTES = 1024 ** 3; // cada arquivo em compilação chega a 0,8 GB de memória
const PROGRAM = 'Pokemon ORAS.exe';
const RESTART_CODE = 3; // o jogo pediu para reiniciar (menu dele ou L + R + START); a ponte impede que ele se reabra sozinho
const SAVE_SIZES = [0x65600, 0x76000, 0x6cc00, 0x6be00];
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

/** O perfil diz ao programa como tratar o jogo. O de Ultra Sun serve de base: é o mesmo motor, com os mesmos contornos. */
function writeProfile(folder, gameId) {
  const file = path.join(folder, 'titles', TITLES[gameId], 'profile.toml');
  if (fs.existsSync(file)) return;
  const base = fs.readFileSync(path.join(folder, 'titles', TITLES['ultra-sun'], 'profile.toml'), 'utf8');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, base.replace(/^name = .*$/m, `name = "${BUILT_HERE[gameId]}"`));
}

function makeFolder(fulldex, gameId, rom) {
  const folder = gameFolder(fulldex, gameId);
  fs.cpSync(kitFolder(fulldex), folder, { recursive: true, force: false });
  fs.writeFileSync(path.join(folder, 'rom.txt'), `${rom}\n`);
  if (gameId in BUILT_HERE) writeProfile(folder, gameId);
  markPlainDump(rom);
  return folder;
}

/** Quantos arquivos compilar ao mesmo tempo: com um por núcleo, um computador de 16 GB fica sem memória. */
const jobs = () => String(Math.max(1, Math.min(os.availableParallelism(), Math.floor(os.freemem() / JOB_BYTES))));

/** As duas etapas de um jogo que o programa não monta: abrir o compilador que vem com ele e montar o código. */
function buildSteps(folder, rom) {
  const tools = path.join(folder, 'tools'), compiler = path.join(tools, 'w64devkit', 'bin'), work = path.join(folder, BUILD);
  const nothing = () => null;
  return [
    ...(fs.existsSync(path.join(compiler, 'gcc.exe')) ? [] : [{
      program: path.join(tools, 'w64devkit-x64.7z.exe'), args: ['-y', `-o${tools}`], cwd: folder, percent: nothing, ready: () => fs.existsSync(path.join(compiler, 'gcc.exe')),
    }]),
    {
      program: path.join(tools, '3dsrecomp.exe'), args: ['build', rom, work], cwd: folder,
      env: { PATH: `${compiler};${process.env.PATH ?? ''}`, CC: 'gcc', RECOMP_JOBS: jobs() },
      percent: line => { const progress = /^compiled (\d+) of (\d+)/.exec(line); return progress ? (100 * Number(progress[1])) / Math.max(1, Number(progress[2])) : null; },
      ready: () => {
        const library = fs.readdirSync(work).find(name => name.endsWith('.dll'));
        if (!library) return false;
        fs.renameSync(path.join(work, library), path.join(folder, 'title.dll'));
        fs.rmSync(work, { recursive: true, force: true });
        return true;
      },
    },
  ];
}

/** Monta o código do jogo. onProgress recebe { gameId, percent } e, no fim, { gameId, done, error }. */
function prepare(fulldex, gameId, rom, onProgress) {
  return prepareGame(gameId, () => {
    const folder = makeFolder(fulldex, gameId, rom);
    if (gameId in BUILT_HERE) return buildSteps(folder, rom);
    return {
      env: { RECOMP_JOBS: jobs() },
      program: path.join(folder, PROGRAM), args: ['--prepare', rom], cwd: folder,
      percent: line => { const progress = /^progress (\d+) (\d+)/.exec(line); return progress ? (100 * Number(progress[1])) / Math.max(1, Number(progress[2])) : null; },
      failed: line => line.startsWith('error '),
      ready: () => isPrepared(fulldex, gameId),
    };
  }, onProgress);
}

const stateFile = folder => path.join(folder, 'launcher.state');

const innerSave = (folder, gameId) => path.join(folder, 'data', 'user', 'savedata', TITLES[gameId], 'main');

/**
 * O programa copia o save para a pasta da pessoa a cada gravação, menos em Sun e Moon, cujo tamanho ele não conhece: ali o
 * launcher faz a cópia enquanto o jogo está aberto. Devolve como parar.
 */
function followSave(folder, gameId, save) {
  if (!(gameId in BUILT_HERE)) return () => {};
  const inner = innerSave(folder, gameId);
  fs.watchFile(inner, { interval: 2000 }, () => { try { syncGameSave(folder, gameId, save); } catch (error) { console.error('[3ds]', error); } });
  return () => fs.unwatchFile(inner);
}

function syncGameSave(folder, gameId, save) {
  const inner = innerSave(folder, gameId);
  syncSave(save, inner, data => SAVE_SIZES.includes(data.length), () => {
    const format = `${path.dirname(inner)}.format`;
    if (!fs.existsSync(format)) fs.writeFileSync(format, SAVE_FORMAT);
  });
}

/**
 * Abre o jogo já montado. onStart recebe cada processo (o menu do jogo pode pedir para reabrir);
 * onExit recebe o código de saída e se ficou guardado um estado para o Quick Resume.
 */
async function play(fulldex, { gameId, rom, save, language, isFullscreen, pad, resume, env, ended }, onStart, onExit) {
  const folder = makeFolder(fulldex, gameId, rom);
  syncGameSave(folder, gameId, save);
  const shim = installShim('sdl2', folder);
  if (shim) installScreens(fulldex, folder, SHIMS.sdl2.kept);
  const state = stateFile(folder);
  const open = async resuming => {
    applyLaunch({ gameId, folder }, { pad }); // de novo a cada reabertura: o menu pode ter mudado as opções
    const startedAt = Date.now();
    const child = spawn(path.join(folder, PROGRAM), [], {
      cwd: folder, stdio: 'ignore', env: { ...process.env, ...environment(folder), ...(shim ? env() : {}), ...(gameId in BUILT_HERE ? {} : { OMEGA_NX_SAVE: save }), FULLDEX_LANG: LANGUAGES[language] ?? 'en',
        LAUNCHER_FULLSCREEN: shim && isFullscreen() ? '1' : '0',
        ...(shim ? { LAUNCHER_STATE: state } : {}), // sem o Quick Resume, ainda serve para reabrir no mesmo ponto
        ...(shim && resuming ? { LAUNCHER_RESUME: state } : {}) },
    });
    await new Promise((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject); });
    onStart(child);
    const stopFollowing = followSave(folder, gameId, save);
    child.once('exit', async code => {
      stopFollowing();
      if (code === RESTART_CODE) { open(false).catch(error => { console.error('[3ds]', error); onExit(1); }); return; }
      try { syncGameSave(folder, gameId, save); } catch (error) { console.error('[3ds]', error); }
      const kept = shim && fs.existsSync(state) && fs.statSync(state).mtimeMs >= startedAt;
      const next = await ended(code); // fechado só para aplicar mudanças do menu: volta
      if (next) try { syncGameSave(folder, gameId, save); } catch (error) { console.error('[3ds]', error); } // o menu pode ter mudado a mochila
      if (next) open(next === 'same' && kept).catch(error => { console.error('[3ds]', error); onExit(1); });
      else onExit(code, kept);
    });
  };
  await open(Boolean(resume) && fs.existsSync(state));
  return shim && Boolean(resume) && fs.existsSync(state);
}

module.exports = { TITLES, gameFolder, dumpState, isPrepared, prepare, play };
