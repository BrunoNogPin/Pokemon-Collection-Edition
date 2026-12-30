// Card do treinador, Bank e importação de saves, usando o tools/savetool (código em savetool/).
const path = require('node:path');
const { programFolder } = require('./folders.cjs');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { spawn } = require('node:child_process');
const { availableRoms, saveFile, savesDirectory, gameIds } = require('./launch.cjs');
const { archiveSave, writeSave } = require('./saves.cjs');
const { createGuide } = require('./guide.cjs');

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
  [['lets-go-pikachu', 'lets-go-eevee'], ['GP', 'GE', 'GG']], [['sword', 'shield'], ['SW', 'SH', 'SWSH']],
  [['brilliant-diamond', 'shining-pearl'], ['BD', 'SP', 'BDSP']], [['legends-arceus'], ['PLA']],
  [['scarlet', 'violet'], ['SL', 'VL', 'SV']], [['legends-za'], ['ZA']],
];

// Um pedido de cada vez: dois não podem gravar o mesmo arquivo ao mesmo tempo.
let queue = Promise.resolve();
function runTool(request) {
  const result = queue.then(() => askWorker(request));
  queue = result;
  return result;
}

const program = path.join(programFolder, 'tools', 'savetool', 'savetool.exe');

// O leitor fica aberto entre os pedidos: abri-lo custa mais do que a leitura. Fecha sozinho junto com o launcher.
let worker = null;
function openWorker() {
  const child = spawn(program, ['--serve'], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  const state = { child, answer: null, hold: held => { for (const part of [child, child.stdin, child.stdout, child.stderr]) (held ? part.ref : part.unref).call(part); } };
  let pending = [];
  const finish = value => { const { answer } = state; state.answer = null; pending = []; state.hold(false); answer?.(value); };
  child.stdout.on('data', chunk => {
    pending.push(chunk);
    if (chunk.at(-1) !== 10) return; // a resposta é uma linha só
    try { finish(JSON.parse(Buffer.concat(pending).toString('utf8'))); } catch { finish(null); }
  });
  child.stderr.on('data', chunk => console.error('[savetool]', chunk.toString()));
  child.stdin.on('error', () => {});
  const ended = error => { if (error instanceof Error) console.error('[savetool]', error); if (worker === state) worker = null; finish(null); };
  child.once('error', ended);
  child.once('close', ended);
  state.hold(false); // parado, não segura quem o abriu
  return state;
}

function askWorker(request) {
  if (!fs.existsSync(program)) return Promise.resolve(null);
  worker ??= openWorker();
  const state = worker;
  return new Promise(resolve => {
    const timer = setTimeout(() => { state.child.kill(); }, TIMEOUT_MS);
    state.answer = value => { clearTimeout(timer); resolve(value); };
    state.hold(true);
    state.child.stdin.write(`${JSON.stringify(request)}\n`);
  });
}

/** Um programa só para este pedido: as fichas da Pokédex não esperam a fila. */
function spawnTool(request) {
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
  const cards = await runTool({ command: 'read', language: request?.language, files: games.map(([, file]) => file) });
  return Object.fromEntries(games.map(([id], index) => [id, cards?.[index]]).filter(([, card]) => card?.ok));
}

// Caixas já lidas: valem enquanto o arquivo não muda.
const boxCache = new Map();
const stamp = file => { const stat = fs.statSync(file, { throwIfNoEntry: false }); return stat ? `${stat.mtimeMs} ${stat.size}` : ''; };
const boxKey = (file, language) => `${language}|${file}`;
const remember = (file, language, card) => boxCache.set(boxKey(file, language), { stamp: stamp(file), card: Promise.resolve(card) });

async function readBoxes(root, request, file = locate(root, request?.paths, request?.gameId)) {
  if (!file || (request.gameId !== LAUNCHER_BOXES && !fs.existsSync(file))) return null;
  const key = boxKey(file, request.language);
  const now = stamp(file);
  const known = boxCache.get(key);
  if (known?.stamp === now) return known.card;
  const card = runTool({ command: 'read', language: request.language, files: [file], boxes: true }).then(result => {
    if (result?.[0]?.ok) return result[0];
    if (boxCache.get(key)?.card === card) boxCache.delete(key);
    return null;
  });
  boxCache.set(key, { stamp: now, card });
  return card;
}

/** Deixa lidas as caixas de todos os jogos com save, uma de cada vez, para o Bank abrir cheio. */
async function warmBoxes(root, request, ids) {
  const roms = availableRoms(root, request?.paths);
  for (const gameId of [LAUNCHER_BOXES, ...ids]) await readBoxes(root, { ...request, gameId }, locate(root, request?.paths, gameId, roms));
}

// Várias trocas seguidas guardam uma cópia só: a de antes da primeira (ou uma nova a cada alguns minutos).
const ARCHIVE_EVERY_MS = 5 * 60_000;
const lastMove = new Map();
const digest = file => (fs.existsSync(file) ? createHash('sha1').update(fs.readFileSync(file)).digest('hex') : '');
function archiveOnce(file) {
  const last = lastMove.get(file);
  if (last && last.hash === digest(file) && Date.now() - last.at < ARCHIVE_EVERY_MS) return;
  archiveSave(file);
  lastMove.set(file, { at: Date.now(), hash: '' });
}

const isSlot = slot => [slot?.box, slot?.index, slot?.species].every(Number.isInteger);

/** Move um ou vários Pokémon de um jogo (ou das caixas do launcher) para outro lugar, no mesmo jogo ou em outro. */
async function movePokemon(root, request) {
  const { from, to, paths, language, confirmed, copy } = request ?? {};
  const source = locate(root, paths, from?.gameId);
  const target = locate(root, paths, to?.gameId);
  const slots = Array.isArray(from?.slots) ? from.slots : [];
  if (!source || !target || slots.length === 0 || !slots.every(isSlot) || ![to.box, to.index].every(Number.isInteger)) return { ok: false, error: 'UNEXPECTED' };
  const files = [...new Set([source, target])];
  for (const file of files) archiveOnce(file);
  const result = await runTool({
    command: 'move', language, confirmed: confirmed === true, copy: copy === true,
    from: slots.map(({ box, index, species }) => ({ file: source, box, index, species })), to: { file: target, box: to.box, index: to.index },
  });
  if (!result) return { ok: false, error: 'UNEXPECTED' };
  if (!result.ok || result.asking) return result;
  settle(files);
  const { cards, bank, ...rest } = result;
  return { ...rest, boxes: updated({ cards, bank }, language, file => (file === source ? from.gameId : to.gameId), bankFile(root, paths)) };
}

/** Depois de gravar: guarda a marca do arquivo, e um estado salvo antes da mudança, que a desfaria, vai para os backups. */
function settle(files) {
  for (const file of files) lastMove.get(file).hash = digest(file);
  for (const file of files.filter(name => name.endsWith('.sav'))) for (const state of [file.replace(/\.sav$/, '.state'), `${file}.state`]) archiveSave(state, true);
}

/** O pedido do editor como o savetool o entende, ou null. Um Pokémon novo nas caixas do launcher usa o treinador do jogo escolhido, se houver save. */
function editorRequest(root, request) {
  const { paths, gameId, box, index, species, madeFor, draft, language } = request ?? {};
  const file = locate(root, paths, gameId);
  if (!file || !isSlot({ box, index, species }) || (draft !== undefined && typeof draft !== 'string')) return null;
  const made = gameId === LAUNCHER_BOXES && madeFor in GUIDE_VERSION ? madeFor : undefined;
  const trainer = made && locate(root, paths, made);
  return { language, to: { file, box, index, species }, draft, game: made && GUIDE_VERSION[made], trainer: trainer && fs.existsSync(trainer) ? trainer : undefined };
}

/** Aplica mudanças a um rascunho; sem mudanças, só abre o Pokémon. Nada é gravado. */
async function editPokemon(root, request) {
  const wanted = editorRequest(root, request);
  if (!wanted || !Array.isArray(request.changes)) return { ok: false, error: 'UNEXPECTED' };
  return await runTool({ command: 'edit', ...wanted, changes: request.changes }) ?? { ok: false, error: 'UNEXPECTED' };
}

/** Opções de um campo do editor: espécies, golpes, itens… */
async function pokemonChoices(root, request) {
  const wanted = editorRequest(root, request);
  if (!wanted || typeof request.kind !== 'string') return { ok: false, error: 'UNEXPECTED' };
  return await runTool({ command: 'choices', ...wanted, kind: request.kind }) ?? { ok: false, error: 'UNEXPECTED' };
}

/** Grava o rascunho na casa dele, com uma cópia do save antes. */
async function keepPokemon(root, request) {
  const wanted = editorRequest(root, request);
  if (!wanted?.draft) return { ok: false, error: 'UNEXPECTED' };
  const { file } = wanted.to;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  archiveOnce(file);
  const result = await runTool({ command: 'keep', ...wanted });
  if (!result?.ok) return result ?? { ok: false, error: 'UNEXPECTED' };
  settle([file]);
  return { ok: true, placed: result.placed, boxes: updated(result, request.language, () => request.gameId, file) };
}

/** Caixas que voltaram de uma mudança, por gameId; ficam guardadas para a próxima leitura. */
function updated({ cards, bank }, language, gameOf, launcherFile) {
  for (const card of cards ?? []) remember(card.file, language, card);
  if (bank) remember(launcherFile, language, bank);
  return { ...Object.fromEntries((cards ?? []).map(card => [gameOf(card.file), card])), ...(bank ? { [LAUNCHER_BOXES]: bank } : {}) };
}

/** Caixas do launcher para as trocas: peek, take, put e look (savetool/Trades.cs). */
function tradeVault(root, { paths, language }) {
  const file = bankFile(root, paths);
  const run = async (kind, slot, pokemon, confirmed = false) => {
    const changes = kind === 'take' || kind === 'put';
    if (changes) { fs.mkdirSync(path.dirname(file), { recursive: true }); archiveOnce(file); }
    const { bank, ...result } = await runTool({ command: 'trade', kind, language, confirmed, data: pokemon?.data, context: pokemon?.context, to: { file, box: slot?.box ?? 0, index: slot?.index ?? 0 } }) ?? { ok: false, error: 'UNEXPECTED' };
    if (changes && result.ok) { settle([file]); if (bank) remember(file, language, bank); }
    return result;
  };
  return { file: path.join(path.dirname(file), 'launcher-trades.json'), peek: slot => run('peek', slot), take: (slot, pokemon) => run('take', slot, pokemon), put: (pokemon, slot, again) => run('put', slot, pokemon, again), look: pokemon => run('look', null, pokemon) };
}

const SORTS = ['number', 'name', 'met'];
/** Cuida das caixas de um jogo ou do launcher: rename, release, sort (box -1: todas) ou money. */
async function editBoxes(root, request) {
  const { paths, language, gameId, kind, box, name, by, slots, money } = request ?? {};
  const file = locate(root, paths, gameId);
  const bad = { ok: false, error: 'UNEXPECTED' };
  if (!file || (gameId !== LAUNCHER_BOXES && !fs.existsSync(file))) return bad;
  const to = { file, box, index: 0 };
  let wanted;
  if (kind === 'rename' && Number.isInteger(box) && typeof name === 'string') wanted = { command: 'rename', to, name };
  else if (kind === 'sort' && Number.isInteger(box) && SORTS.includes(by)) wanted = { command: 'sort', to, kind: by };
  else if (kind === 'release' && Array.isArray(slots) && slots.length > 0 && slots.every(isSlot)) wanted = { command: 'release', from: slots.map(slot => ({ file, box: slot.box, index: slot.index, species: slot.species })) };
  else if (kind === 'money' && gameId !== LAUNCHER_BOXES && Number.isInteger(money) && money >= 0) wanted = { command: 'give', files: [file], game: gameId, items: [{ type: 'Money', id: 1, count: money }] };
  else return bad;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  archiveOnce(file);
  const result = await runTool({ language, ...wanted });
  if (!result?.ok) return result ?? bad;
  settle([file]);
  if (kind === 'money') { const card = await readBoxes(root, request, file); return card ? { ok: true, boxes: { [gameId]: card } } : bad; }
  return { ok: true, boxes: updated(result, language, () => gameId, file) };
}

/** Registro do launcher e capturas de cada save, por gameId. */
async function readDex(root, request) {
  const roms = availableRoms(root, request?.paths);
  const games = gameIds.map(id => [id, locate(root, request?.paths, id, roms)]).filter(([, file]) => fs.existsSync(file));
  const bank = bankFile(root, request?.paths);
  fs.mkdirSync(path.dirname(bank), { recursive: true });
  const dex = await runTool({ command: 'dex', language: request?.language, files: games.map(([, file]) => file), bank, versions: gameIds.map(id => GUIDE_VERSION[id] ?? '') });
  if (!dex?.ok) return null;
  const perGame = lists => Object.fromEntries(games.map(([id, file]) => [id, lists[file] ?? []]));
  return { species: dex.species, registered: dex.registered, oldTypes: dex.oldTypes, forms: Object.fromEntries(Object.entries(dex.forms).map(([id, forms]) => [id, forms.map(({ in: where, ...form }) => ({ ...form, games: where.map(index => gameIds[index]) }))])), caught: perGame(dex.caught), seen: perGame(dex.seen) };
}

// Nome de cada jogo na PKHeX.
const GUIDE_VERSION = {
  red: 'RD', green: 'GN', blue: 'BU', yellow: 'YW', gold: 'GD', silver: 'SI', crystal: 'C',
  ruby: 'R', sapphire: 'S', emerald: 'E', firered: 'FR', leafgreen: 'LG',
  diamond: 'D', pearl: 'P', platinum: 'Pt', heartgold: 'HG', soulsilver: 'SS', black: 'B', white: 'W', black2: 'B2', white2: 'W2',
  x: 'X', y: 'Y', 'omega-ruby': 'OR', 'alpha-sapphire': 'AS', sun: 'SN', moon: 'MN', 'ultra-sun': 'US', 'ultra-moon': 'UM',
  'lets-go-pikachu': 'GP', 'lets-go-eevee': 'GE', sword: 'SW', shield: 'SH', 'brilliant-diamond': 'BD', 'shining-pearl': 'SP',
  'legends-arceus': 'PLA', scarlet: 'SL', violet: 'VL', 'legends-za': 'ZA',
};

// As fichas não dependem dos saves: não esperam a fila, que protege só os arquivos da pessoa.
let guide = createGuide(null, spawnTool);
/** Pasta em que as fichas ficam guardadas de uma vez para a outra. */
const keepGuideIn = folder => { guide = createGuide(folder, spawnTool); };
/** Deixa prontas as fichas dos jogos com save, para a Pokédex abrir cheia. */
const warmGuide = (language, ids) => guide.warm(language ?? 'pt-BR', ids.filter(id => id in GUIDE_VERSION).map(id => GUIDE_VERSION[id]));

/** Ficha de um Pokémon em cada jogo; sem species, todas as fichas de um jogo só. */
async function readGuide(root, { language = 'pt-BR', gameIds: wanted, species }) {
  const ids = (Array.isArray(wanted) ? wanted : []).filter(id => id in GUIDE_VERSION);
  if (ids.length === 0) return species ? {} : [];
  if (!species) return guide.all(language, GUIDE_VERSION[ids[0]]);
  const entries = await guide.find(language, ids.map(id => GUIDE_VERSION[id]), species);
  if (!Array.isArray(entries)) return null;
  return Object.fromEntries(ids.map(id => [id, entries.find(entry => entry.version === GUIDE_VERSION[id])]).filter(([, entry]) => entry));
}

/**
 * Companion do menu de pausa: do jogo aberto (memory: cópia da memória dele) ou, sem ela, do último save.
 * all: a mochila traz também os itens que faltam (trapaças ligadas).
 */
async function readCompanion(root, { gameId, language, file, rom, memory, all }) {
  const result = await runTool({ command: 'companion', language, files: [file], game: gameId, memory, rom, all: all === true });
  return result?.ok ? result : null;
}

const isWanted = item => typeof item?.type === 'string' && Number.isInteger(item.id) && item.id > 0 && item.id < 65536 && Number.isInteger(item.count) && item.count >= 0 && item.count <= (item.type === 'Money' ? 9_999_999 : 999);
/** Quantidades pedidas pela tela da mochila, ou null se não servem. */
const wantedItems = items => (Array.isArray(items) && items.length > 0 && items.length <= 3000 && items.every(isWanted) ? items.map(({ type, id, count }) => ({ type, id, count })) : null);

/**
 * Muda itens da mochila: com memory, escreve em patch o que mudar na memória do jogo aberto; sem ela, muda o save (com o
 * jogo fechado), guardando antes uma cópia. Devolve { ok, changed, full } ou { ok: false }.
 */
async function giveItems({ gameId, file, rom, memory, patch, items }) {
  if (!memory) archiveSave(file);
  return await runTool({ command: 'give', files: [file], game: gameId, memory, rom, patch, items }) ?? { ok: false, error: 'UNEXPECTED' };
}

/** Copia um save escolhido pelo usuário para o lugar que o jogo usa, guardando o anterior. */
async function importSave(root, request, source) {
  const target = locate(root, request?.paths, request?.gameId);
  if (!target) return { ok: false, error: 'UNEXPECTED' };
  if (path.resolve(source) === path.resolve(target)) return { ok: true };
  const [card] = await runTool({ command: 'read', files: [source] }) ?? [];
  if (!card?.ok) return { ok: false, error: 'NOT_A_SAVE' };
  const accepted = VERSIONS.find(([games]) => games.includes(request.gameId))?.[1];
  if (!accepted?.includes(card.version)) {
    return { ok: false, error: 'OTHER_GAME', games: VERSIONS.find(([, versions]) => versions.includes(card.version))?.[0] ?? [] };
  }
  const data = fs.readFileSync(source);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  // Só vale avisar que o anterior foi guardado se havia progresso nele.
  const [previous] = fs.existsSync(target) ? await runTool({ command: 'read', files: [target] }) ?? [] : [];
  archiveSave(target);
  if (!writeSave(target, data.length === DSV_SIZE ? data.subarray(0, DS_SAVE_SIZE) : data)) return { ok: false, error: 'UNEXPECTED' };
  archiveSave(target.replace(/\.sav$/, '.state'), true);
  return { ok: true, replaced: previous?.ok === true };
}

module.exports = { tradeVault, readCards, readBoxes, warmBoxes, readDex, readGuide, keepGuideIn, warmGuide, readCompanion, wantedItems, giveItems, movePokemon, editPokemon, pokemonChoices, keepPokemon, editBoxes, importSave };
