// O que o menu do launcher muda nos jogos de Switch: opções do larecomp.ini, que cada programa relê na hora (ordem
// "reload" da ponte), menos as que têm um aviso (note).
const fs = require('node:fs');

/**
 * Opção: { id (a chave no arquivo), page, values, labels, note (quando passa a valer, se não for na hora) }. O primeiro valor é o padrão quando o arquivo não traz a chave,
 * a não ser que haja fallback. labels: nome de cada valor, um texto "lvl_…" do i18n ou o próprio texto a mostrar.
 */
const choice = (page, id, pairs, extra = {}) => ({ id, page, values: Object.keys(pairs).map(key => key.replace(/^=/, '')), labels: Object.values(pairs), ...extra });
const toggle = (page, id, extra = {}) => ({ id, page, values: ['0', '1'], labels: ['lvl_off', 'lvl_on'], ...extra });
const percents = (page, id, list, extra = {}) => ({ id, page, values: list.map(value => (value / 100).toFixed(2)), labels: list.map(value => `${value}%`), fallback: '1.00', ...extra });
const steps = (from, to, step) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, index) => from + index * step);
const next = { note: 'optNextStart' };
/** O programa monta esses arquivos na abertura seguinte e só os usa na outra. */
const prepared = { note: 'optPrepares' };

// As chaves começam por "=" para o JavaScript não reordenar as que são números.
const LEVELS = { '=0': 'lvl_off', '=1': 'lvl_low', '=2': 'lvl_medium', '=3': 'lvl_high' };
const TIMES = { '=1': 'lvl_game', '=2': '2×', '=3': '3×', '=4': '4×' };
const resolution = (...more) => choice('graphics', 'resolution', { '=25%': '25%', '=50%': '50%', '=75%': '75%', match: 'lvl_screen', dynamic: 'lvl_dynamic', '=1x': '1×', ...Object.fromEntries(more.map(value => [`=${value}x`, `${value}×`])) }, { fallback: 'match' });

/** Legends: Z-A, Scarlet e Violet têm a mesma base. */
const shared = [
  resolution('1.5', '2', '3', '4'),
  choice('graphics', 'fps60', { '=0': '30 fps', '=1': '60 fps' }),
  choice('graphics', 'fps60_lock', { '=0': 'lvl_on', '=1': 'lvl_off' }),
  choice('graphics', 'sharpening', { auto: 'optAuto', off: 'lvl_off', low: 'lvl_low', medium: 'lvl_medium', high: 'lvl_high' }),
  choice('graphics', 'antialias', { smaa: 'SMAA', off: 'lvl_off' }),
  choice('graphics', 'aniso16', { '=0': 'lvl_game', '=1': 'lvl_high' }),
  choice('graphics', 'shadow_resolution', TIMES, next),
  choice('graphics', 'shadow_sharpness', TIMES),
  choice('graphics', 'ambient_occlusion', LEVELS),
  choice('graphics', 'indirect_light', LEVELS),
  toggle('graphics', 'water_reflections'),
  toggle('graphics', 'water_depth'),
  toggle('graphics', 'water_caustics'),
  toggle('graphics', 'water_vivid'),
  choice('video', 'aspect', { unlocked: 'lvl_fill', original: '16:9' }),
  choice('video', 'present_mode', { mailbox: 'lvl_standard', fifo: 'lvl_smooth' }),
  toggle('video', 'hdr'),
  toggle('video', 'movie_audio', { fallback: '1' }),
  toggle('video', 'reverb', { fallback: '1' }),
  toggle('video', 'show_fps'),
  choice('gameplay', 'language', { auto: 'optAuto', 'en-US': 'English', es: 'Español', fr: 'Français', de: 'Deutsch', it: 'Italiano', ja: '日本語', ko: '한국어', 'zh-Hans': '简体中文', 'zh-Hant': '繁體中文' }, next),
  toggle('controls', 'rumble', { fallback: '1' }),
  choice('controls', 'rumble_strength', { '=25': '25%', '=50': '50%', '=75': '75%', '=100': '100%' }, { fallback: '100' }),
  toggle('controls', 'battle_abxy_position'),
  toggle('controls', 'xbox_attack_layout', next),
  choice('controls', 'prompts', { auto: 'optAuto', xbox: 'Xbox', playstation: 'PlayStation', nintendo: 'Nintendo', keyboard: 'lvl_keyboard' }, next),
  choice('controls', 'mouse_camera', { captured: 'lvl_always', hold: 'lvl_hold', off: 'lvl_off' }),
  percents('controls', 'mouse_sens', [25, 50, 75, 100, 125, 150, 200, 300]),
];

const ZA = [
  ...shared,
  choice('graphics', 'upscaler', { fsr1: 'AMD FSR 1', bilinear: 'lvl_simple' }),
  choice('graphics', 'temporal_aa', { game: 'lvl_game', fsr2: 'AMD FSR 2', fsr3: 'AMD FSR 3' }),
  choice('graphics', 'draw_distance', { '=100': 'lvl_game', '=150': '1.5×', '=200': '2×', '=300': '3×' }, prepared),
  toggle('graphics', 'full_detail_models', prepared),
  toggle('graphics', 'smooth_anim', { fallback: '1' }),
  { id: 'hud_width', page: 'video', values: steps(0, 100, 10).map(String), labels: steps(0, 100, 10).map(value => (value ? `${value}%` : 'lvl_off')) },
  toggle('gameplay', 'frame_dt', { fallback: '1' }),
  { id: 'lstick_deadzone', page: 'controls', values: steps(0, 30, 5).map(String), labels: steps(0, 30, 5).map(value => `${value}%`), fallback: '10' },
];

const PALDEA = [
  ...shared,
  choice('graphics', 'upscaler', { fsr1: 'AMD FSR 1', bilinear: 'lvl_simple', xess: 'Intel XeSS' }),
  choice('graphics', 'temporal_aa', { game: 'lvl_game', fsr2: 'AMD FSR 2' }),
  choice('graphics', 'world_detail', TIMES, next),
  choice('graphics', 'npc_shown', { '=0': 'lvl_game', '=24': '24', '=48': '48', '=64': '64' }),
  choice('graphics', 'npc_detail', { '=1': 'lvl_game', '=2': '2×', '=4': '4×', '=6': '6×' }),
  choice('graphics', 'pokemon_detail', { '=1': 'lvl_game', '=2': '2×', '=4': '4×', '=6': '6×' }),
  choice('graphics', 'anim_distance', { '=1': 'lvl_game', '=2': '2×', '=4': '4×', '=8': '8×' }),
  choice('graphics', 'people_anim_distance', { '=1': 'lvl_game', '=2': '2×', '=4': '4×', '=8': '8×' }),
  choice('graphics', 'bloom', { '=100': 'lvl_game', '=75': '75%', '=50': '50%', '=25': '25%', '=0': 'lvl_off' }),
  choice('graphics', 'distance_blur', { '=1': 'lvl_game', '=2': 'lvl_low', '=-1': 'lvl_off' }),
  toggle('gameplay', 'sv_iv_judge'),
  choice('gameplay', 'units', { auto: 'optAuto', metric: 'lvl_metric', imperial: 'lvl_imperial' }),
  percents('controls', 'stick_deadzone', steps(0, 30, 5), { fallback: '0.10' }),
];

/** Let's Go, Sword e Shield. */
const color = ['brightness', 'contrast', 'saturation'].map(id => percents('video', id, steps(50, 150, 10)));
const older = [
  resolution('2', '3', '4'),
  choice('graphics', 'ssao_level', LEVELS, { fallback: '3' }),
  ...color,
  toggle('video', 'movie_audio', { fallback: '1' }),
  toggle('video', 'reverb', { fallback: '1' }),
  toggle('video', 'show_fps'),
  toggle('gameplay', 'wild_battle', next),
  toggle('gameplay', 'skip_controller', next),
  toggle('controls', 'dpad_move'),
  percents('controls', 'stick_deadzone', steps(0, 30, 5), { fallback: '0.10' }),
];
const LETS_GO = [
  ...older.map(option => (option.id === 'ssao_level' ? choice('graphics', 'ssao_level', { ...LEVELS, '=4': 'Ultra' }, { fallback: '3' }) : option)),
  choice('graphics', 'fps', { '=30': '30 fps', '=60': '60 fps', '=120': '120 fps' }),
  choice('graphics', 'aa', { smaa: 'SMAA', off: 'lvl_off', taa: 'TAA', fsr3: 'AMD FSR 3.1' }),
  choice('graphics', 'fsr3_preset', { quality: 'lvl_quality', native: 'lvl_native', balanced: 'lvl_balanced', performance: 'lvl_performance', ultra: 'lvl_ultra_performance' }),
  choice('graphics', 'frame_gen', { '=0': 'lvl_off', auto: 'optAuto', '=2': '2×', '=3': '3×', '=4': '4×' }),
  choice('graphics', 'gi_level', LEVELS, { fallback: '3' }),
  choice('graphics', 'shadow_filter', { smooth: 'lvl_smooth', bilinear: 'lvl_simple', game: 'lvl_game' }),
];
const GALAR = [
  ...older,
  choice('graphics', 'fps', { '=30': '30 fps', '=60': '60 fps' }, next),
  choice('graphics', 'aa', { smaa: 'SMAA', off: 'lvl_off', taa: 'TAA' }),
  choice('graphics', 'aniso', { '=0': 'lvl_game', '=2': '2×', '=4': '4×', '=8': '8×', '=16': '16×' }, next),
  choice('graphics', 'shadow_res', { '=1': 'lvl_game', '=2': '2×', '=4': '4×' }),
  choice('controls', 'mouse_cam', { '=1': 'lvl_hold', '=2': 'lvl_always', '=0': 'lvl_off' }),
];

const HISUI = [
  choice('graphics', 'render_height', { '=0': 'optAuto', '=540': '540p', '=720': '720p', '=1080': '1080p', '=1440': '1440p', '=2160': '2160p' }, next),
  choice('graphics', 'fps', { '=30': '30 fps', '=45': '45 fps', '=60': '60 fps' }),
  toggle('graphics', 'smaa', { fallback: '1' }),
  choice('graphics', 'sharpening', LEVELS),
  choice('graphics', 'shadows', { '=0': 'lvl_game', '=1': 'lvl_high', '=2': 'Ultra' }, next),
  toggle('graphics', 'shadow_smoothing', next),
  choice('graphics', 'detail_distance', { '=0': 'lvl_game', '=1': 'lvl_high', '=2': 'lvl_very_high', '=3': 'lvl_max' }),
  choice('graphics', 'shader_loading', { wait: 'lvl_wait', nowait: 'lvl_no_wait' }),
  choice('video', 'aspect_ratio', { '=16:9': '16:9', fill: 'lvl_fill' }),
  toggle('video', 'movie_audio', { fallback: '1' }),
  toggle('video', 'reverb', { fallback: '1' }),
  toggle('video', 'show_fps'),
  choice('gameplay', 'frame_timing', { real_time: 'lvl_on', fixed: 'lvl_off' }),
  toggle('gameplay', 'skip_logo', next),
  percents('controls', 'rumble_strength', [0, 25, 50, 75, 100]),
  choice('controls', 'button_prompts', { auto: 'optAuto', xbox: 'Xbox', playstation: 'PlayStation', switch: 'Nintendo', keyboard: 'lvl_keyboard' }),
  toggle('controls', 'mouse_camera'),
  toggle('controls', 'mouse_invert_x'),
  toggle('controls', 'mouse_invert_y'),
  toggle('controls', 'dpad_move'),
  percents('controls', 'stick_deadzone', steps(0, 30, 5), { fallback: '0.10' }),
];

const OPTIONS = { zarecomp: ZA, pokev: PALDEA, letsgo: LETS_GO, swsh: GALAR, plarecomp: HISUI };
const PAGES = ['graphics', 'video', 'gameplay', 'controls'];

const read = file => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '');

/** Troca opções do larecomp.ini sem mexer nas outras. */
function setOptions(text, options) {
  return Object.entries(options).reduce((current, [key, value]) => {
    const line = new RegExp(`^[ \\t]*${key}[ \\t]*=.*$`, 'm');
    return line.test(current) ? current.replace(line, `${key} = ${value}`) : `${current}${current && !current.endsWith('\n') ? '\n' : ''}${key} = ${value}\n`;
  }, text);
}

const valueIn = (text, key) => new RegExp(`^[ \\t]*${key}[ \\t]*=[ \\t]*(.*?)[ \\t]*$`, 'm').exec(text.replaceAll('\r', ''))?.[1];
/** O arquivo pode trazer "1.000" onde a lista tem "1.00". */
const same = (one, other) => one === other || (one !== '' && other !== '' && Number(one) === Number(other));

/** Opções do motor com o valor de agora. Um valor que o launcher não oferece (escolhido no menu do programa) aparece como está. */
function readOptions({ engine, settings }) {
  const text = read(settings);
  return [...OPTIONS[engine]].sort((one, other) => PAGES.indexOf(one.page) - PAGES.indexOf(other.page)).map(({ id, page, values, labels, note, fallback }) => {
    const current = valueIn(text, id);
    const known = current === undefined || current === '' ? fallback ?? values[0] : values.find(value => same(value, current));
    return known !== undefined ? { id, page, values, labels, note, value: known }
      : { id, page, values: [...values, current], labels: [...labels, current], note, value: current };
  });
}

/** Grava as mudanças ({ id: valor }) que o motor aceita. */
function writeOptions({ engine, settings }, changes) {
  const valid = OPTIONS[engine].filter(({ id, values }) => values.includes(changes[id]));
  if (valid.length === 0) return;
  const known = Object.fromEntries(valid.map(({ id }) => [id, changes[id]]));
  // Em Scarlet e Violet, o detalhe do mundo é dividido em partes, e a opção geral só vale para versões antigas.
  if (known.world_detail) for (const part of ['far_objects', 'land', 'models', 'trees', 'buildings']) known[`world_detail_${part}`] = known.world_detail;
  fs.writeFileSync(settings, setOptions(read(settings), known));
}

/** Volume de 0 a 100. O programa vai até 200%, mas o launcher usa a mesma faixa em todos os jogos. */
function readVolume({ settings }) {
  const volume = Number(valueIn(read(settings), 'volume') ?? 1);
  return Math.round(Math.min(1, Math.max(0, Number.isFinite(volume) ? volume : 1)) * 100);
}
const writeVolume = ({ settings }, volume) => fs.writeFileSync(settings, setOptions(read(settings), { volume: (volume / 100).toFixed(2) }));

module.exports = { OPTIONS, setOptions, readOptions, writeOptions, readVolume, writeVolume };
