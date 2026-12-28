import type { PadLayout } from './settings';

export type Command = 'left' | 'right' | 'up' | 'down' | 'confirm' | 'back' | 'menu' | 'fullscreen' | 'view' | 'viewBack' | 'restart' | 'dex' | 'select' | 'boxPrevious' | 'boxNext' | 'previousGame' | 'nextGame' | 'options' | 'send' | 'search';
/** No Bank, WASD faz o do analógico direito (W e S trocam o jogo; A e D, a caixa), e ZXCV cuida dos Pokémon. */
const BANK_KEYS: Record<string, Command> = { w: 'previousGame', s: 'nextGame', a: 'boxPrevious', d: 'boxNext', z: 'restart', x: 'select', c: 'options', v: 'send', f: 'search' };
export function keyboardCommand(key: string, bank = false): Command | undefined {
  if (bank && BANK_KEYS[key.toLowerCase()]) return BANK_KEYS[key.toLowerCase()];
  const keys: Record<string, Command> = {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
    Enter: 'confirm', ' ': 'confirm', Escape: 'back', F1: 'menu', F11: 'fullscreen',
    b: 'view', B: 'view', v: 'viewBack', V: 'viewBack', g: 'nextGame', G: 'nextGame', r: 'restart', R: 'restart', p: 'dex', P: 'dex', s: 'select', S: 'select', x: 'select', X: 'select',
    q: 'viewBack', Q: 'viewBack', e: 'view', E: 'view', a: 'boxPrevious', A: 'boxPrevious', d: 'boxNext', D: 'boxNext',
  };
  return keys[key];
}
/** Troca de aba ou de página: LB/RB, ou Q/E no teclado. */
export const tabStep = (command: Command) => (command === 'view' || command === 'boxNext' ? 1 : command === 'viewBack' || command === 'boxPrevious' ? -1 : 0);
/** Ctrl + / Ctrl − / Ctrl 0, como nos navegadores: passo do tamanho da interface (0 volta ao normal). */
export function scaleShortcut(event: { ctrlKey: boolean; metaKey: boolean; altKey: boolean; key: string }): 1 | -1 | 0 | undefined {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return undefined;
  if (event.key === '+' || event.key === '=') return 1;
  if (event.key === '-' || event.key === '_') return -1;
  if (event.key === '0') return 0;
}
export interface PadSnapshot { axes: readonly number[]; buttons: readonly { pressed: boolean }[] }
export function padCommand(pad: PadSnapshot): Command | undefined {
  const pressed = (index: number) => pad.buttons[index]?.pressed;
  if (pressed(1)) return 'back';
  if (pressed(9)) return 'menu';
  if (pressed(0)) return 'confirm';
  if (pressed(3)) return 'restart';
  if (pressed(2)) return 'dex';
  if (pressed(4)) return 'viewBack';
  if (pressed(5)) return 'view';
  if (pressed(6)) return 'boxPrevious';
  if (pressed(7)) return 'boxNext';
  if (pressed(8)) return 'nextGame';
  if (pressed(11)) return 'search';
  if (pressed(14) || (pad.axes[0] ?? 0) < -0.55) return 'left';
  if (pressed(15) || (pad.axes[0] ?? 0) > 0.55) return 'right';
  if (pressed(12) || (pad.axes[1] ?? 0) < -0.55) return 'up';
  if (pressed(13) || (pad.axes[1] ?? 0) > 0.55) return 'down';
}
const TILT = 0.55;
const STICK_WAIT_MS = 420;
const STICK_REPEAT_MS = 280; // mais devagar que as setas: cada passo troca a caixa inteira

/** Analógico direito no Bank: para cima e para baixo troca o jogo; para os lados, a caixa. */
export class BankStick {
  private previous: Command | undefined;
  private next = 0;
  update(pads: readonly PadSnapshot[], now: number): Command | undefined {
    const [x, y] = pads.map(pad => [pad.axes[2] ?? 0, pad.axes[3] ?? 0]).find(axes => axes.some(value => Math.abs(value) > TILT)) ?? [0, 0];
    const sideways = Math.abs(x) > Math.abs(y);
    const command: Command | undefined = Math.max(Math.abs(x), Math.abs(y)) <= TILT ? undefined
      : sideways ? (x < 0 ? 'boxPrevious' : 'boxNext') : y < 0 ? 'previousGame' : 'nextGame';
    if (command === this.previous && (!command || now < this.next)) return undefined;
    this.next = now + (command === this.previous ? STICK_REPEAT_MS : STICK_WAIT_MS);
    this.previous = command;
    return command;
  }
}

/** Segurando: as setas do controle andam sem parar; o analógico corre, como uma tecla segurada. */
const ARROWS = { wait: 320, repeat: 80 };
const STICK = { wait: 260, repeat: 30 };
/** O comando vem de uma das setas do controle, e não do analógico. */
const onArrows = (pad: PadSnapshot) => [12, 13, 14, 15].some(index => pad.buttons[index]?.pressed);

export class PadRepeater {
  private previous: Command | undefined;
  private nextRepeat = 0;
  update(command: Command | undefined, now: number, pace = ARROWS): Command | undefined {
    if (command !== this.previous) {
      this.previous = command;
      this.nextRepeat = now + pace.wait;
      return command;
    }
    if (command && ['left', 'right', 'up', 'down'].includes(command) && now >= this.nextRepeat) {
      this.nextRepeat = now + pace.repeat;
      return command;
    }
  }
}

/** Aparelho em uso: define os botões mostrados nas legendas. */
export type PadFamily = 'xbox' | 'playstation' | 'nintendo';
export type Device = 'keyboard' | PadFamily;

export interface PadState extends PadSnapshot { index: number; id: string }

export function padFamily(id: string): PadFamily {
  if (/054c|playstation|dualshock|dualsense/i.test(id)) return 'playstation';
  if (/057e|nintendo|joy-con|switch/i.test(id)) return 'nintendo';
  return 'xbox';
}

const BUTTON_NAMES: Record<PadFamily, string[]> = {
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu ☰', 'L3', 'R3', '↑', '↓', '←', '→', 'Xbox'],
  playstation: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', '↑', '↓', '←', '→', 'PS'],
  nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', 'L3', 'R3', '↑', '↓', '←', '→', 'Home'],
};

/**
 * O launcher conta os botões como no controle de Xbox: 0 confirma e 1 volta. No estilo Nintendo quem confirma é o da
 * direita, então os pares de baixo/direita e de esquerda/cima trocam de lugar na leitura e nos nomes.
 */
let padLayout: PadLayout = 'standard';
export const setPadLayout = (layout: PadLayout | undefined) => { padLayout = layout ?? 'standard'; };
/** Do botão do launcher para o do aparelho, e vice-versa. */
export const swapFace = (index: number) => (padLayout === 'nintendo' && index < 4 ? index ^ 1 : index);

export const buttonName = (family: PadFamily, index: number) => BUTTON_NAMES[family][swapFace(index)] ?? `#${index + 1}`;

/** Controles conectados agora, em qualquer posição (a lista do navegador tem buracos). */
export function connectedPads(): PadState[] {
  return [...(navigator.getGamepads?.() ?? [])]
    .filter(pad => pad !== null && pad.connected)
    .map(pad => ({ index: pad!.index, id: pad!.id, axes: pad!.axes, buttons: pad!.buttons.map((_button, index, all) => ({ pressed: all[swapFace(index)]?.pressed ?? false })) }));
}

// O mesmo controle pode aparecer duas vezes (físico e virtual, como no Steam ou DS4Windows).
const DUPLICATE_MS = 80;
// Ao voltar para a janela, o botão que fechou o jogo ainda pode estar apertado.
export const RETURN_MS = 400;

/** Lê todos os controles e informa qual foi usado por último. */
export class PadReader {
  private pads = new Map<string, { repeater: PadRepeater; pressed: string }>();
  private last = { command: undefined as Command | undefined, pad: '', at: -Infinity };
  private active = { pad: '', at: -Infinity };
  private waitingUntil = -Infinity;
  private waiting = false;

  /** A janela recuperou o foco: ignora os comandos até tudo ser solto. */
  waitRelease(now: number) {
    this.waiting = true;
    this.waitingUntil = now + RETURN_MS;
  }

  update(pads: readonly PadState[], now: number): { commands: Command[]; used?: PadFamily } {
    const commands: Command[] = [];
    let used: PadFamily | undefined;
    const seen = new Set<string>();
    for (const pad of pads) {
      const key = `${pad.index}|${pad.id}`;
      seen.add(key);
      const state = this.pads.get(key) ?? { repeater: new PadRepeater(), pressed: '' };
      this.pads.set(key, state);

      const command = padCommand(pad);
      const pressed = [...pad.buttons.flatMap((button, index) => (button.pressed ? [index] : [])), command ?? ''].join();
      const duplicate = this.active.pad !== key && now - this.active.at < DUPLICATE_MS;
      if (pressed !== state.pressed && pressed !== '' && !duplicate) {
        used = padFamily(pad.id);
        this.active = { pad: key, at: now };
      }
      state.pressed = pressed;

      const emitted = state.repeater.update(command, now, onArrows(pad) ? ARROWS : STICK);
      if (!emitted) continue;
      if (emitted === this.last.command && this.last.pad !== key && now - this.last.at < DUPLICATE_MS) continue;
      this.last = { command: emitted, pad: key, at: now };
      commands.push(emitted);
    }
    // Controle desconectado: esquece o estado, para não repetir comandos quando voltar.
    for (const key of this.pads.keys()) if (!seen.has(key)) this.pads.delete(key);
    if (this.waiting) {
      if (now >= this.waitingUntil && pads.every(pad => padCommand(pad) === undefined)) this.waiting = false;
      return { commands: [], used };
    }
    return { commands, used };
  }
}
