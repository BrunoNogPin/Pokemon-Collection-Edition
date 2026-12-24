/** Controles e vídeo dos jogos que rodam dentro do launcher (GB, GBC e GBA). */
export const GAME_BUTTONS = ['up', 'down', 'left', 'right', 'a', 'b', 'start', 'select', 'l', 'r'] as const;
export type GameButton = (typeof GAME_BUTTONS)[number];
export type PadAction = GameButton | 'menu' | 'fast';
export type Keys = Record<GameButton, string>;
export type Pad = Record<PadAction, number>;

export const SIZES = ['fit', 'integer', 'stretch'] as const;
export const FILTERS = ['sharp', 'smooth', 'color', 'lcd', 'scanlines'] as const;
export type Size = (typeof SIZES)[number];
export type Filter = (typeof FILTERS)[number];

export interface PlayerConfig { keys: Keys; pad: Pad; size: Size; filter: Filter; volume: number; /** Laterais com o jogo desfocado; senão, pretas. */ backdrop: boolean }

/** No teclado o menu é sempre Esc; assim nunca se perde o acesso a ele. */
export const defaultKeys: Keys = {
  up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight',
  a: 'KeyX', b: 'KeyZ', start: 'Enter', select: 'Backspace', l: 'KeyQ', r: 'KeyW',
};
/** Como no FullDex: Start do controle abre o menu; o START do jogo fica no X (□). */
export const defaultPad: Pad = { up: 12, down: 13, left: 14, right: 15, a: 0, b: 1, start: 2, select: 8, l: 4, r: 5, menu: 9, fast: 7 };
/** No teclado, avanço rápido enquanto segura. */
export const FAST_KEY = 'Tab';

export const defaultConfig = (): PlayerConfig => ({ keys: { ...defaultKeys }, pad: { ...defaultPad }, size: 'fit', filter: 'sharp', volume: 80, backdrop: true });

/** Troca o botão de uma ação; se outra já o usava, ela fica com o antigo (nada fica sem botão). */
export function rebind<A extends string, V>(bindings: Record<A, V>, action: NoInfer<A>, value: V): Record<A, V> {
  const next = { ...bindings };
  const owner = (Object.keys(bindings) as A[]).find(key => bindings[key] === value);
  if (owner) next[owner] = bindings[action];
  next[action] = value;
  return next;
}

function readBindings<A extends string, V>(raw: unknown, fallback: Record<A, V>, valid: (value: unknown) => value is V): Record<A, V> {
  const saved = (raw ?? {}) as Record<string, unknown>;
  const actions = Object.keys(fallback) as A[];
  const values = actions.map(action => saved[action]);
  // Incompleto ou repetido: volta ao padrão inteiro, para não deixar ação sem botão.
  if (!values.every(valid) || new Set(values).size !== actions.length) return { ...fallback };
  return Object.fromEntries(actions.map(action => [action, saved[action]])) as Record<A, V>;
}

/** Controles salvos antes de existir o avanço rápido: usa o RT, ou o primeiro botão livre. */
function withFast(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || 'fast' in raw) return raw;
  const used = Object.values(raw);
  return { ...raw, fast: [defaultPad.fast, 6, 3, 10, 11].find(button => !used.includes(button)) };
}

export function parseConfig(text: string | null): PlayerConfig {
  const fallback = defaultConfig();
  try {
    const raw = JSON.parse(text ?? 'null') as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object') return fallback;
    return {
      keys: readBindings(raw.keys, fallback.keys, (value): value is string => typeof value === 'string' && value !== '' && value !== 'Escape'),
      pad: readBindings(withFast(raw.pad), fallback.pad, (value): value is number => Number.isInteger(value) && (value as number) >= 0),
      size: SIZES.find(size => size === raw.size) ?? fallback.size,
      filter: FILTERS.find(filter => filter === raw.filter) ?? fallback.filter,
      backdrop: typeof raw.backdrop === 'boolean' ? raw.backdrop : fallback.backdrop,
      volume: typeof raw.volume === 'number' && raw.volume >= 0 && raw.volume <= 100 ? raw.volume : fallback.volume,
    };
  } catch { return fallback; }
}

const CONFIG_KEY = 'player.config.v1';
export const loadConfig = () => parseConfig(localStorage.getItem(CONFIG_KEY));
export const saveConfig = (config: PlayerConfig) => localStorage.setItem(CONFIG_KEY, JSON.stringify(config));

interface PadInput { axes: readonly number[]; buttons: readonly { pressed: boolean }[] }
const STICK = 0.5;

/** Ações seguradas agora, somando teclado e todos os controles. O analógico esquerdo vale como direcional. */
export function heldActions(config: PlayerConfig, keys: ReadonlySet<string>, pads: readonly PadInput[]): Set<PadAction> {
  const held = new Set<PadAction>();
  for (const button of GAME_BUTTONS) if (keys.has(config.keys[button])) held.add(button);
  if (keys.has(FAST_KEY)) held.add('fast');
  for (const pad of pads) {
    for (const action of Object.keys(config.pad) as PadAction[]) if (pad.buttons[config.pad[action]]?.pressed) held.add(action);
    const [x = 0, y = 0] = pad.axes;
    if (x < -STICK) held.add('left');
    if (x > STICK) held.add('right');
    if (y < -STICK) held.add('up');
    if (y > STICK) held.add('down');
  }
  return held;
}

/** Nome curto de uma tecla (event.code) para mostrar no menu. */
export function keyName(code: string): string {
  const arrows: Record<string, string> = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
  return arrows[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
}

/** Tamanho da imagem na janela, em pixels CSS. */
export function pictureSize(size: Size, game: { width: number; height: number }, area: { width: number; height: number }, ratio = 1) {
  if (size === 'stretch') return { ...area };
  let scale = Math.min(area.width / game.width, area.height / game.height);
  // Pixels exatos: múltiplo inteiro em pixels físicos (considera a escala do Windows).
  if (size === 'integer') scale = Math.max(1, Math.floor(scale * ratio)) / ratio;
  return { width: game.width * scale, height: game.height * scale };
}
