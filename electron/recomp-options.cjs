// O que o menu do launcher muda nos jogos de Switch: opções do larecomp.ini, que cada programa relê na hora (ordem
// "reload" da ponte), menos as que têm um aviso (note).
const fs = require('node:fs');
const path = require('node:path');

/**
 * Opção: { id (a chave no arquivo), page, values, labels, note (quando passa a valer, se não for na hora) }. O primeiro valor é o padrão quando o arquivo não traz a chave,
 * a não ser que haja fallback. labels: nome de cada valor, um texto "lvl_…" do i18n ou o próprio texto a mostrar.
 */
const choice = (page, id, pairs, extra = {}) => ({ id, page, values: Object.keys(pairs).map(key => key.replace(/^=/, '')), labels: Object.values(pairs), ...extra });
const toggle = (page, id, extra = {}) => ({ id, page, values: ['0', '1'], labels: ['lvl_off', 'lvl_on'], ...extra });
const percents = (page, id, list, extra = {}) => ({ id, page, values: list.map(value => (value / 100).toFixed(2)), labels: list.map(value => `${value}%`), fallback: '1.00', ...extra });
const steps = (from, to, step) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, index) => from + index * step);
/** Porcentagens guardadas como número inteiro. */
const wholes = (page, id, list, extra = {}) => ({ id, page, values: list.map(String), labels: list.map(value => `${value}%`), ...extra });
/** Números que o programa guarda com casas decimais. */
const numbers = (page, id, list, digits, extra = {}) => ({ id, page, values: list.map(value => value.toFixed(digits)), labels: list.map(value => String(value)), ...extra });
const next = { note: 'optNextStart' };
/** O programa monta esses arquivos na abertura seguinte e só os usa na outra. */
const prepared = { note: 'optPrepares' };

// As chaves começam por "=" para o JavaScript não reordenar as que são números.
const LEVELS = { '=0': 'lvl_off', '=1': 'lvl_low', '=2': 'lvl_medium', '=3': 'lvl_high' };
const TIMES = { '=1': 'lvl_game', '=2': '2×', '=3': '3×', '=4': '4×' };
const resolution = (...more) => choice('graphics', 'resolution', { '=25%': '25%', '=50%': '50%', '=75%': '75%', match: 'lvl_screen', dynamic: 'lvl_dynamic', '=1x': '1×', ...Object.fromEntries(more.map(value => [`=${value}x`, `${value}×`])) }, { fallback: 'match' });

const THREE_WAY = { auto: 'optAuto', on: 'lvl_on', off: 'lvl_off' };
const SWITCH_BUTTONS = { a: 'A', b: 'B', x: 'X', y: 'Y', l: 'L', r: 'R', zl: 'ZL', zr: 'ZR', lstick: 'L3', rstick: 'R3', plus: '+', minus: '−' };
const mouseButton = (id, own) => choice('controls', `bind_mouse_${id}`, { ...SWITCH_BUTTONS, none: 'lvl_none' }, { fallback: own });
/** Só o motor de Let's Go gera quadros; nos outros, quem os desenha é a ponte (shim/framegen.h), que lê este arquivo do launcher. */
const frames = [
  choice('graphics', 'frame_gen', { '=0': 'lvl_off', '=2': '2×' }, { own: true, note: 'optFramesCost' }),
  toggle('graphics', 'frame_fps', { own: true, note: 'optFramesCount' }),
];
const ownFile = settings => path.join(path.dirname(settings), 'launcher.ini');
const experts = (...list) => list.map(option => ({ ...option, page: 'advanced' }));

/** Legends: Z-A, Scarlet e Violet têm a mesma base. */
const shared = [
  resolution('1.5', '2', '3', '4'),
  choice('graphics', 'fps60', { '=0': '30 fps', '=1': '60 fps' }),
  choice('graphics', 'fps60_lock', { '=0': 'lvl_on', '=1': 'lvl_off' }),
  ...frames,
  choice('graphics', 'sharpening', { auto: 'optAuto', off: 'lvl_off', low: 'lvl_low', medium: 'lvl_medium', high: 'lvl_high' }),
  choice('graphics', 'antialias', { smaa: 'SMAA', off: 'lvl_off' }),
  choice('graphics', 'aniso16', { '=0': 'lvl_game', '=1': 'lvl_high' }),
  choice('graphics', 'shadow_resolution', TIMES, next),
  choice('graphics', 'shadow_sharpness', TIMES),
  choice('graphics', 'ambient_occlusion', LEVELS),
  wholes('graphics', 'ambient_occlusion_strength', [25, 50, 75, 100], { fallback: '100' }),
  choice('graphics', 'indirect_light', LEVELS),
  wholes('graphics', 'indirect_light_strength', [50, 100, 150, 200, 300], { fallback: '100' }),
  toggle('graphics', 'water_reflections'),
  choice('graphics', 'water_reflection_method', { '=0': 'lvl_reflect_search', '=1': 'lvl_reflect_picture', '=2': 'lvl_reflect_scene' }),
  toggle('graphics', 'water_depth'),
  toggle('graphics', 'water_caustics'),
  toggle('graphics', 'water_vivid'),
  choice('video', 'aspect', { unlocked: 'lvl_fill', original: '16:9' }),
  choice('video', 'present_mode', { mailbox: 'lvl_standard', fifo: 'lvl_smooth' }),
  toggle('video', 'hdr'),
  choice('video', 'hdr_peak_nits', Object.fromEntries([400, 600, 800, 1000, 1500].map(value => [`=${value}`, `${value} nits`])), { fallback: '600' }),
  choice('video', 'hdr_paper_white_nits', Object.fromEntries([100, 150, 200, 250, 300].map(value => [`=${value}`, `${value} nits`])), { fallback: '200' }),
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
  mouseButton('left', 'zr'), mouseButton('right', 'zl'), mouseButton('middle', 'none'), mouseButton('x1', 'none'), mouseButton('x2', 'none'),
  choice('controls', 'rstick_snap', { '=0': 'lvl_off', '=10': '10°', '=15': '15°', '=20': '20°', '=25': '25°' }),
  toggle('controls', 'background_input'),
  ...experts(
    choice('', 'operation_mode', { auto: 'optAuto', docked: '1080p', handheld: '720p' }, next),
    choice('', 'dynamic_res', { off: 'lvl_off', game: 'lvl_on' }),
    toggle('', 'tex_hd'),
    ...['dynamic_vertex', 'overlap', 'straight_shaders', 'xfb_mirror', 'robust_access', 'texture_prefetch', 'prepare_shaders', 'pages_outside'].map(id => choice('', `gpu_${id}`, THREE_WAY, next)),
  ),
];

const ZA = [
  ...shared,
  choice('graphics', 'upscaler', { fsr1: 'AMD FSR 1', bilinear: 'lvl_simple', dlss: 'NVIDIA DLSS' }),
  choice('graphics', 'dlss_render', { '=67': 'lvl_quality', '=58': 'lvl_balanced', '=50': 'lvl_performance', '=33': 'lvl_ultra_performance' }),
  choice('graphics', 'temporal_aa', { game: 'lvl_game', fsr2: 'AMD FSR 2', fsr3: 'AMD FSR 3', dlaa: 'NVIDIA DLAA' }),
  choice('graphics', 'temporal_aa_render', { '=100': 'lvl_native', '=67': 'lvl_quality', '=59': 'lvl_balanced', '=50': 'lvl_performance' }),
  choice('graphics', 'draw_distance', { '=100': 'lvl_game', '=150': '1.5×', '=200': '2×', '=300': '3×' }, prepared),
  toggle('graphics', 'full_detail_models', prepared),
  toggle('graphics', 'smooth_anim', { fallback: '1' }),
  { id: 'hud_width', page: 'video', values: steps(0, 100, 10).map(String), labels: steps(0, 100, 10).map(value => (value ? `${value}%` : 'lvl_off')) },
  toggle('gameplay', 'frame_dt', { fallback: '1' }),
  toggle('gameplay', 'content_stones', prepared),
  toggle('gameplay', 'content_trade', prepared),
  toggle('gameplay', 'mystery_gift'),
  { id: 'lstick_deadzone', page: 'controls', values: steps(0, 30, 5).map(String), labels: steps(0, 30, 5).map(value => `${value}%`), fallback: '10' },
  wholes('controls', 'lstick_outer', steps(70, 100, 5), { fallback: '90' }),
  wholes('controls', 'rstick_deadzone', steps(0, 30, 5)),
  ...experts(
    choice('', 'graphics_api', { vulkan: 'Vulkan', dx12: 'DirectX 12' }, next),
    choice('', 'tex_hd_cache_mb', { '=0': 'lvl_off', '=256': '256 MB', '=512': '512 MB', '=1024': '1 GB', '=2048': '2 GB' }, { fallback: '512' }),
  ),
];

const PALDEA = [
  ...shared,
  choice('graphics', 'upscaler', { fsr1: 'AMD FSR 1', bilinear: 'lvl_simple', xess: 'Intel XeSS' }),
  choice('graphics', 'xess_quality', { '=5': 'lvl_native', '=4': 'lvl_ultra_quality', '=3': 'lvl_quality', '=2': 'lvl_balanced', '=1': 'lvl_performance', '=0': 'lvl_ultra_performance' }, { fallback: '3' }),
  choice('graphics', 'temporal_aa', { game: 'lvl_game', fsr2: 'AMD FSR 2', dlaa: 'NVIDIA DLAA' }),
  choice('graphics', 'world_detail', TIMES, next),
  choice('graphics', 'npc_shown', { '=0': 'lvl_game', '=24': '24', '=48': '48', '=64': '64' }),
  choice('graphics', 'npc_detail', { '=1': 'lvl_game', '=2': '2×', '=4': '4×', '=6': '6×' }),
  choice('graphics', 'pokemon_detail', { '=1': 'lvl_game', '=2': '2×', '=4': '4×', '=6': '6×' }),
  choice('graphics', 'anim_distance', { '=1': 'lvl_game', '=2': '2×', '=4': '4×', '=8': '8×' }),
  choice('graphics', 'people_anim_distance', { '=1': 'lvl_game', '=2': '2×', '=4': '4×', '=8': '8×' }),
  choice('graphics', 'bloom', { '=100': 'lvl_game', '=75': '75%', '=50': '50%', '=25': '25%', '=0': 'lvl_off' }),
  choice('graphics', 'distance_blur', { '=1': 'lvl_game', '=2': 'lvl_low', '=-1': 'lvl_off' }),
  toggle('gameplay', 'sv_iv_judge'),
  choice('gameplay', 'ff_speed', { '=0': 'lvl_off', '=2': '2×', '=3': '3×' }, { fallback: '2' }),
  choice('gameplay', 'ff_key_toggle', { '=0': 'lvl_hold_down', '=1': 'lvl_press_once' }),
  choice('gameplay', 'bind_pad_ff', { sticks: 'L3 + R3', lstick: 'L3', rstick: 'R3', none: 'lvl_none' }),
  choice('gameplay', 'ff_pad_toggle', { '=0': 'lvl_hold_down', '=1': 'lvl_press_once' }, { fallback: '1' }),
  toggle('gameplay', 'sv_higher_shiny_rate'),
  choice('gameplay', 'sv_shiny_rate', Object.fromEntries([2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 4096].map(value => [`=${value}`, `${value}×`])), { fallback: '64' }),
  toggle('gameplay', 'sv_tera_raid_shiny'),
  toggle('gameplay', 'battle_tower', prepared),
  choice('gameplay', 'battle_tower_mode', { '=0': 'lvl_climb', '=1': 'UU', '=2': 'OU', '=3': 'Ubers', '=4': 'AG' }),
  toggle('gameplay', 'nuzlocke_watermark', { fallback: '1' }),
  choice('gameplay', 'units', { auto: 'optAuto', metric: 'lvl_metric', imperial: 'lvl_imperial' }),
  wholes('controls', 'stick_deadzone', steps(0, 40, 5), { fallback: '15' }),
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
  percents('controls', 'stick_deadzone', steps(0, 30, 5), { fallback: '0.15' }),
  { id: 'mouse_sens', page: 'controls', values: steps(2, 30, 2).map(value => (value / 100).toFixed(3)), labels: steps(2, 30, 2).map(value => `${value * 10}%`), fallback: '0.100' },
  choice('gameplay', 'game_lang', { '=': 'optAuto', 'en-US': 'English', es: 'Español', fr: 'Français', de: 'Deutsch', it: 'Italiano', ja: '日本語', ko: '한국어', 'zh-CN': '简体中文', 'zh-TW': '繁體中文' }, next),
  ...experts(
    toggle('', 'mv_objects', { fallback: '1' }),
    toggle('', 'ui2x', { fallback: '1', ...next }),
    toggle('', 'blur_quality', { fallback: '1' }),
    percents('', 'taa_sharpness', steps(0, 100, 10), { fallback: '0.50' }),
    toggle('', 'render_thread', { fallback: '1', ...next }),
    choice('', 'vertex_read', { auto: 'optAuto', direct: 'lvl_direct', copy: 'lvl_copy' }, next),
  ),
];
const LETS_GO = [
  ...older.map(option => (option.id === 'ssao_level' ? choice('graphics', 'ssao_level', { ...LEVELS, '=4': 'Ultra' }, { fallback: '3' }) : option)),
  choice('graphics', 'fps', { '=30': '30 fps', '=60': '60 fps', '=120': '120 fps' }),
  choice('graphics', 'aa', { smaa: 'SMAA', off: 'lvl_off', taa: 'TAA', fsr3: 'AMD FSR 3.1' }),
  choice('graphics', 'fsr3_preset', { quality: 'lvl_quality', native: 'lvl_native', balanced: 'lvl_balanced', performance: 'lvl_performance', ultra: 'lvl_ultra_performance' }),
  choice('graphics', 'frame_gen', { '=0': 'lvl_off', auto: 'optAuto', '=2': '2×', '=3': '3×', '=4': '4×' }),
  choice('graphics', 'gi_level', LEVELS, { fallback: '3' }),
  choice('graphics', 'shadow_filter', { smooth: 'lvl_smooth', bilinear: 'lvl_simple', game: 'lvl_game' }),
  ...experts(
    choice('', 'fg_method', { rerender: 'lvl_quality', flow: 'lvl_performance' }),
    percents('', 'fsr3_sharpness', steps(0, 100, 10), { fallback: '0.50' }),
    // Com os ajustes à mão ligados, estes números valem no lugar dos níveis de "Sombras nos cantos" e "Luz refletida".
    toggle('', 'fx_custom'),
    numbers('', 'ssao_radius', [40, 80, 120, 160, 200, 240, 300, 400], 0, { fallback: '240' }),
    numbers('', 'ssao_intensity', [0.4, 0.8, 1.2, 1.6, 2, 2.5, 3], 2, { fallback: '1.20' }),
    numbers('', 'ssao_samples', [4, 6, 8, 12, 16, 24, 32], 0, { fallback: '8' }),
    toggle('', 'ssao_temporal', { fallback: '1' }),
    toggle('', 'contact_shadows'),
    numbers('', 'contact_steps', [4, 6, 8, 12, 16, 24, 32], 0, { fallback: '6' }),
    numbers('', 'contact_strength', [0.1, 0.2, 0.35, 0.5, 0.75, 1], 3, { fallback: '0.350' }),
    numbers('', 'contact_length', [20, 50, 100, 150, 200], 0, { fallback: '100' }),
    numbers('', 'contact_thickness', [5, 15, 30, 50, 75, 100], 0, { fallback: '30' }),
    numbers('', 'gi_intensity', [0.5, 1, 1.5, 2, 2.5, 3, 4], 2, { fallback: '2.00' }),
    numbers('', 'gi_radius', [100, 200, 300, 500, 750, 1000], 0, { fallback: '300' }),
    numbers('', 'gi_thickness', [5, 15, 25, 50, 75, 100], 0, { fallback: '25' }),
    numbers('', 'gi_rays', [1, 2, 3, 4, 6, 8], 0, { fallback: '4' }),
    numbers('', 'gi_steps', [4, 6, 8, 12, 16, 24, 32], 0, { fallback: '8' }),
    choice('', 'gi_div', { '=2': '1/2', '=3': '1/3', '=4': '1/4' }),
    toggle('', 'gi_temporal', { fallback: '1' }),
  ),
];
const GALAR = [
  ...older,
  choice('graphics', 'fps', { '=30': '30 fps', '=60': '60 fps' }, next),
  ...frames,
  choice('graphics', 'aa', { smaa: 'SMAA', off: 'lvl_off', taa: 'TAA', dlaa: 'NVIDIA DLAA' }),
  choice('graphics', 'aniso', { '=0': 'lvl_game', '=2': '2×', '=4': '4×', '=8': '8×', '=16': '16×' }, next),
  choice('graphics', 'shadow_res', { '=1': 'lvl_game', '=2': '2×', '=4': '4×' }, { fallback: '2' }),
  wholes('graphics', 'pcss', [0, 50, 100, 150, 200, 300, 400], next),
  choice('controls', 'mouse_cam', { '=1': 'lvl_hold', '=2': 'lvl_always', '=0': 'lvl_off' }),
];

const HISUI = [
  choice('graphics', 'render_height', { '=0': 'optAuto', '=540': '540p', '=720': '720p', '=1080': '1080p', '=1440': '1440p', '=2160': '2160p' }, next),
  choice('graphics', 'fps', { '=30': '30 fps', '=45': '45 fps', '=60': '60 fps', '=72': '72 fps', '=120': '120 fps', '=144': '144 fps' }, { note: 'optFpsRisk' }),
  ...frames,
  toggle('graphics', 'smaa', { fallback: '1' }),
  choice('graphics', 'sharpening', LEVELS),
  choice('graphics', 'shadows', { '=0': 'lvl_game', '=1': 'lvl_high', '=2': 'Ultra' }, next),
  toggle('graphics', 'shadow_smoothing', next),
  choice('graphics', 'shadow_color', { '=0': 'lvl_game', '=1': 'lvl_natural' }, next),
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
  { id: 'mouse_sens', page: 'controls', values: steps(2, 30, 2).map(value => (value / 100).toFixed(3)), labels: steps(2, 30, 2).map(value => `${value * 10}%`), fallback: '0.100' },
  toggle('controls', 'mouse_camera'),
  toggle('controls', 'mouse_invert_x'),
  toggle('controls', 'mouse_invert_y'),
  toggle('controls', 'dpad_move'),
  percents('controls', 'stick_deadzone', steps(0, 30, 5), { fallback: '0.10' }),
  choice('gameplay', 'background', { '=0': 'lvl_keep_playing', '=1': 'lvl_mute', '=2': 'lvl_pause' }),
  ...experts(
    toggle('', 'rtx50_fix', next),
    toggle('', 'render_thread', { fallback: '1', ...next }),
    choice('', 'vertex_read', { auto: 'optAuto', direct: 'lvl_direct', copy: 'lvl_copy' }, next),
  ),
];

/** Convertido em Unity: o jogo só lê as dele ao abrir; as do launcher (own) quem aplica é a ponte (shim/unity.c), na hora. */
const SINNOH = [
  choice('graphics', 'screen_scale', { '=0.5': '50%', '=0.75': '75%', '=1': 'lvl_screen' }, { fallback: '1', own: true }),
  choice('graphics', 'fps', { '=30': '30 fps', '=60': '60 fps', '=120': '120 fps', '=0': 'lvl_screen' }, { fallback: '60', ...next }),
  choice('graphics', 'shadow_resolution', { '=0': 'lvl_low', '=1': 'lvl_medium', '=2': 'lvl_high', '=3': 'lvl_very_high' }, { fallback: '2', own: true }),
  choice('graphics', 'bloom', { docked: 'lvl_game', native: 'lvl_soft' }, next),
  choice('video', 'ui_render', { shipped: 'lvl_game', native: 'lvl_native' }, next),
  toggle('video', 'vsync', { fallback: '1', ...next }),
  choice('gameplay', 'ff_speed', { '=2': '2×', '=3': '3×', '=4': '4×', '=6': '6×', '=8': '8×' }, next),
  choice('gameplay', 'ff_key', { toggle: 'lvl_press_once', hold: 'lvl_hold_down' }, next),
  toggle('controls', 'pad_rumble', { fallback: '1', ...next }),
];

const OPTIONS = { zarecomp: ZA, pokev: PALDEA, letsgo: LETS_GO, swsh: GALAR, plarecomp: HISUI, udpre: SINNOH };
const PAGES = ['graphics', 'video', 'gameplay', 'controls', 'advanced'];

const read = file => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '');

/** Troca opções do larecomp.ini sem mexer nas outras. */
function setOptions(text, options, equals = ' = ') {
  return Object.entries(options).reduce((current, [key, value]) => {
    const line = new RegExp(`^[ \\t]*${key}[ \\t]*=.*$`, 'm');
    return line.test(current) ? current.replace(line, `${key}${equals}${value}`) : `${current}${current && !current.endsWith('\n') ? '\n' : ''}${key}${equals}${value}\n`;
  }, text);
}

const valueIn = (text, key) => new RegExp(`^[ \\t]*${key}[ \\t]*=[ \\t]*(.*?)[ \\t]*$`, 'm').exec(text.replaceAll('\r', ''))?.[1];
/** O arquivo pode trazer "1.000" onde a lista tem "1.00". */
const same = (one, other) => one === other || (one !== '' && other !== '' && Number(one) === Number(other));

/** Opções do motor com o valor de agora. Um valor que o launcher não oferece (escolhido no menu do programa) aparece como está. */
function readOptions({ engine, settings }) {
  const [text, launcher] = [read(settings), read(ownFile(settings))];
  return [...OPTIONS[engine]].sort((one, other) => PAGES.indexOf(one.page) - PAGES.indexOf(other.page)).map(({ id, page, values, labels, note, fallback, own }) => {
    const current = valueIn(own ? launcher : text, id);
    const known = current === undefined || (current === '' && !values.includes('')) ? fallback ?? values[0] : values.find(value => same(value, current));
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
  const mine = OPTIONS[engine].filter(({ own }) => own).map(({ id }) => id);
  if (mine.some(id => id in known)) { // a ponte espera "chave=valor", sem espaços
    const chosen = Object.fromEntries(mine.filter(id => id in known).map(id => [id, known[id]]));
    fs.writeFileSync(ownFile(settings), setOptions(read(ownFile(settings)), chosen, '='));
    for (const id of mine) delete known[id];
  }
  if (Object.keys(known).length > 0) fs.writeFileSync(settings, setOptions(read(settings), known, engine === 'udpre' ? '=' : undefined));
}

/** O convertido não tem volume próprio: o número fica no arquivo do launcher, e quem o aplica é a ponte. */
const volumeFile = ({ engine, settings }) => (engine === 'udpre' ? ownFile(settings) : settings);
/** Volume de 0 a 100. O programa vai até 200%, mas o launcher usa a mesma faixa em todos os jogos. */
function readVolume(source) {
  const volume = Number(valueIn(read(volumeFile(source)), 'volume') ?? 1);
  return Math.round(Math.min(1, Math.max(0, Number.isFinite(volume) ? volume : 1)) * 100);
}
const writeVolume = (source, volume) => fs.writeFileSync(volumeFile(source), setOptions(read(volumeFile(source)), { volume: (volume / 100).toFixed(2) }));

// Trapaças que o motor de Let's Go traz: o nome dele e o do launcher. As duas primeiras não valem juntas.
const CHEATS = {
  shiny: 'shiny', shiny_hold_b: 'shinyHold', shiny_pause: 'shinyPause', iv6: 'perfect', inf_hp: 'hp', inf_pp: 'pp', max_money: 'money', medicine: 'medicines', tms: 'allTms',
  powerups: 'powerups', candies: 'allCandies', catch_items: 'catchItems', battle_items: 'battleItems', combo: 'combo', play_as: 'playPartner',
};
const DETAIL = { combo: ':2', play_as: ':0' };
const cheatsOn = settings => (valueIn(read(settings), 'cheats') ?? '').split(',').map(item => item.trim()).filter(Boolean);

function readCheats({ options: { engine, settings } }) {
  if (engine !== 'letsgo') return [];
  const active = cheatsOn(settings).map(item => item.split(':')[0]);
  return Object.entries(CHEATS).map(([key, id]) => ({ id, buttons: id === 'shinyHold' ? 'B' : null, on: active.includes(key) }));
}

/** Ligar vale na hora; o programa só desliga ao abrir de novo. */
function writeCheats({ options: { engine, settings } }, active) {
  if (engine !== 'letsgo') return;
  const before = cheatsOn(settings);
  const list = Object.keys(CHEATS).filter(key => active.includes(CHEATS[key]) && !(key === 'shiny_hold_b' && active.includes('shiny')))
    .map(key => before.find(item => item.split(':')[0] === key) ?? key + (DETAIL[key] ?? ''));
  fs.writeFileSync(settings, setOptions(read(settings), { cheats: list.join(',') }));
}

module.exports = { ownFile, OPTIONS, setOptions, readCheats, writeCheats, readOptions, writeOptions, readVolume, writeVolume };
