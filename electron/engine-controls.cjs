// Teclas e botões dos jogos que rodam fora do launcher, para trocar no nosso menu de pausa. O FullDex guarda só o que foi
// trocado (map_key_, map_pad_) e lê ao abrir; os programas de Switch usam o larecomp.ini e releem na hora.
// Os botões são contados pela posição, como o navegador os entrega: 0 baixo, 1 direita, 2 esquerda, 3 cima…
const path = require('node:path');
const fs = require('node:fs');
const { mergeConfig } = require('./fulldex-config.cjs');
const { setOptions } = require('./recomp-options.cjs');

/** Tecla: [código do aparelho, nome que os programas de Switch usam]. */
const KEYS = {
  ...Object.fromEntries([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((letter, index) => [`Key${letter}`, [4 + index, letter]])),
  ...Object.fromEntries([...'1234567890'].map((digit, index) => [`Digit${digit}`, [30 + index, digit]])),
  ...Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`F${index + 1}`, [58 + index, `F${index + 1}`]])),
  Enter: [40, 'Return'], Backspace: [42, 'Backspace'], Tab: [43, 'Tab'], Space: [44, 'Space'], Minus: [45, '-'], Equal: [46, '='], BracketLeft: [47, '['], BracketRight: [48, ']'],
  Backslash: [49, '\\'], Semicolon: [51, ';'], Quote: [52, "'"], Backquote: [53, '`'], Comma: [54, ','], Period: [55, '.'], Slash: [56, '/'],
  Insert: [73, 'Insert'], Home: [74, 'Home'], PageUp: [75, 'PageUp'], Delete: [76, 'Delete'], End: [77, 'End'], PageDown: [78, 'PageDown'],
  ArrowRight: [79, 'Right'], ArrowLeft: [80, 'Left'], ArrowDown: [81, 'Down'], ArrowUp: [82, 'Up'],
  NumpadDivide: [84, 'Keypad /'], NumpadMultiply: [85, 'Keypad *'], NumpadSubtract: [86, 'Keypad -'], NumpadAdd: [87, 'Keypad +'], NumpadEnter: [88, 'Keypad Enter'],
  ...Object.fromEntries([...'1234567890'].map((digit, index) => [`Numpad${digit}`, [89 + index, `Keypad ${digit}`]])), NumpadDecimal: [99, 'Keypad .'],
  ControlLeft: [224, 'Left Ctrl'], ShiftLeft: [225, 'Left Shift'], AltLeft: [226, 'Left Alt'], ControlRight: [228, 'Right Ctrl'], ShiftRight: [229, 'Right Shift'], AltRight: [230, 'Right Alt'],
};
const FULLDEX_BUTTONS = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start', 'ls', 'rs', 'up', 'down', 'left', 'right', 'guide'];
const SWITCH_BUTTONS = ['south', 'east', 'west', 'north', 'lshoulder', 'rshoulder', 'ltrigger', 'rtrigger', 'back', 'start', 'lstick', 'rstick', 'dpad_up', 'dpad_down', 'dpad_left', 'dpad_right', 'guide'];

const LEFT_STICK = 10;
const RIGHT_STICK = 11;
const ARROWS = { up: ['ArrowUp', 12], down: ['ArrowDown', 13], left: ['ArrowLeft', 14], right: ['ArrowRight', 15] };
const FACES = { standard: { a: 0, b: 1, x: 2, y: 3 }, nintendo: { a: 1, b: 0, x: 3, y: 2 } };
/** Ações: [tecla, botão]; os da frente do controle dependem do estilo (FACES). O START do controle é do nosso menu. */
const FULLDEX = {
  gba: { a: ['KeyX'], b: ['KeyZ'], start: ['Enter', 2], select: ['Backspace', 8], l: ['KeyQ', 4], r: ['KeyW', 5], ...ARROWS, fast: ['ShiftLeft', 7] },
  ds: { a: ['KeyX'], b: ['KeyZ'], x: ['KeyS'], y: ['KeyA'], start: ['Enter', LEFT_STICK], select: ['ShiftRight', 8], l: ['KeyQ', 4], r: ['KeyW', 5], ...ARROWS, fast: ['ShiftLeft', 7], swap: ['F1', RIGHT_STICK] },
  '3ds': { a: ['KeyX'], b: ['KeyZ'], x: ['KeyS'], y: ['KeyA'], start: ['Enter', null], select: ['Backspace', null], l: ['KeyQ', 4], r: ['KeyW', 5], ...ARROWS, fast: ['ShiftLeft', 7], bottom: ['Digit1', 6], nav: ['KeyC', LEFT_STICK], touch: ['KeyV', RIGHT_STICK] },
};
/** O que o programa de 3DS espera em cada ação, com os botões no lugar em que a Nintendo os põe: [tecla, botão], em números do SDL. Quem troca é a ponte. */
const N3DS_INPUTS = { a: [27, 1], b: [29, 0], x: [22, 3], y: [4, 2], start: [40], select: [42], l: [20, 9], r: [26, 10], up: [82, 11], down: [81, 12], left: [80, 13], right: [79, 14], fast: [43, 16], bottom: [30, 15], nav: [6, 7], touch: [25, 8] };
const switchKeys = ([a, b, x, y, l, r, plus, minus]) => ({
  a: [a], b: [b], x: [x], y: [y], l: [l, 4], r: [r, 5], zl: ['Digit1', 6], zr: ['Digit3', 7], plus: [plus, null], minus: [minus, 8], lstick: ['KeyF', LEFT_STICK], rstick: ['Numpad0', RIGHT_STICK], ...ARROWS,
  ls_up: ['KeyW', null], ls_down: ['KeyS', null], ls_left: ['KeyA', null], ls_right: ['KeyD', null], rs_up: ['Numpad8', null], rs_down: ['Numpad5', null], rs_left: ['Numpad4', null], rs_right: ['Numpad6', null],
});
const NEWER = switchKeys(['KeyK', 'KeyJ', 'KeyL', 'KeyI', 'KeyQ', 'KeyE', 'Enter', 'Backspace']);
const OLDER = switchKeys(['Space', 'KeyQ', 'Tab', 'KeyR', 'KeyZ', 'KeyC', 'Equal', 'Minus']);
const SWITCH = { zarecomp: NEWER, pokev: { ...NEWER, ff: ['Tab', null] }, letsgo: OLDER, swsh: OLDER, plarecomp: OLDER };

/** Teclas que o launcher ou o motor já usam: trocar por elas deixaria a pessoa sem o menu ou abriria outra coisa. */
const RESERVED = ['F5', 'F8', 'F9', 'F10', 'F11', 'F12'];
const TAKEN = { gba: [...RESERVED, 'F1', 'KeyN', 'KeyH', 'KeyO', 'KeyC', 'KeyI', 'KeyJ', 'KeyK', 'KeyL'], ds: [...RESERVED, 'KeyN', 'KeyC', 'KeyI', 'KeyJ', 'KeyK', 'KeyL', 'Space', 'Tab'], '3ds': [...RESERVED, 'KeyN', 'Space', 'Tab'], switch: [...RESERVED, 'F1'] };
/** Botões que podem ser trocados. O GBA e o DS já usam o gatilho esquerdo; START e guia (no 3DS, também o SELECT) abrem o nosso menu. */
const FREE = { gba: [0, 1, 2, 3, 4, 5, 7, 8, 10, 11, 12, 13, 14, 15], ds: [0, 1, 2, 3, 4, 5, 7, 8, 10, 11, 12, 13, 14, 15], '3ds': [0, 1, 2, 3, 4, 5, 6, 7, 10, 11, 12, 13, 14, 15], switch: [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15] };
/** O START destes jogos é a ponte que aperta, e ela só conhece botões. */
const fits = (engine, action, button) => FREE[engine].includes(button) && !(engine !== 'switch' && action === 'start' && button === 7);

const read = file => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '');
const codeOf = (field, value) => Object.keys(KEYS).find(code => String(KEYS[code][field]) === value);

/** Onde estão os controles deste jogo; null se o motor não deixa trocar. */
function layoutOf({ engine, folder, saves, options, padLayout }) {
  const isSwitch = engine === 'switch';
  const table = isSwitch ? SWITCH[options.engine] : FULLDEX[engine];
  if (!table) return null;
  const faces = FACES[padLayout] ?? FACES.standard;
  const defaults = Object.fromEntries(Object.entries(table).map(([action, [key, pad]]) => [action, { key, pad: engine === 'gba' && action === 'start' ? faces.x : pad === undefined ? faces[action] : pad }]));
  if (engine === '3ds') return { isSwitch, engine, defaults, file: path.join(folder, 'data', 'launcher-controles.cfg'), line: (action, kind) => `map_${kind}_${action}`, buttons: FULLDEX_BUTTONS, field: 0 };
  return isSwitch
    ? { isSwitch, engine, defaults, file: options.settings, line: (action, kind) => `bind_${kind}_${action}`, buttons: SWITCH_BUTTONS, field: 1 }
    : { isSwitch, engine, defaults, file: engine === 'gba' ? path.join(folder, 'settings.cfg') : path.join(saves, 'ssrecomp.cfg'), line: (action, kind) => `map_${kind}_${action}`, buttons: FULLDEX_BUTTONS, field: 0, startFile: path.join(saves, `launcher-start-${engine}.txt`) };
}

/** Controles de agora: { ação: { key, pad } }. pad null: a ação não tem botão no controle. */
function readControls(game) {
  const layout = layoutOf(game);
  if (!layout) return null;
  const lines = new Map(read(layout.file).split(/\r?\n/).filter(line => line.includes('=')).map(line => [line.slice(0, line.indexOf('=')).trim(), line.slice(line.indexOf('=') + 1).trim()]));
  return Object.fromEntries(Object.entries(layout.defaults).map(([action, own]) => {
    const start = layout.startFile && action === 'start' ? Number.parseInt(read(layout.startFile), 10) : NaN;
    const button = layout.buttons.indexOf(lines.get(layout.line(action, 'pad')));
    return [action, {
      key: codeOf(layout.field, lines.get(layout.line(action, 'key'))) ?? own.key,
      pad: own.pad === null ? null : fits(layout.engine, action, start) ? start : button >= 0 && action !== 'start' ? button : own.pad,
    }];
  }));
}

function writeControls(game, controls) {
  const layout = layoutOf(game);
  if (!layout) return;
  const entries = [];
  for (const [action, own] of Object.entries(layout.defaults)) {
    const { key, pad } = controls[action];
    if (layout.isSwitch) entries.push([layout.line(action, 'key'), KEYS[key][1]], ...(pad === null ? [] : [[layout.line(action, 'pad'), layout.buttons[pad]]]));
    else {
      // No FullDex, só o que é diferente do dele; o resto segue o estilo do controle escolhido nas Configurações.
      entries.push([layout.line(action, 'key'), key === own.key ? undefined : String(KEYS[key][0])]);
      if (own.pad === null) continue;
      if (action !== 'start') entries.push([layout.line(action, 'pad'), pad === own.pad ? undefined : layout.buttons[pad]]);
      else if (pad === own.pad) fs.rmSync(layout.startFile, { force: true });
      else fs.writeFileSync(layout.startFile, String(pad));
    }
  }
  fs.writeFileSync(layout.file, (layout.isSwitch ? setOptions : mergeConfig)(read(layout.file), Object.fromEntries(entries)));
}

/**
 * Troca a tecla ('key') ou o botão ('pad') de uma ação. Quem já o usava fica com o antigo ou, se ele não servir, com
 * o primeiro livre. Devolve null se a troca não é possível.
 */
function rebindControl(game, controls, { action, kind, value }) {
  const engine = game.engine;
  const owns = Object.hasOwn(controls, action) ? controls[action] : null;
  if (!owns || owns[kind] === null || (kind === 'key' ? !KEYS[value] || TAKEN[engine].includes(value) : kind !== 'pad' || !fits(engine, action, value))) return null;
  const next = { ...controls, [action]: { ...owns, [kind]: value } };
  const other = Object.keys(controls).find(name => name !== action && controls[name][kind] === value);
  if (!other) return next;
  const used = Object.keys(next).filter(name => name !== other).map(name => next[name][kind]);
  const left = kind === 'key' || fits(engine, other, owns.pad) ? owns[kind] : FREE[engine].find(button => !used.includes(button) && fits(engine, other, button));
  return left === undefined ? null : { ...next, [other]: { ...controls[other], [kind]: left } };
}

/** Volta as teclas ou os botões ao padrão. */
const resetControls = (game, controls, kind) => Object.fromEntries(Object.entries(layoutOf(game).defaults).map(([action, own]) => [action, { ...controls[action], [kind]: own[kind] }]));

/** Código da tecla que faz a ação, para a ponte apertar. */
const scancode = code => KEYS[code]?.[0];

/** O que a ponte precisa saber: o botão que vira START, a tecla dele e se alguma ação usa o clique dos analógicos. Números do SDL. */
const SDL_BUTTONS = { 0: 0, 1: 1, 2: 2, 3: 3, 4: 9, 5: 10, 6: 15, 7: 16, 8: 4, 10: 7, 11: 8, 12: 11, 13: 12, 14: 13, 15: 14 };
function controlsEnv(game) {
  const controls = game.engine === 'switch' ? null : readControls(game);
  if (!controls) return {};
  if (game.engine === '3ds') {
    const moves = (kind, from) => Object.entries(N3DS_INPUTS).filter(([, inputs]) => inputs[kind] !== undefined).map(([action, inputs]) => `${inputs[kind]}:${from(controls[action])}`).join(',');
    return { LAUNCHER_KEYS: moves(0, ({ key }) => scancode(key)), LAUNCHER_PADS: moves(1, ({ pad }) => SDL_BUTTONS[pad]) };
  }
  const uses = button => Object.entries(controls).some(([action, { pad }]) => action !== 'start' && pad === button);
  return { LAUNCHER_START_PAD: String(SDL_BUTTONS[controls.start.pad]), LAUNCHER_START_KEY: String(scancode(controls.start.key)), LAUNCHER_STICKS: String(Number(uses(LEFT_STICK)) + 2 * Number(uses(RIGHT_STICK))) };
}

/** Passa os botões da frente para o estilo escolhido nas Configurações, se ninguém os trocou um a um. */
function applyPadLayout(text, padLayout) {
  const value = action => new RegExp(`^bind_pad_${action}[ \\t]*=[ \\t]*(\\S+)`, 'm').exec(text)?.[1];
  const actions = Object.keys(FACES.standard);
  const untouched = Object.values(FACES).some(faces => actions.every(action => (value(action) ?? SWITCH_BUTTONS[FACES.nintendo[action]]) === SWITCH_BUTTONS[faces[action]]));
  const faces = FACES[padLayout] ?? FACES.standard;
  return untouched ? Object.fromEntries(actions.map(action => [`bind_pad_${action}`, SWITCH_BUTTONS[faces[action]]])) : {};
}

module.exports = { readControls, writeControls, rebindControl, resetControls, controlsEnv, scancode, applyPadLayout };
