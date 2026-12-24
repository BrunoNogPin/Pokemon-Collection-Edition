import { describe, expect, it } from 'vitest';
import { defaultSettings, parseSettings } from './settings';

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
    expect(parsed.paths.nativePorts).toEqual({});
  });

  it('padrão segue o Ideia.txt (saves na raiz, box americana, PT-BR)', () => {
    const defaults = defaultSettings();
    expect(defaults.language).toBe('pt-BR');
    expect(defaults.graphics.boxArt).toBe('american');
    expect(defaults.paths.savesDir).toContain('saves');
  });

  it('preserva nativePorts configurados e ignora valores nao-string', () => {
    const parsed = parseSettings({
      schemaVersion: 1,
      language: 'pt-BR',
      graphics: { resolution: '1280x720', screenMode: 'windowed', boxArt: 'american', crtFilter: false, bilinearFiltering: true, aspectRatio: '16:9' },
      letterbox: { fill: '#0b1b1a', enabled: true },
      paths: {
        romsDir: 'C:/roms', savesDir: 'C:/saves', biosDir: 'C:/bios',
        emulators: {},
        nativePorts: { gen4recomp: 'C:/recomps/nativeplat.exe', badport: 12345 },
      },
    });
    expect(parsed.paths.nativePorts.gen4recomp).toBe('C:/recomps/nativeplat.exe');
    expect(parsed.paths.nativePorts.badport).toBeUndefined();
  });
});
