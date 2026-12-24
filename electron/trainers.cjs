// Card do treinador, Bank e importação de saves, usando o tools/savetool (código em savetool/).
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { availableRoms, saveFile, savesDirectory, gameIds } = require('./launch.cjs');
const { archiveSave, writeSave } = require('./saves.cjs');

const TIMEOUT_MS = 20_000;
const DSV_SIZE = 524_410; // save do DeSmuME: os 512 KB do cartucho e um rodapé
const DS_SAVE_SIZE = 524_288;
// Versões que o leitor pode informar para cada jogo (os pares da mesma geração usam o mesmo formato).
const VERSIONS = [
  [['red', 'green', 'blue'], ['RD', 'GN', 'BU', 'RB', 'RBY']], [['yellow'], ['YW', 'RBY']],
  [['gold', 'silver'], ['GD', 'SI', 'GS']], [['crystal'], ['C']],
  [['ruby', 'sapphire'], ['R', 'S', 'RS']], [['firered', 'leafgreen'], ['FR', 'LG', 'FRLG']], [['emerald'], ['E']],
  [['diamond', 'pearl'], ['D', 'P', 'DP']], [['platinum'], ['Pt']], [['heartgold', 'soulsilver'], ['HG', 'SS', 'HGSS']],
  [['black', 'white'], ['B', 'W', 'BW']], [['black2', 'white2'], ['B2', 'W2', 'B2W2']],
  [['x', 'y'], ['X', 'Y', 'XY']], [['omega-ruby', 'alpha-sapphire'], ['OR', 'AS', 'ORAS']],
  [['sun', 'moon'], ['SN', 'MN', 'SM']], [['ultra-sun', 'ultra-moon'], ['US', 'UM', 'USUM']],
];

// Um pedido de cada vez: dois não podem gravar o mesmo arquivo ao mesmo tempo.
let queue = Promise.resolve();
function runTool(root, request) {
  const result = queue.then(() => spawnTool(root, request));
  queue = result;
  return result;
}

function spawnTool(root, request) {
  const program = path.join(root, 'tools', 'savetool', 'savetool.exe');
  if (!fs.existsSync(program)) return Promise.resolve(null);
  return new Promise(resolve => {
    const child = spawn(program, [], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, timeout: TIMEOUT_MS });
    const output = [];
    child.stdout.on('data', chunk => output.push(chunk));
    child.stderr.on('data', chunk => console.error('[savetool]', chunk.toString()));
    child.stdin.on('error', () => {});
    child.once('error', error => { console.error('[savetool]', error); resolve(null); });
    child.once('close', () => {
      try { resolve(JSON.parse(Buffer.concat(output).toString('utf8'))); } catch { resolve(null); }
    });
    child.stdin.end(JSON.stringify(request));
  });
}

/** Caixas e Pokédex do launcher, junto dos saves. */
const LAUNCHER_BOXES = 'launcher';
const bankFile = (root, paths) => path.join(savesDirectory(root, paths), 'launcher-bank.json');

/** Caminho do save de um jogo do catálogo, ou null para id desconhecido. */
function locate(root, paths, gameId, roms = availableRoms(root, paths)) {
  if (gameId === LAUNCHER_BOXES) return bankFile(root, paths);
  return gameIds.includes(gameId) ? saveFile(root, paths, gameId, roms[gameId]) : null;
}

/** Cards de todos os jogos com save, indexados por gameId. */
async function readCards(root, request) {
  const roms = availableRoms(root, request?.paths);
  const games = gameIds.map(id => [id, locate(root, request?.paths, id, roms)]).filter(([, file]) => fs.existsSync(file));
  if (games.length === 0) return {};
  const cards = await runTool(root, { command: 'read', language: request?.language, files: games.map(([, file]) => file) });
  return Object.fromEntries(games.map(([id], index) => [id, cards?.[index]]).filter(([, card]) => card?.ok));
}

async function readBoxes(root, request) {
  const file = locate(root, request?.paths, request?.gameId);
  if (!file || (request.gameId !== LAUNCHER_BOXES && !fs.existsSync(file))) return null;
  const [card] = await runTool(root, { command: 'read', language: request.language, files: [file], boxes: true }) ?? [];
  return card?.ok ? card : null;
}

async function movePokemon(root, request) {
  const from = locate(root, request?.paths, request?.from?.gameId);
  const to = locate(root, request?.paths, request?.to?.gameId);
  const numbers = [request?.from?.box, request?.from?.index, request?.from?.species, request?.to?.box];
  if (!from || !to || !numbers.every(Number.isInteger)) return { ok: false, error: 'UNEXPECTED' };
  const { box, index, species } = request.from;
  const move = dryRun => runTool(root, {
    command: 'move', language: request.language, dryRun,
    from: { file: from, box, index, species }, to: { file: to, box: request.to.box, index: -1 },
  });
  // Ensaio primeiro: só guarda cópias dos saves quando a troca vai mesmo acontecer.
  const check = await move(true);
  if (request.dryRun || !check?.ok) return check ?? { ok: false, error: 'UNEXPECTED' };
  archiveSave(from);
  archiveSave(to);
  const result = await move(false);
  if (!result) return { ok: false, error: 'UNEXPECTED' };
  // Um estado salvo antes da troca a desfaria: vai para os backups.
  if (result.ok) for (const file of [from, to].filter(name => name.endsWith('.sav'))) archiveSave(file.replace(/\.sav$/, '.state'), true);
  return result;
}

/** Registro do launcher e capturas de cada save, por gameId. */
async function readDex(root, request) {
  const roms = availableRoms(root, request?.paths);
  const games = gameIds.map(id => [id, locate(root, request?.paths, id, roms)]).filter(([, file]) => fs.existsSync(file));
  const bank = bankFile(root, request?.paths);
  fs.mkdirSync(path.dirname(bank), { recursive: true });
  const dex = await runTool(root, { command: 'dex', language: request?.language, files: games.map(([, file]) => file), bank });
  if (!dex?.ok) return null;
  return { species: dex.species, registered: dex.registered, caught: Object.fromEntries(games.map(([id, file]) => [id, dex.caught[file] ?? []])) };
}

// Nome de cada jogo na PKHeX.
const GUIDE_VERSION = {
  red: 'RD', green: 'GN', blue: 'BU', yellow: 'YW', gold: 'GD', silver: 'SI', crystal: 'C',
  ruby: 'R', sapphire: 'S', emerald: 'E', firered: 'FR', leafgreen: 'LG',
  diamond: 'D', pearl: 'P', platinum: 'Pt', heartgold: 'HG', soulsilver: 'SS', black: 'B', white: 'W', black2: 'B2', white2: 'W2',
  x: 'X', y: 'Y', 'omega-ruby': 'OR', 'alpha-sapphire': 'AS', sun: 'SN', moon: 'MN', 'ultra-sun': 'US', 'ultra-moon': 'UM',
};

/** Ficha de um Pokémon em cada jogo; sem species, todas as fichas de um jogo só. */
async function readGuide(root, { language, gameIds: wanted, species }) {
  const ids = (Array.isArray(wanted) ? wanted : []).filter(id => id in GUIDE_VERSION);
  if (ids.length === 0) return species ? {} : [];
  const entries = await runTool(root, { command: 'guide', language, versions: ids.map(id => GUIDE_VERSION[id]), species: species ?? 0 });
  if (!Array.isArray(entries)) return null;
  if (!species) return entries;
  return Object.fromEntries(ids.map(id => [id, entries.find(entry => entry.version === GUIDE_VERSION[id])]).filter(([, entry]) => entry));
}

/** Copia um save escolhido pelo usuário para o lugar que o jogo usa, guardando o anterior. */
async function importSave(root, request, source) {
  const target = locate(root, request?.paths, request?.gameId);
  if (!target) return { ok: false, error: 'UNEXPECTED' };
  if (path.resolve(source) === path.resolve(target)) return { ok: true };
  const [card] = await runTool(root, { command: 'read', files: [source] }) ?? [];
  if (!card?.ok) return { ok: false, error: 'NOT_A_SAVE' };
  const accepted = VERSIONS.find(([games]) => games.includes(request.gameId))?.[1];
  if (!accepted?.includes(card.version)) {
    return { ok: false, error: 'OTHER_GAME', games: VERSIONS.find(([, versions]) => versions.includes(card.version))?.[0] ?? [] };
  }
  const data = fs.readFileSync(source);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  // Só vale avisar que o anterior foi guardado se havia progresso nele.
  const [previous] = fs.existsSync(target) ? await runTool(root, { command: 'read', files: [target] }) ?? [] : [];
  archiveSave(target);
  if (!writeSave(target, data.length === DSV_SIZE ? data.subarray(0, DS_SAVE_SIZE) : data)) return { ok: false, error: 'UNEXPECTED' };
  archiveSave(target.replace(/\.sav$/, '.state'), true);
  return { ok: true, replaced: previous?.ok === true };
}

module.exports = { readCards, readBoxes, readDex, readGuide, movePokemon, importSave };
