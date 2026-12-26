// O que o menu do launcher muda nos jogos do FullDex: configurações, trapaças e volume. O FullDex só lê esses
// arquivos ao abrir, então as mudanças valem quando o jogo reabre (no mesmo ponto) ao fechar o menu.
const path = require('node:path');
const fs = require('node:fs');
const { mergeConfig } = require('./fulldex-config.cjs');
const { readGameCode } = require('./roms.cjs');
const DS_CHEATS = require('../src/data/fulldex-cheats.json');

const ON_OFF = ['0', '1'];
const SPEEDS = ['1', '2', '3', '4'];
const LOUDNESS = ['100', '90', '80', '70', '60', '50', '40', '30', '20', '10', '0'];
/** Configuração do FullDex: chave, página do menu, valores (o primeiro é o padrão) e jogos em que existe. */
const DS_OPTIONS = [
  { id: 'aspect', page: 'video', values: ['auto', '16:9', '16:10', '4:3'] },
  { id: 'wide', page: 'video', values: ['1', '0'] },
  { id: 'wide_lines', page: 'video', values: ['720', '192', '288', '384', '540', '1080', '1440', '2160'] },
  { id: 'fps60', page: 'video', values: ['1', '0'] },
  { id: 'busy_detail', page: 'video', values: ON_OFF },
  { id: 'smooth', page: 'video', values: ON_OFF },
  { id: 'screen_filter', page: 'video', values: ['0', '1', '2'] },
  { id: 'battle_buttons', page: 'video', values: ['sunmoon', 'strip', 'panel', 'corner', 'classic'], games: ['black', 'white', 'black2', 'white2'] },
  { id: 'music', page: 'video', values: LOUDNESS },
  { id: 'effects', page: 'video', values: LOUDNESS },
  { id: 'ff_mute', page: 'video', values: ON_OFF },
  { id: 'fast_speed', page: 'gameplay', values: ['4', '5', '6', '7', '8', '2', '3'] },
  { id: 'smart_fast', page: 'gameplay', values: ON_OFF },
  { id: 'turbo_a', page: 'gameplay', values: ON_OFF },
  { id: 'hm_anywhere', page: 'gameplay', values: ON_OFF },
  { id: 'both_versions', page: 'gameplay', values: ON_OFF, games: ['heartgold', 'soulsilver'] },
];
const GBA_OPTIONS = [
  { id: 'widescreen', page: 'video', values: ['auto', '16:9', '16:10', '3:2', '4:3'], host: 'aspect' },
  { id: 'scaling', page: 'video', values: ['sharp', 'smooth', 'whole'], host: 'smooth' },
  { id: 'hd_filter', page: 'video', values: ON_OFF },
  { id: 'lcd', page: 'video', values: ON_OFF, host: 'gba_lcd' },
  { id: 'colour', page: 'video', values: ON_OFF },
  { id: 'day_night', page: 'video', values: ON_OFF },
  { id: 'ff_mute', page: 'video', values: ON_OFF, host: 'ff_mute' },
  { id: 'follower', page: 'gameplay', values: ON_OFF },
  { id: 'ff_speed', page: 'gameplay', values: ['3', '4', '8', '2'] },
  { id: 'battle_speed', page: 'gameplay', values: SPEEDS },
  { id: 'text_speed', page: 'gameplay', values: SPEEDS },
  { id: 'bike_speed', page: 'gameplay', values: SPEEDS },
  { id: 'surf_speed', page: 'gameplay', values: SPEEDS },
  { id: 'instant_text', page: 'gameplay', values: ON_OFF },
  { id: 'run_indoors', page: 'gameplay', values: ON_OFF, games: ['emerald', 'firered', 'leafgreen'] },
  { id: 'reusable_tms', page: 'gameplay', values: ON_OFF },
  { id: 'no_hms', page: 'gameplay', values: ON_OFF },
  { id: 'exp_share', page: 'gameplay', values: ['0', '1', '2'] },
  { id: 'wild_encounters', page: 'gameplay', values: ['100', '75', '50', '25', '0'] },
  { id: 'shiny_odds', page: 'gameplay', values: ['8192', '4096', '1024', '512', '128'] },
  { id: 'level_cap', page: 'gameplay', values: ON_OFF },
  { id: 'shiny_alert', page: 'gameplay', values: ['1', '0'] },
  { id: 'item_popups', page: 'gameplay', values: ['1', '0'] },
];

const GBA_CHEATS = {
  walls: 'WALK THROUGH WALLS', money: 'MAX MONEY', candies: '99 RARE CANDIES', balls: '99 MASTER BALLS', shiny: 'WILD SHINY ENCOUNTERS', catch: 'ALWAYS CATCH POKEMON',
  hp: 'INFINITE HP IN BATTLE', pp: 'INFINITE PP', exp: 'DOUBLE EXP', noWild: 'NO WILD ENCOUNTERS', eggs: 'FAST EGG HATCH', badges: 'ALL BADGES', tms: 'ALL TMS AND HMS',
  dex: 'COMPLETE POKEDEX', fly: 'FLY ANYWHERE',
};
const DS_CHEAT_IDS = {
  'Walk Through Walls': 'walls', 'Max Money': 'money', 'All Medicines (Rare Candy)': 'medicines', 'All Items': 'items', 'Wild Shiny Encounters': 'shiny', 'Always Catch Pokemon': 'catch',
  'Infinite HP in Battle': 'hp', 'Infinite PP': 'pp', 'Double EXP': 'exp', 'No Wild Encounters': 'noWild', 'Repel Lasts 255 Steps': 'repel', 'Fast Egg Hatch': 'eggs', 'Force Egg Hatch': 'eggs',
  'All Badges': 'badges', 'All TMs': 'tms', 'Complete Pokedex': 'dex', 'Fly From/To Anywhere': 'fly', 'Double Walking Speed': 'speed', 'Walk at Bike Speed': 'speed',
  'All Poke Balls (Master Ball)': 'balls', 'All TMs and HMs': 'tms', 'Complete National Pokedex': 'dex', 'No Wild Battles When Running': 'noWild', 'Poke Radar Always Shiny': 'radar',
};

const read = file => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '');
const readConfig = file => new Map(read(file).split(/\r?\n/).map(line => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]).filter(([key]) => key));

function optionsFor({ gameId, engine, saves, folder }) {
  if (engine === '3ds') return { list: [], files: [] };
  const list = (engine === 'gba' ? GBA_OPTIONS : DS_OPTIONS).filter(option => !option.games || option.games.includes(gameId));
  return { list, files: engine === 'gba' ? [path.join(folder, 'gba-settings.ini'), path.join(folder, 'settings.cfg')] : [path.join(saves, 'ssrecomp.cfg')] };
}

/** Configurações deste jogo com o valor de agora. */
function readOptions(game) {
  const { list, files } = optionsFor(game);
  if (list.length === 0) return [];
  const current = readConfig(files[0]);
  return list.map(({ id, page, values }) => ({ id, page, values, value: values.includes(current.get(id)) ? current.get(id) : values[0] }));
}

/** Grava as mudanças ({ id: valor }); só com o jogo fechado, porque ele regrava estes arquivos ao sair. */
function writeOptions(game, changes) {
  const { list, files } = optionsFor(game);
  const valid = list.filter(({ id, values }) => values.includes(changes[id]));
  if (valid.length === 0) return;
  fs.writeFileSync(files[0], mergeConfig(read(files[0]), Object.fromEntries(valid.map(({ id }) => [id, changes[id]]))));
  // No GBA, o arquivo geral do FullDex vale mais para algumas delas.
  const shared = valid.filter(option => option.host).map(option => [option.host, option.id === 'scaling' ? String(Number(changes.scaling === 'smooth')) : changes[option.id]]);
  if (shared.length > 0) fs.writeFileSync(files[1], mergeConfig(read(files[1]), Object.fromEntries(shared)));
}

/** Trapaças do jogo: { id, line (como o FullDex a guarda), buttons (os que ativam, se for preciso apertar algo) }. */
function cheatList({ engine, gameId, rom }) {
  if (engine === 'gba') return ['emerald', 'firered', 'leafgreen'].includes(gameId) ? Object.entries(GBA_CHEATS).map(([id, line]) => ({ id, line, buttons: id === 'walls' ? 'B' : null })) : [];
  if (engine !== 'ds') return [];
  return (DS_CHEATS[readGameCode(rom)] ?? []).map(([name, note]) => ({ id: DS_CHEAT_IDS[name], line: `fulldex:${name}`, buttons: note.replace(/^Buttons?: |\.$/g, '') || null })).filter(cheat => cheat.id);
}
const cheatFile = ({ engine, gameId, rom, saves }) => path.join(saves, 'cheats', `${engine === 'gba' ? gameId : readGameCode(rom)}-on.txt`);

function readCheats(game) {
  const active = new Set(read(cheatFile(game)).split(/\r?\n/));
  return cheatList(game).map(({ id, line, buttons }) => ({ id, buttons, on: active.has(line) }));
}

function writeCheats(game, active) {
  const list = cheatList(game);
  if (list.length === 0) return;
  const file = cheatFile(game);
  // Linhas que não são nossas (códigos que a pessoa adicionou) ficam como estão.
  const others = read(file).split(/\r?\n/).filter(line => line && !list.some(cheat => cheat.line === line));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, [...others, ...list.filter(cheat => active.includes(cheat.id)).map(cheat => cheat.line), ''].join('\n'));
}

// O volume é da ponte, para mudar na hora e ser o mesmo em todos os jogos do FullDex.
const volumeFile = saves => path.join(saves, 'launcher-options.json');
const writeVolume = ({ saves }, volume) => fs.writeFileSync(volumeFile(saves), JSON.stringify({ volume }));
const isVolume = value => Number.isFinite(value) && value >= 0 && value <= 100;

/** Volume escolhido (na primeira vez, o do FullDex). O do FullDex fica no máximo, para não valerem os dois juntos. */
function readVolume({ engine, saves, folder }) {
  let volume = null;
  try { const saved = JSON.parse(read(volumeFile(saves))).volume; if (isVolume(saved)) volume = saved; } catch { /* ainda não existe */ }
  if (engine === '3ds') return volume ?? 100;
  const file = engine === 'gba' ? path.join(folder, 'settings.cfg') : path.join(saves, 'ssrecomp.cfg');
  const own = Number(readConfig(file).get('volume') ?? NaN);
  if (volume === null) {
    volume = isVolume(own) ? own : 100;
    writeVolume({ saves }, volume);
  }
  if (own !== 100) fs.writeFileSync(file, mergeConfig(read(file), { volume: '100' }));
  return volume;
}

module.exports = { readOptions, writeOptions, readCheats, writeCheats, readVolume, writeVolume };
