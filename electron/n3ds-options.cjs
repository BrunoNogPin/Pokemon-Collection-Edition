// O que o menu do launcher muda nos jogos de 3DS. O programa guarda a tela e os controles em config/settings.toml e o
// que é do jogo em data/settings.toml; ele só lê os dois ao abrir, então as mudanças valem quando o jogo reabre.
const path = require('node:path');
const fs = require('node:fs');
const sharp = require('./sharp-textures.cjs');
const { N3DS_FORK } = require('./forks.cjs');

const SCREEN = 'config/settings.toml';
const GAME = 'data/settings.toml';
const HACKS = ['quick_checks', 'half_precision', 'plain_math', 'tile_copies', 'gpu_clears', 'gpu_arrays', 'trust_meshes', 'trust_textures', 'small_cache', 'cull'];

/** Opção: { id, page, values, labels, key e table (onde está no arquivo), text (valor entre aspas), games; get e set, se não fica nesses arquivos }. O padrão é o primeiro valor ou fallback. */
const choice = (page, id, pairs, extra = {}) => ({ id, page, file: SCREEN, key: id, values: Object.keys(pairs).map(key => key.replace(/^=/, '')), labels: Object.values(pairs), ...extra });
const words = (page, id, pairs, extra = {}) => choice(page, id, pairs, { text: true, ...extra });
const toggle = (page, id, on, extra = {}) => choice(page, id, on ? { true: 'lvl_on', false: 'lvl_off' } : { false: 'lvl_off', true: 'lvl_on' }, extra);
const ofGame = (key, extra = {}) => ({ file: GAME, table: 'options', key, ...extra });
const XY = ['x', 'y'];
const ORAS = ['omega-ruby', 'alpha-sapphire'];
const ULTRA = ['ultra-sun', 'ultra-moon'];
const OWN_BATTLE = 'usumfix_off.txt'; // com este arquivo na pasta, a peça das telas não redesenha nada: ficam a batalha e os menus do programa
const GAME_PIECES = 'usumfix_pieces.txt'; // com este, menus e batalha são montados com as peças do jogo, e não com as nossas
const SAVE_BESIDE = 'usumfix_save_off.txt'; // com este, a tela de salvar volta a ficar ao lado do jogo encolhido
// O contorno dos jogos de Alola na batalha é desenhado de outro jeito, que o programa não conhece: só tirava o do mundo.
const BATTLE_OUTLINE = 'a9ec3967b2e970f1';
const ALOLA_TITLES = { 'ultra-sun': '00040000001B5000', 'ultra-moon': '00040000001B5100', sun: '0004000000164800', moon: '0004000000175E00' };
const AI_MODEL = 'models/textures.txa'; // não vem com o programa; sem ele, "IA" não faz nada
const DIRECTIONS = 'data/launcher-direcional.txt'; // quem escolheu o direcional: o launcher ('auto') ou a pessoa
const has = (folder, name) => fs.existsSync(path.join(folder, name));
/** A nossa peça das telas está ao lado do FullDex (engines/fulldex/<versão>/3ds/<título>)? A do programa só redesenha os jogos Ultra; a nossa, nos outros, não desenha com Vulkan. */
const hasOwnScreens = (gameId, folder) => ULTRA.includes(gameId) || (has(folder, path.join('..', '..', N3DS_FORK)) && !/^graphics[ \t]*=[ \t]*"Vulkan"/m.test(read(path.join(folder, SCREEN))));
const lookOf = folder => (has(folder, OWN_BATTLE) ? 'original' : has(folder, GAME_PIECES) ? 'pieces' : 'own');
function redesign(folder, look) {
  for (const [file, wanted] of [[OWN_BATTLE, 'original'], [GAME_PIECES, 'pieces']]) {
    if (look === wanted) fs.writeFileSync(path.join(folder, file), '');
    else fs.rmSync(path.join(folder, file), { force: true });
  }
  if (look !== 'original') return;
  const target = path.join(folder, SCREEN); // o desenho novo tinha pedido a tela de baixo inteira
  if (fs.existsSync(target)) fs.writeFileSync(target, setToml(read(target), 'battle_buttons', 'true'));
}

/** O que o programa deixa de desenhar com o contorno desligado (drops_when_off) passa a incluir o da batalha. */
function dropBattleOutline(gameId, folder) {
  const profile = path.join(folder, 'titles', ALOLA_TITLES[gameId], 'profile.toml');
  const text = read(profile);
  if (text.includes(BATTLE_OUTLINE)) return;
  const next = text.replace(/^(drops_when_off[ \t]*=[ \t]*\[[^\]\r\n]*?)[ \t]*\]/m, `$1, "${BATTLE_OUTLINE}"]`);
  if (next !== text) fs.writeFileSync(profile, next);
}

const OPTIONS = [
  choice('graphics', 'resolution', { '=1': '240p', '=2': '480p', '=3': '720p', '=4.5': '1080p', '=6': '1440p', '=9': '4K' }, { fallback: '4.5' }),
  choice('graphics', 'interpolate_to', { '=60': 'lvl_on', '=30': 'lvl_off' }),
  toggle('graphics', 'n3_outlines', true, ofGame('Outlines')),
  toggle('graphics', 'n3_battle_shading', false, ofGame('Battle shading', { games: ORAS })),
  toggle('graphics', 'sharp_menus', false, { get: folder => sharp.isOn(folder), set: sharp.turn, note: 'sharpMenusNote' }),
  words('graphics', 'upscale', { Off: 'lvl_off', Ai: 'lvl_ai' }),
  toggle('graphics', 'hd_textures', true),
  toggle('graphics', 'smooth', false),
  words('video', 'layout', { Merged: 'lvl_one_screen', SideBySide: 'lvl_side_by_side', TopOnly: 'lvl_top_only', BigBeside: 'lvl_big_beside', BigTop: 'lvl_big_top', Original: 'lvl_stacked' }),
  toggle('video', 'swapped', false),
  words('video', 'aspect', { SixteenNine: '16:9', Fill: 'lvl_fill', SixteenTen: '16:10', FourThree: '4:3', Original: 'lvl_console', Integer: 'lvl_exact', Stretch: 'lvl_stretch' }),
  choice('video', 'battle_buttons', { true: 'lvl_buttons_only', false: 'lvl_whole_screen' }, { games: [...XY, ...ORAS], when: (gameId, folder) => !hasOwnScreens(gameId, folder) || lookOf(folder) === 'original' }),
  choice('video', 'n3_battle_look', { own: 'lvl_look_own', pieces: 'lvl_look_pieces', original: 'lvl_look_original' }, { when: hasOwnScreens, get: lookOf, set: redesign, note: 'gameLookNote' }),
  toggle('video', 'n3_save_over', true, { games: ULTRA, get: folder => !has(folder, SAVE_BESIDE), set: (folder, value) => (value === 'true' ? fs.rmSync(path.join(folder, SAVE_BESIDE), { force: true }) : fs.writeFileSync(path.join(folder, SAVE_BESIDE), '')) }),
  choice('video', 'battle_size', Object.fromEntries([50, 60, 70, 75, 80, 90, 100, 110, 125, 150, 175, 200].map(size => [`=${size}`, `${size}%`])), { fallback: '100' }),
  toggle('video', 'menu_layouts', true),
  toggle('video', 'amie_stacked', true),
  choice('video', 'n3_bottom_rate', { false: '15 fps', true: '30 fps' }, ofGame('Bottom screen in battle')),
  toggle('video', 'companion_party', true, { games: XY }),
  toggle('video', 'companion_map', true, { games: XY }),
  toggle('video', 'show_clock', false),
  toggle('video', 'show_fps', false),
  choice('gameplay', 'n3_language', { '=1': 'English', '=5': 'Español', '=2': 'Français', '=3': 'Deutsch', '=4': 'Italiano', '=0': '日本語', '=7': '한국어' }, { file: GAME, key: 'language' }),
  choice('gameplay', 'n3_region', { '=2': 'lvl_europe', '=1': 'lvl_americas', '=0': 'lvl_japan', '=3': 'lvl_australia', '=5': 'lvl_korea' }, { file: GAME, key: 'region' }),
  toggle('gameplay', 'n3_free_camera', true, ofGame('Free camera', { games: XY })),
  toggle('gameplay', 'nav_in_search', true),
  choice('gameplay', 'zr_toggle', { false: 'lvl_hold_down', true: 'lvl_press_once' }),
  words('controls', 'left_stick', { CirclePad: 'lvl_circle_pad', Dpad: 'lvl_dpad' }),
  words('controls', 'dpad', { Dpad: 'lvl_dpad', CirclePad: 'lvl_circle_pad', Touch: 'lvl_touch_cursor' }),
  words('controls', 'touch_speed', { Slow: 'lvl_low', Normal: 'lvl_medium', Fast: 'lvl_high' }, { fallback: 'Normal' }),
  toggle('controls', 'reverse_tilt_x', false),
  toggle('controls', 'reverse_tilt_y', false),
  toggle('controls', 'soft_reset', true),
  words('advanced', 'graphics', { Auto: 'optAuto', Vulkan: 'Vulkan', OpenGl: 'OpenGL' }),
  words('advanced', 'rotation', { Auto: 'optAuto', Clockwise: 'lvl_clockwise', CounterClockwise: 'lvl_counter_clockwise' }),
  // "default" tira a linha: vale o que o programa escolheu para este jogo.
  choice('advanced', 'n3_hacks', { default: 'lvl_game', false: 'lvl_off' }, { file: GAME, keys: HACKS }),
  choice('advanced', 'skip_bottom', { default: 'lvl_game', false: 'lvl_off' }, { file: GAME }),
  choice('advanced', 'frame_skip', { default: 'lvl_game', '=0': 'lvl_off', '=1': '1', '=2': '2', '=3': '3' }, { file: GAME }),
];

const escaped = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const lineOf = key => new RegExp(`^[ \\t]*"?${escaped(key)}"?[ \\t]*=[ \\t]*(.*?)[ \\t]*$`);

/** Linhas de uma tabela do arquivo (sem nome, as do começo): [início, fim). */
function range(lines, table) {
  const start = table ? lines.findIndex(line => line.trim() === `[${table}]`) : -1;
  if (table && start < 0) return null;
  const end = lines.findIndex((line, index) => index > start && line.trim().startsWith('['));
  return [start + 1, end < 0 ? lines.length : end];
}

function readToml(text, key, table) {
  const lines = text.split(/\r?\n/);
  const place = range(lines, table);
  const line = place && lines.slice(...place).find(item => lineOf(key).test(item));
  return line === undefined || line === null ? undefined : lineOf(key).exec(line)[1].replace(/^"(.*)"$/, '$1');
}

/** Troca (ou tira, com undefined) um valor sem mexer no resto do arquivo. */
function setToml(text, key, value, table) {
  const lines = text.split(/\r?\n/);
  if (table && !range(lines, table)) { if (value === undefined) return text; lines.push(`[${table}]`); }
  const [start, end] = range(lines, table);
  const at = lines.findIndex((line, index) => index >= start && index < end && lineOf(key).test(line));
  const line = `${/^\w+$/.test(key) ? key : `"${key}"`} = ${value}`;
  if (at >= 0) lines.splice(at, 1, ...(value === undefined ? [] : [line]));
  else if (value !== undefined) lines.splice(start, 0, line);
  return lines.join('\n');
}

const read = file => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '');
const optionsOf = (gameId, folder) => OPTIONS.filter(option => (!option.games || option.games.includes(gameId)) && (!option.when || option.when(gameId, folder)) && (option.id !== 'upscale' || has(folder, AI_MODEL)));
const same = (one, other) => one === other || (one !== '' && Number(one) === Number(other));

function readOptions({ gameId, folder }) {
  const texts = { [SCREEN]: read(path.join(folder, SCREEN)), [GAME]: read(path.join(folder, GAME)) };
  return optionsOf(gameId, folder).map(({ id, page, values, labels, file, key, keys, table, fallback, get, note }) => {
    const current = get ? String(get(folder)) : readToml(texts[file], keys?.[0] ?? key, table);
    return { id, page, values, labels, note, value: values.find(value => current !== undefined && same(value, current)) ?? fallback ?? values[0] };
  });
}

function writeOptions({ gameId, folder }, changes) {
  for (const { id, values, file, key, keys, table, text, set } of optionsOf(gameId, folder)) {
    const value = changes[id];
    if (!values.includes(value)) continue;
    if (set) { set(folder, value); continue; }
    if (id === 'dpad') { fs.mkdirSync(path.join(folder, 'data'), { recursive: true }); fs.writeFileSync(path.join(folder, DIRECTIONS), 'pessoa'); }
    const target = path.join(folder, file);
    const written = value === 'default' ? undefined : text ? `"${value}"` : value;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, (keys ?? [key]).reduce((current, name) => setToml(current, name, written, table), read(target)));
  }
}

/**
 * O que o launcher acerta antes de cada abertura: o estilo de controle de que a ponte parte, o aumento de imagem que trava
 * o jogo e, nos jogos de Alola sem controle, as setas do teclado, que chamariam a Poké Montaria em vez de andar.
 */
function applyLaunch({ gameId, folder }, { pad }) {
  const target = path.join(folder, SCREEN), directions = path.join(folder, DIRECTIONS);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  let text = setToml(read(target), 'buttons', '"Nintendo"'); // a partir dele, a ponte põe os botões e as teclas da pessoa
  // O "Smooth" do programa enche a memória da placa de vídeo em segundos (mais de 100 MB por segundo) e o jogo trava.
  const upscale = readToml(text, 'upscale');
  if (upscale === 'Smooth' || (upscale === 'Ai' && !has(folder, AI_MODEL))) text = setToml(text, 'upscale', '"Off"');
  if (sharp.isOn(folder)) text = setToml(text, 'hd_textures', 'true');
  if (gameId in ALOLA_TITLES) {
    dropBattleOutline(gameId, folder);
    const chosen = read(directions), arrows = readToml(text, 'dpad') ?? 'Dpad';
    if (!pad && chosen === '' && arrows === 'Dpad') {
      text = setToml(text, 'dpad', '"CirclePad"');
      fs.mkdirSync(path.dirname(directions), { recursive: true });
      fs.writeFileSync(directions, 'auto');
    } else if (pad && chosen === 'auto') {
      text = setToml(text, 'dpad', '"Dpad"');
      fs.rmSync(directions);
    }
  }
  fs.writeFileSync(target, text);
}

module.exports = { OPTIONS, readToml, setToml, readOptions, writeOptions, applyLaunch };
