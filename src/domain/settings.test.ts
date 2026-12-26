import { describe, expect, it } from 'vitest';
import { cheatsAllowed, defaultSettings, nextCheats, parseSettings } from './settings';

describe('configurações do launcher', () => {
  it('retorna padrões para entrada inválida', () => {
    expect(parseSettings(null)).toEqual(defaultSettings());
    expect(parseSettings({ schemaVersion: 99 })).toEqual(defaultSettings());
  });

  it('preserva seções válidas e recupera as inválidas', () => {
    const parsed = parseSettings({
      schemaVersion: 1,
      language: 'en',
      graphics: { resolution: '1920x1080', screenMode: 'ninguem', boxArt: 'japanese', crtFilter: true, bilinearFiltering: false, aspectRatio: '4:3' },
      letterbox: { fill: '#000000', enabled: false },
      paths: { romsDir: 'C:/roms', savesDir: 'C:/saves', emulators: { gba: 'C:/emu/mgba.exe' }, biosDir: 'C:/bios' },
    });
    expect(parsed.language).toBe('en');
    expect(parsed.graphics.resolution).toBe('1920x1080');
    expect(parsed.graphics.screenMode).toBe('windowed'); // inválido → padrão
    expect(parsed.graphics.crtFilter).toBe(true);
    expect(parsed.paths.emulators.gba).toBe('C:/emu/mgba.exe');
  });

  it('padrão segue o Ideia.txt (saves na raiz, box americana, PT-BR)', () => {
    const defaults = defaultSettings();
    expect(defaults.language).toBe('pt-BR');
    expect(defaults.graphics.boxArt).toBe('american');
    expect(defaults.paths.savesDir).toContain('saves');
  });

  it('ligar e desligar os cheats de todos não perde a escolha de cada jogo', () => {
    const own = { all: false, games: { emerald: true } };
    expect(nextCheats('mixed', own, 1)).toEqual({ all: true, games: {} });
    expect(nextCheats('on', own, -1)).toEqual(own);
    expect(nextCheats('mixed', own, -1)).toEqual({ all: false, games: {} });
    expect(nextCheats('off', null, 1)).toEqual({ all: true, games: {} });
    expect(nextCheats('on', null, 1)).toEqual({ all: false, games: {} });
  });

  it('cheats começam desligados; o jogo vale mais que a escolha geral', () => {
    expect(cheatsAllowed(defaultSettings(), 'emerald')).toBe(false);
    const parsed = parseSettings({ schemaVersion: 1, cheats: { all: true, games: { emerald: false, yellow: 'sim' } } });
    expect(parsed.cheats).toEqual({ all: true, games: { emerald: false } });
    expect(cheatsAllowed(parsed, 'emerald')).toBe(false);
    expect(cheatsAllowed(parsed, 'yellow')).toBe(true);
    expect(parseSettings({ schemaVersion: 1, cheats: 'x' }).cheats).toEqual({ all: false, games: {} });
  });
});
