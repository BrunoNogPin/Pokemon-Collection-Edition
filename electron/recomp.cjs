// Jogos de Switch recompilados para PC (PokeV-Recomp e ZA Recomp). O programa monta o jogo uma única vez a partir da
// cópia da pessoa, em .nup ou na pasta extraída (exefs + romfs); os dois são abertos, então não há chaves envolvidas.
// Cada jogo tem uma pasta própria em engines/recomp-data/<jogo>; o save fica em saves/<jogo>.sav, como nos demais.
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { ENGINES } = require('./engines.cjs');
const { prepareGame } = require('./prepare.cjs');
const { switchGamesIn } = require('./roms.cjs');
const { syncSave } = require('./saves.cjs');

// Para acrescentar um jogo: o motor em engines.cjs, os IDs em roms.cjs e uma linha aqui. version: as que o motor aceita.
// files: onde o programa guarda o jogo montado; save: onde ele grava (os dois dentro da pasta do jogo).
const GAMES = {
  scarlet: { engine: 'pokev', version: '4.0.0', args: ['--game-slot=scarlet'], files: 'games/scarlet', save: 'save/scarlet/save_0/main' },
  violet: { engine: 'pokev', version: '4.0.0', args: ['--game-slot=violet'], files: 'extracted', save: 'save/save_0/main' },
  'legends-za': { engine: 'zarecomp', version: '1.0.0, 2.0.0, 2.0.2', args: [], files: 'extracted', save: 'save/save_0/main' },
};
const MIN_SAVE_BYTES = 64 * 1024; // os saves desses jogos têm alguns MB: menos que isso é um arquivo pela metade

const dataFolder = (root, gameId) => path.join(root, 'engines', 'recomp-data', gameId);
const markerFile = (root, gameId) => path.join(dataFolder(root, gameId), '.launcher-ready');
const engineEnv = (root, gameId) => ({ LARECOMP_DATA_ROOT: dataFolder(root, gameId), LARECOMP_NO_UPDATE_CHECK: '1' });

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

function prepare(root, executable, gameId, rom, onProgress) {
  const game = GAMES[gameId];
  return prepareGame(gameId, () => {
    const data = dataFolder(root, gameId);
    const files = path.join(data, game.files);
    const source = sourceOf(rom);
    fs.mkdirSync(data, { recursive: true });
    // Mesma cópia com motor novo: aproveita os arquivos já lidos. Outra cópia: começa do zero (o save fica fora daqui).
    if ((readMarker(root, gameId)?.source ?? source) !== source) fs.rmSync(files, { recursive: true, force: true });
    fs.rmSync(markerFile(root, gameId), { force: true });
    return {
      program: executable,
      args: ['--prepare', ...game.args, `--game=${rom}`],
      cwd: path.dirname(executable),
      env: engineEnv(root, gameId),
      percent: line => { const progress = /^progress (\d+(?:\.\d+)?)/.exec(line); return progress ? 100 * Number(progress[1]) : null; },
      ready: () => {
        if (!switchGamesIn(files).includes(gameId)) return false;
        fs.writeFileSync(markerFile(root, gameId), JSON.stringify({ engine: ENGINES[game.engine].tag, source }));
        return true;
      },
    };
  }, progress => onProgress(progress.error ? { ...progress, version: game.version } : progress));
}

/** Troca opções do larecomp.ini sem mexer nas que a pessoa escolheu no menu do jogo (F1). */
function setOptions(text, options) {
  return Object.entries(options).reduce((current, [key, value]) => {
    const line = new RegExp(`^[ \\t]*${key}[ \\t]*=.*$`, 'm');
    return line.test(current) ? current.replace(line, `${key} = ${value}`) : `${current}${current && !current.endsWith('\n') ? '\n' : ''}${key} = ${value}\n`;
  }, text);
}

function applySettings(root, executable, gameId, fullscreen) {
  const file = path.join(dataFolder(root, gameId), 'larecomp.ini');
  // Sem configuração ainda: parte da que vem com o programa, como ele mesmo faria.
  const base = [file, path.join(path.dirname(executable), 'za-default.ini')].find(name => fs.existsSync(name));
  fs.writeFileSync(file, setOptions(base ? fs.readFileSync(base, 'utf8') : '', { fullscreen: fullscreen ? 1 : 0 }));
}

/** Abre o jogo já montado. onExit recebe o código de saída, com o save já de volta em saves/. */
async function play(root, executable, { gameId, save, fullscreen }, onExit) {
  const game = GAMES[gameId];
  const data = dataFolder(root, gameId);
  const sync = () => syncSave(save, path.join(data, game.save), content => content.length >= MIN_SAVE_BYTES);
  sync();
  applySettings(root, executable, gameId, fullscreen);
  fs.mkdirSync(path.join(data, 'logs'), { recursive: true });
  const log = fs.openSync(path.join(data, 'logs', 'launcher.log'), 'w');
  let child;
  try {
    child = spawn(executable, ['--play', ...game.args], {
      cwd: path.dirname(executable), stdio: ['ignore', log, log], env: { ...process.env, ...engineEnv(root, gameId) },
    });
  } finally { fs.closeSync(log); }
  await new Promise((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject); });
  child.once('exit', code => {
    try { sync(); } catch (error) { console.error('[switch]', error); }
    onExit(code);
  });
  return child;
}

module.exports = { GAMES, dataFolder, isPrepared, prepare, play, setOptions };
