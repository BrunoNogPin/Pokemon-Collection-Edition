// O que o menu do launcher muda nos jogos do FullDex: configurações, trapaças e volume. O FullDex só lê esses
// arquivos ao abrir, então as mudanças valem quando o jogo reabre (no mesmo ponto) ao fechar o menu.
const path = require('node:path');
const fs = require('node:fs');
const { mergeConfig } = require('./fulldex-config.cjs');
const { readGameCode } = require('./roms.cjs');
const n3ds = require('./n3ds-options.cjs');
const { WIDE_GAMES, dsProgramIn } = require('./forks.cjs');
const DS_CHEATS = require('../src/data/fulldex-cheats.json');

const ON_OFF = ['0', '1'];
const SPEEDS = ['1', '2', '3', '4'];
const LOUDNESS = ['100', '90', '80', '70', '60', '50', '40', '30', '20', '10', '0'];
/** Configuração do FullDex: chave, página do menu, valores (o primeiro é o padrão) e jogos em que existe. ours: só no nosso FullDex. */
const SINNOH_JOHTO = ['diamond', 'pearl', 'platinum', 'heartgold', 'soulsilver'];
const UNOVA = ['black', 'white', 'black2', 'white2'];
const DS_OPTIONS = [
  { id: 'view', page: 'video', values: ['merged', 'hybrid', 'side', 'vertical', 'top', 'bottom'] },
  { id: 'large_screen', page: 'video', values: ['auto', 'top', 'bottom'] },
  { id: 'aspect', page: 'video', values: ['auto', '16:9', '16:10', '3:2', '4:3'] },
  { id: 'wide', page: 'video', values: ['1', '0'] },
  { id: 'wide_map', page: 'video', values: ['1', '0'], games: UNOVA },
  { id: 'wide_lines', page: 'video', values: ['1080', '192', '288', '384', '540', '720', '1440', '2160'] },
  { id: 'fps60', page: 'video', values: ['1', '0'] },
  { id: 'busy_detail', page: 'video', values: ON_OFF },
  { id: 'smooth', page: 'video', values: ON_OFF },
  { id: 'screen_filter', page: 'video', values: ['0', '1', '2'] },
  { id: 'battle_buttons', page: 'video', values: ['strip', 'sunmoon', 'panel', 'corner', 'classic'], games: UNOVA },
  { id: 'battle_buttons', page: 'video', values: ['strip', 'sunmoon'], games: SINNOH_JOHTO },
  { id: 'menu_fill', page: 'video', values: ['1', '0'], ours: true },
  { id: 'touch_panel', page: 'video', values: ON_OFF, ours: true, games: ['diamond', 'pearl', 'platinum', ...UNOVA] },
  { id: 'zoom_level', page: 'video', values: ['0', '3', '5'] },
  { id: 'zoom_text', page: 'video', values: ['1', '0'] },
  { id: 'battle_zoom', page: 'video', values: ['0', '1', '2'], games: UNOVA },
  { id: 'party_hud', page: 'video', values: ON_OFF },
  { id: 'map_hud', page: 'video', values: ON_OFF },
  { id: 'status_bar', page: 'video', values: ON_OFF },
  { id: 'show_fps', page: 'video', values: ON_OFF },
  { id: 'music', page: 'video', values: LOUDNESS },
  { id: 'effects', page: 'video', values: LOUDNESS },
  { id: 'ff_mute', page: 'video', values: ON_OFF },
  { id: 'fast_speed', page: 'gameplay', values: ['4', '5', '6', '7', '8', '2', '3'] },
  { id: 'fast_button', page: 'gameplay', values: ['hold', 'toggle'] },
  { id: 'smart_fast', page: 'gameplay', values: ON_OFF },
  { id: 'turbo_a', page: 'gameplay', values: ON_OFF },
  { id: 'slow_divisor', page: 'gameplay', values: ['1', '2', '4'] },
  { id: 'exp_all', page: 'gameplay', values: ON_OFF },
  { id: 'perfect_ivs', page: 'gameplay', values: ON_OFF },
  { id: 'no_evs', page: 'gameplay', values: ON_OFF },
  { id: 'level_cap_warn', page: 'gameplay', values: ON_OFF },
  { id: 'encounters_shown', page: 'gameplay', values: ON_OFF },
  { id: 'hm_anywhere', page: 'gameplay', values: ON_OFF },
  { id: 'both_versions', page: 'gameplay', values: ON_OFF, games: ['heartgold', 'soulsilver', ...UNOVA] },
  { id: 'clock_shift', page: 'gameplay', values: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] },
  { id: 'ff_low_res', page: 'advanced', values: ON_OFF },
  { id: 'busy_fast', page: 'advanced', values: ON_OFF },
  { id: 'wide_gpu', page: 'advanced', values: ['1', '0'] },
  { id: 'ds3d_gpu', page: 'advanced', values: ['1', '0'] },
  { id: 'ff_music_fast', page: 'advanced', values: ON_OFF },
  { id: 'music_through_jingles', page: 'advanced', values: ON_OFF },
  { id: 'music_quiet', page: 'advanced', values: ON_OFF },
];
const GBA_OPTIONS = [
  { id: 'widescreen', page: 'video', values: ['auto', '16:9', '16:10', '3:2', '4:3'], host: 'aspect' },
  { id: 'scaling', page: 'video', values: ['sharp', 'smooth', 'whole'], host: 'smooth' },
  { id: 'hd_filter', page: 'video', values: ON_OFF },
  { id: 'lcd', page: 'video', values: ON_OFF, host: 'gba_lcd' },
  { id: 'colour', page: 'video', values: ON_OFF },
  { id: 'zoom', page: 'video', values: ['1', '0'] },
  { id: 'zoom_text', page: 'video', values: ['1', '0'] },
  { id: 'day_night', page: 'video', values: ON_OFF },
  { id: 'show_fps', page: 'video', values: ON_OFF },
  { id: 'ff_mute', page: 'video', values: ON_OFF, host: 'ff_mute' },
  { id: 'follower', page: 'gameplay', values: ON_OFF },
  { id: 'ff_speed', page: 'gameplay', values: ['3', '4', '8', '2'] },
  { id: 'fast_button', page: 'gameplay', values: ['hold', 'toggle'], host: 'fast_button' },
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

/** Jogos de Game Boy em tela larga: as de GBA que valem neles e as do nosso FullDex (gba/frontend/gb_play.h e gb_look.h). */
const KANTO = ['red', 'blue', 'yellow'];
const gba = id => GBA_OPTIONS.find(option => option.id === id);
const GB_OPTIONS = [
  gba('widescreen'),
  { id: 'fill_sides', page: 'video', values: ['1', '0'] },
  { id: 'gb_zoom', page: 'video', values: ['1', '1.5', '2'] },
  { id: 'full_colour', page: 'video', values: ON_OFF, games: KANTO },
  { ...gba('day_night'), games: KANTO }, // Gold, Silver e Crystal já têm a deles
  ...['scaling', 'hd_filter', 'lcd', 'show_fps', 'ff_mute'].map(gba),
  { ...gba('follower'), games: ['red', 'blue', 'gold', 'silver', 'crystal'] }, // em Yellow, o Pikachu já segue
  { id: 'run_b', page: 'gameplay', values: ON_OFF },
  ...['instant_text', 'reusable_tms', 'ff_speed', 'fast_button'].map(gba),
];
const GB_CHEATS = ['walls', 'money', 'candies', 'balls', 'shiny', 'hp', 'pp', 'noWild', 'eggs', 'badges', 'tms', 'dex', 'fly'];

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
  const list = (engine !== 'gba' ? DS_OPTIONS : WIDE_GAMES.includes(gameId) ? GB_OPTIONS : GBA_OPTIONS).filter(option => (!option.games || option.games.includes(gameId)) && (!option.ours || dsProgramIn(folder)));
  return { list, files: engine === 'gba' ? [path.join(folder, 'gba-settings.ini'), path.join(folder, 'settings.cfg')] : [path.join(saves, 'ssrecomp.cfg')] };
}

/** Configurações deste jogo com o valor de agora. */
function readOptions(game) {
  if (game.engine === '3ds') return n3ds.readOptions(game);
  const { list, files } = optionsFor(game);
  const current = readConfig(files[0]);
  return list.map(({ id, page, values }) => ({ id, page, values, value: values.includes(current.get(id)) ? current.get(id) : values[0] }));
}

/** Grava as mudanças ({ id: valor }); só com o jogo fechado, porque ele regrava estes arquivos ao sair. */
function writeOptions(game, changes) {
  if (game.engine === '3ds') { n3ds.writeOptions(game, changes); return; }
  const { list, files } = optionsFor(game);
  const valid = list.filter(({ id, values }) => values.includes(changes[id]));
  if (valid.length === 0) return;
  // Sem "zoom", o FullDex de DS não afasta a câmera; não vira opção porque o analógico direito já move o toque.
  const needed = game.engine === 'ds' && Number(changes.zoom_level) > 0 ? { zoom: '1' } : {};
  fs.writeFileSync(files[0], mergeConfig(read(files[0]), { ...Object.fromEntries(valid.map(({ id }) => [id, changes[id]])), ...needed }));
  // No GBA, o arquivo geral do FullDex vale mais para algumas delas.
  const shared = valid.filter(option => option.host).map(option => [option.host, option.id === 'scaling' ? String(Number(changes.scaling === 'smooth')) : changes[option.id]]);
  if (shared.length > 0) fs.writeFileSync(files[1], mergeConfig(read(files[1]), Object.fromEntries(shared)));
}

/** Trapaças do jogo: { id, line (como o FullDex a guarda), buttons (os que ativam, se for preciso apertar algo) }. code: o da ROM de DS. */
function cheatsOf(engine, gameId, code) {
  if (engine === 'gba' && WIDE_GAMES.includes(gameId)) {
    return GB_CHEATS.filter(id => !KANTO.includes(gameId) || !['shiny', 'eggs', 'tms'].includes(id)).map(id => ({ id, line: id, buttons: id === 'walls' ? 'B' : null }));
  }
  if (engine === 'gba') return ['emerald', 'firered', 'leafgreen'].includes(gameId) ? Object.entries(GBA_CHEATS).map(([id, line]) => ({ id, line, buttons: id === 'walls' ? 'B' : null })) : [];
  if (engine !== 'ds') return [];
  return (DS_CHEATS[code] ?? []).map(([name, note]) => ({ id: DS_CHEAT_IDS[name], line: `fulldex:${name}`, buttons: note.replace(/^Buttons?: |\.$/g, '') || null })).filter(cheat => cheat.id);
}
const cheatList = ({ engine, gameId, rom }) => cheatsOf(engine, gameId, engine === 'ds' ? readGameCode(rom) : '');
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

module.exports = { cheatsOf, readOptions, writeOptions, readCheats, writeCheats, readVolume, writeVolume };
