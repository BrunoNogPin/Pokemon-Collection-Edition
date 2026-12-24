import { describe, expect, it } from 'vitest';
import {
  resolveEmulatorEntries,
  resolveNativePortEntries,
  buildRunnerConfig,
  resolveLaunchTargets,
  hasConfiguredNativePort,
} from './runner-catalog';
import { defaultSettings } from './settings';
import { defaultRunnerConfig } from './runner';

describe('resolveEmulatorEntries', () => {
  it('retorna vazio quando nenhum emulador configurado', () => {
    const settings = defaultSettings();
    expect(resolveEmulatorEntries(settings)).toEqual([]);
  });

  it('resolve emuladores configurados pelos slots de plataforma', () => {
    const settings = defaultSettings();
    settings.paths.emulators = {
      nds: 'C:/emu/melonDS.exe',
      gba: 'C:/emu/mgba.exe',
    };
    const entries = resolveEmulatorEntries(settings);
    expect(entries).toHaveLength(2);
    expect(entries.find(e => e.platform === 'nds')?.executable).toBe('C:/emu/melonDS.exe');
    expect(entries.find(e => e.platform === 'gba')?.executable).toBe('C:/emu/mgba.exe');
  });

  it('ignora valores vazios', () => {
    const settings = defaultSettings();
    settings.paths.emulators = { nds: '  ', gba: 'C:/emu/mgba.exe' };
    const entries = resolveEmulatorEntries(settings);
    expect(entries).toHaveLength(1);
    expect(entries[0].platform).toBe('gba');
  });
});

describe('resolveNativePortEntries', () => {
  it('retorna vazio quando nenhum port nativo configurado', () => {
    const settings = defaultSettings();
    expect(resolveNativePortEntries(settings)).toEqual([]);
  });

  it('resolve ports nativos conhecidos pelo portId', () => {
    const settings = defaultSettings();
    settings.paths.nativePorts = {
      gen4recomp: 'C:/recomps/nativeplat.exe',
      ssrecomp: 'C:/recomps/ssrecomp.exe',
    };
    const entries = resolveNativePortEntries(settings);
    expect(entries).toHaveLength(2);
    expect(entries.find(p => p.portId === 'gen4recomp')?.portId).toBe('gen4recomp');
    expect(entries.find(p => p.portId === 'gen4recomp')?.name).toContain('Gen4Recomp');
    expect(entries.find(p => p.portId === 'ssrecomp')?.portId).toBe('ssrecomp');
    expect(entries.find(p => p.portId === 'ssrecomp')?.name).toContain('ssrecomp');
  });

  it('ignora portIds desconhecidos (nao no catalogo)', () => {
    const settings = defaultSettings();
    settings.paths.nativePorts = { unknownport: 'C:/test.exe' };
    expect(resolveNativePortEntries(settings)).toEqual([]);
  });

  it('carrega features e SHA-1 do catalogo', () => {
    const settings = defaultSettings();
    settings.paths.nativePorts = { ssrecomp: 'C:/recomps/ssrecomp.exe' };
    const entries = resolveNativePortEntries(settings);
    expect(entries[0].features).toContain('widescreen');
    expect(entries[0].features).toContain('60fps');
    expect(entries[0].romSha1).toContain('f8dc38ea20c17541a43b58c5e6d18c1732c7e582');
  });
});

describe('buildRunnerConfig', () => {
  it('inclui nativePorts no config gerado', () => {
    const settings = defaultSettings();
    settings.paths.nativePorts = { gen4recomp: 'C:/recomps/nativeplat.exe' };
    const config = buildRunnerConfig(settings, ['diamond', 'platinum']);
    expect(config.nativePorts).toHaveLength(1);
    expect(config.nativePorts[0].portId).toBe('gen4recomp');
  });

  it('nativePorts vazio quando nada configurado', () => {
    const settings = defaultSettings();
    const config = buildRunnerConfig(settings, ['emerald']);
    expect(config.nativePorts).toEqual([]);
  });

  it('mantem savesDir e emulators funcionando', () => {
    const settings = defaultSettings();
    settings.paths.emulators = { nds: 'C:/emu/melonDS.exe' };
    settings.paths.savesDir = 'C:/my-saves';
    const config = buildRunnerConfig(settings, ['platinum']);
    expect(config.emulators).toHaveLength(1);
    expect(config.savesDir).toBe('C:/my-saves');
  });
});

describe('resolveLaunchTargets', () => {
  it('retorna port nativo primeiro, depois emulador', () => {
    const settings = defaultSettings();
    settings.paths.nativePorts = { gen4recomp: 'C:/recomps/nativeplat.exe' };
    settings.paths.emulators = { nds: 'C:/emu/melonDS.exe' };
    const config = buildRunnerConfig(settings, ['platinum']);
    const targets = resolveLaunchTargets('platinum', 'nds', config);
    expect(targets).toHaveLength(2);
    expect(targets[0].type).toBe('native');
    expect(targets[1].type).toBe('emulator');
  });

  it('retorna apenas emulador quando jogo sem port nativo', () => {
    const settings = defaultSettings();
    settings.paths.emulators = { gba: 'C:/emu/mgba.exe' };
    const config = buildRunnerConfig(settings, ['emerald']);
    const targets = resolveLaunchTargets('emerald', 'gba', config);
    expect(targets).toHaveLength(1);
    expect(targets[0].type).toBe('emulator');
  });

  it('retorna array vazio quando nada configurado', () => {
    const config = defaultRunnerConfig();
    expect(resolveLaunchTargets('platinum', 'nds', config)).toEqual([]);
  });
});

describe('hasConfiguredNativePort', () => {
  it('retorna true quando port nativo configurado', () => {
    const settings = defaultSettings();
    settings.paths.nativePorts = { gen4recomp: 'C:/recomps/nativeplat.exe' };
    const config = buildRunnerConfig(settings, ['platinum']);
    expect(hasConfiguredNativePort('platinum', config)).toBe(true);
  });

  it('retorna false quando port nativo nao configurado', () => {
    const config = defaultRunnerConfig();
    expect(hasConfiguredNativePort('platinum', config)).toBe(false);
  });

  it('retorna false para jogo sem port no catalogo', () => {
    const settings = defaultSettings();
    settings.paths.nativePorts = { gen4recomp: 'C:/recomps/nativeplat.exe' };
    const config = buildRunnerConfig(settings, ['emerald']);
    expect(hasConfiguredNativePort('emerald', config)).toBe(false);
  });
});
