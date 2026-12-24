import { describe, expect, it } from 'vitest';
import {
  defaultRunnerConfig, parseRunnerConfig, suggestedPlatform,
  nativePortForGame, hasNativePort, nativePortInfoByPortId, nativePortCatalog,
  type NativePortFeature,
} from './runner';

describe('contrato de execução (etapa 3)', () => {
  it('retorna defaults para entrada inválida', () => {
    expect(parseRunnerConfig(null)).toEqual(defaultRunnerConfig());
    expect(parseRunnerConfig({ schemaVersion: 99 })).toEqual(defaultRunnerConfig());
  });

  it('defaultRunnerConfig inclui nativePorts vazio', () => {
    expect(defaultRunnerConfig().nativePorts).toEqual([]);
  });

  it('aceita config válida com emulador + ROM', () => {
    const parsed = parseRunnerConfig({
      schemaVersion: 1,
      savesDir: 'C:/jogos/saves',
      emulators: [{ platform: 'gba', name: 'mGBA', executable: 'C:/emu/mgba.exe', args: [] }],
      nativePorts: [],
      library: [{ gameId: 'emerald', romPath: 'C:/roms/emerald.gba', platform: 'gba', completed: false, playTimeMinutes: 0 }],
    });
    expect(parsed.emulators).toHaveLength(1);
    expect(parsed.library[0].gameId).toBe('emerald');
  });

  it('aceita config válida com emulador + port nativo', () => {
    const parsed = parseRunnerConfig({
      schemaVersion: 1,
      savesDir: 'C:/jogos/saves',
      emulators: [{ platform: 'nds', name: 'melonDS', executable: 'C:/emu/melonDS.exe', args: [] }],
      nativePorts: [{
        portId: 'gen4recomp',
        name: 'Gen4Recomp Platinum',
        executable: 'C:/recomps/nativeplat.exe',
        args: ['--rom', '{ROM}'],
        features: ['widescreen', '60fps'],
        romSha1: ['0862ec35b24de5c7e2dcb88c9eea0873110d755c'],
      }],
      library: [{ gameId: 'platinum', romPath: 'C:/roms/platinum.nds', platform: 'nds', completed: false, playTimeMinutes: 0 }],
    });
    expect(parsed.nativePorts).toHaveLength(1);
    expect(parsed.nativePorts[0].portId).toBe('gen4recomp');
  });

  it('rejeita port nativo com SHA-1 inválido (tamanho errado)', () => {
    expect(parseRunnerConfig({
      schemaVersion: 1, savesDir: 'x', emulators: [],
      nativePorts: [{
        portId: 'gen4recomp',
        name: 'Test',
        executable: 'C:/test.exe',
        args: [],
        features: ['widescreen'],
        romSha1: ['abc'],
      }],
      library: [],
    })).toEqual(defaultRunnerConfig());
  });

  it('rejeita config sem nativePorts', () => {
    expect(parseRunnerConfig({
      schemaVersion: 1, savesDir: 'x', emulators: [],
      library: [],
    })).toEqual(defaultRunnerConfig());
  });

  it('rejeita plataforma desconhecida e tempos negativos', () => {
    expect(parseRunnerConfig({
      schemaVersion: 1, savesDir: 'x', emulators: [],
      nativePorts: [],
      library: [{ gameId: 'x', romPath: 'y', platform: 'ps5', completed: false, playTimeMinutes: -1 }],
    })).toEqual(defaultRunnerConfig());
  });

  it('sugere a plataforma pelo grupo do catálogo', () => {
    expect(suggestedPlatform('red', 'Game Boy')).toBe('gb');
    expect(suggestedPlatform('emerald', 'Game Boy Advance')).toBe('gba');
    expect(suggestedPlatform('platinum', 'Nintendo DS')).toBe('nds');
    expect(suggestedPlatform('moon', 'Nintendo 3DS')).toBe('3ds');
    expect(suggestedPlatform('violet', 'Nintendo Switch')).toBe('switch');
  });
});

describe('catálogo de ports nativos (recomps)', () => {
  it('mapeia Platinum para Gen4Recomp com SHA-1 correto', () => {
    const info = nativePortForGame('platinum');
    expect(info).toBeDefined();
    expect(info!.portId).toBe('gen4recomp');
    expect(info!.romSha1).toContain('0862ec35b24de5c7e2dcb88c9eea0873110d755c');
    expect(info!.features).toContain('upscale-4x');
  });

  it('mapeia SoulSilver para ssrecomp com SHA-1 conhecido', () => {
    const info = nativePortForGame('soulsilver');
    expect(info).toBeDefined();
    expect(info!.portId).toBe('ssrecomp');
    expect(info!.romSha1).toContain('f8dc38ea20c17541a43b58c5e6d18c1732c7e582');
    expect(info!.features).toContain('widescreen');
    expect(info!.features).toContain('60fps');
  });

  it('mapeia Diamond e Pearl para o mesmo port com SHA-1s distintos', () => {
    const d = nativePortForGame('diamond');
    const p = nativePortForGame('pearl');
    expect(d).toBeDefined();
    expect(p).toBeDefined();
    expect(d!.portId).toBe(p!.portId);
    expect(d!.romSha1[0]).not.toBe(p!.romSha1[0]);
  });

  it('retorna undefined para jogos sem port nativo', () => {
    expect(nativePortForGame('red')).toBeUndefined();
    expect(nativePortForGame('emerald')).toBeUndefined();
    expect(nativePortForGame('moon')).toBeUndefined();
  });

  it('hasNativePort retorna true apenas para jogos com port no catálogo', () => {
    expect(hasNativePort('platinum')).toBe(true);
    expect(hasNativePort('soulsilver')).toBe(true);
    expect(hasNativePort('diamond')).toBe(true);
    expect(hasNativePort('red')).toBe(false);
  });

  it('todos os SHA-1 no catálogo têm 40 caracteres (SHA-1 válido)', () => {
    for (const info of Object.values(nativePortCatalog)) {
      for (const sha of info.romSha1) {
        expect(sha).toHaveLength(40);
        expect(sha).toMatch(/^[0-9a-f]{40}$/i);
      }
    }
  });

  it('todos os features no catálogo são do tipo NativePortFeature válido', () => {
    const validFeatures: NativePortFeature[] = [
      'widescreen', '60fps', 'dynamic-widescreen', 'upscale-4x',
      'save-editor', 'pal-park', 'lan-multiplayer', 'online-relay',
      'camera-control', 'speed-control', 'snapshot', 'quick-save',
    ];
    for (const info of Object.values(nativePortCatalog)) {
      for (const feature of info.features) {
        expect(validFeatures).toContain(feature);
      }
    }
  });

  it('nativePortInfoByPortId retorna info combinada para ports compartilhados', () => {
    const info = nativePortInfoByPortId('ssrecomp');
    expect(info).toBeDefined();
    expect(info!.portId).toBe('ssrecomp');
    expect(info!.executableName).toBe('ssrecomp.exe');
    expect(info!.features).toContain('widescreen');
    expect(info!.features).toContain('60fps');
    // Merge: inclui SHA-1 de todos os jogos que compartilham o mesmo portId
    expect(info!.romSha1).toContain('f8dc38ea20c17541a43b58c5e6d18c1732c7e582');
  });

  it('nativePortInfoByPortId retorna undefined para portId desconhecido', () => {
    expect(nativePortInfoByPortId('unknownport')).toBeUndefined();
  });
});

