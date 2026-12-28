import { describe, expect, it } from 'vitest';
import { keyboardCommand, PadReader, padFamily, type PadState, padCommand, scaleShortcut } from './input';

const XBOX = 'Xbox 360 Controller (XInput STANDARD GAMEPAD)';
const SONY = 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)';
const pad = (index: number, id: string, ...pressed: number[]): PadState => ({
  index, id, axes: [0, 0], buttons: Array.from({ length: 17 }, (_, button) => ({ pressed: pressed.includes(button) })),
});

describe('troca de controle', () => {
  it('reconhece a família do controle', () => {
    expect(padFamily(XBOX)).toBe('xbox');
    expect(padFamily(SONY)).toBe('playstation');
    expect(padFamily('Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)')).toBe('nintendo');
  });

  it('lê qualquer controle e informa o que foi usado por último', () => {
    const reader = new PadReader();
    expect(reader.update([pad(0, XBOX), pad(2, SONY)], 0)).toEqual({ commands: [], used: undefined });
    expect(reader.update([pad(0, XBOX), pad(2, SONY, 15)], 100)).toEqual({ commands: ['right'], used: 'playstation' });
    expect(reader.update([pad(0, XBOX, 15), pad(2, SONY)], 300)).toEqual({ commands: ['right'], used: 'xbox' });
  });

  it('ignora o botão que já estava apertado ao voltar para a janela', () => {
    const reader = new PadReader();
    reader.waitRelease(1000);
    expect(reader.update([pad(0, XBOX, 0)], 1010).commands).toEqual([]);
    expect(reader.update([pad(0, XBOX, 0)], 3000).commands).toEqual([]);
    expect(reader.update([pad(0, XBOX)], 3010).commands).toEqual([]);
    expect(reader.update([pad(0, XBOX, 0)], 3100).commands).toEqual(['confirm']);
  });

  it('segurando, as setas andam sem parar e o analógico anda mais depressa', () => {
    const count = (state: PadState) => {
      const reader = new PadReader();
      let moves = 0;
      for (let now = 0; now <= 1500; now += 16) moves += reader.update([state], now).commands.length;
      return moves;
    };
    const arrows = count(pad(0, XBOX, 15));
    const stick = count({ ...pad(0, XBOX), axes: [1, 0] });
    expect(arrows).toBeGreaterThan(10);
    expect(stick).toBeGreaterThan(arrows * 1.8);
  });

  it('não repete o comando do mesmo controle listado duas vezes', () => {
    const reader = new PadReader();
    const result = reader.update([pad(0, XBOX, 0), pad(1, SONY, 0)], 1000);
    expect(result).toEqual({ commands: ['confirm'], used: 'xbox' });
  });
});

describe('abas e tamanho', () => {
  const pad = (button: number) => ({ axes: [0, 0], buttons: Array.from({ length: 17 }, (_, index) => ({ pressed: index === button })) });
  it('LB volta uma aba e RB avança', () => {
    expect(padCommand(pad(4))).toBe('viewBack');
    expect(padCommand(pad(5))).toBe('view');
  });
  it('a Pokédex só abre pela aba: nem X nem P levam a ela', () => {
    expect(padCommand(pad(2))).toBe('select');
    expect(keyboardCommand('p')).toBeUndefined();
    expect(keyboardCommand('x')).toBeUndefined();
    expect(keyboardCommand('x', true)).toBe('select');
  });
  it('Ctrl + e Ctrl − mudam o tamanho, sem Ctrl não', () => {
    const key = (name: string, ctrlKey = true) => scaleShortcut({ key: name, ctrlKey, metaKey: false, altKey: false });
    expect([key('+'), key('='), key('-'), key('0'), key('a'), key('+', false)]).toEqual([1, 1, -1, 0, undefined, undefined]);
  });
});
