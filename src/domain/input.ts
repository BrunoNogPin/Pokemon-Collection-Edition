export type Command = 'left' | 'right' | 'up' | 'down' | 'confirm' | 'back' | 'menu' | 'fullscreen' | 'view' | 'credits';
export function keyboardCommand(key: string): Command | undefined {
  const keys: Record<string, Command> = {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
    Enter: 'confirm', ' ': 'confirm', Escape: 'back', F1: 'menu', F11: 'fullscreen',
    b: 'view', B: 'view', c: 'credits', C: 'credits',
  };
  return keys[key];
}
export interface PadSnapshot { axes: readonly number[]; buttons: readonly { pressed: boolean }[] }
export function padCommand(pad: PadSnapshot): Command | undefined {
  const pressed = (index: number) => pad.buttons[index]?.pressed;
  if (pressed(1)) return 'back';
  if (pressed(9)) return 'menu';
  if (pressed(0)) return 'confirm';
  if (pressed(4) || pressed(5)) return 'view';
  if (pressed(14) || (pad.axes[0] ?? 0) < -0.55) return 'left';
  if (pressed(15) || (pad.axes[0] ?? 0) > 0.55) return 'right';
  if (pressed(12) || (pad.axes[1] ?? 0) < -0.55) return 'up';
  if (pressed(13) || (pad.axes[1] ?? 0) > 0.55) return 'down';
}
export class PadRepeater {
  private previous: Command | undefined;
  private nextRepeat = 0;
  update(command: Command | undefined, now: number): Command | undefined {
    if (command !== this.previous) {
      this.previous = command;
      this.nextRepeat = now + 420;
      return command;
    }
    if (command && ['left', 'right', 'up', 'down'].includes(command) && now >= this.nextRepeat) {
      this.nextRepeat = now + 160;
      return command;
    }
  }
}