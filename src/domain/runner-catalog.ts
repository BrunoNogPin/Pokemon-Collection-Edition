import type { EmulatorEntry, EmulatorPlatform, LibraryEntry, NativePortEntry, NativePortFeature, NativePortInfo, RunnerConfig } from './runner';
import { suggestedPlatform, nativePortForGame, nativePortInfoByPortId } from './runner';
import type { AppSettings } from './settings';

/** Plataforma sugerida por jogo (reposito do contrato runner.ts). */
export function platformForGame(groupPlatform: string, gameId: string): EmulatorPlatform {
  return suggestedPlatform(gameId, groupPlatform);
}

/** Converte settings.paths.emulators (Record<string, string>) para o contrato EmulatorEntry[]. */
export function resolveEmulatorEntries(settings: Pick<AppSettings, 'paths'>): EmulatorEntry[] {
  const emulators: EmulatorEntry[] = [];
  const slots = [
    { platform: 'gb' as const, name: 'Game Boy' },
    { platform: 'gbc' as const, name: 'Game Boy Color' },
    { platform: 'gba' as const, name: 'Game Boy Advance' },
    { platform: 'nds' as const, name: 'Nintendo DS' },
    { platform: '3ds' as const, name: 'Nintendo 3DS' },
    { platform: 'switch' as const, name: 'Nintendo Switch' },
  ];
  for (const slot of slots) {
    const executable = settings.paths?.emulators?.[slot.platform];
    if (executable && typeof executable === 'string' && executable.trim().length > 0) {
      emulators.push({
        platform: slot.platform,
        name: slot.name,
        executable: executable.trim(),
        args: [],
      });
    }
  }
  return emulators;
}

/** Converte settings.paths.nativePorts (Record<string, string>) para NativePortEntry[]. */
export function resolveNativePortEntries(settings: Pick<AppSettings, 'paths'>): NativePortEntry[] {
  const ports: NativePortEntry[] = [];
  const paths = settings.paths?.nativePorts ?? {};
  for (const [portId, executable] of Object.entries(paths)) {
    if (typeof executable === 'string' && executable.trim().length > 0) {
      const info = nativePortInfoByPortId(portId);
      if (info) {
        ports.push({
          portId,
          name: info.name,
          executable: executable.trim(),
          args: [],
          features: info.features,
          romSha1: info.romSha1,
        });
      }
    }
  }
  return ports;
}

/** Gera o RunnerConfig a partir das configurações do launcher. */
export function buildRunnerConfig(settings: AppSettings, gameIds: string[]): RunnerConfig {
  return {
    schemaVersion: 1,
    emulators: resolveEmulatorEntries(settings),
    nativePorts: resolveNativePortEntries(settings),
    library: resolveLibraryEntries(gameIds, settings.paths?.roms),
    savesDir: settings.paths?.savesDir ?? '<raiz-do-app>/saves',
  };
}

/** Converte a coleção do catálogo para LibraryEntry[],associando a plataforma sugerida e a ROM configurada. */
export function resolveLibraryEntries(gameIds: string[], roms?: Record<string, string>): LibraryEntry[] {
  return gameIds.map(gameId => ({
    gameId,
    platform: 'gba', // placeholder; será sobrescrito pelo catalog upstream
    romPath: (roms && roms[gameId]) ? roms[gameId] : '',
    completed: false,
    playTimeMinutes: 0,
  }));
}

// ---------------------------------------------------------------------------
// Resolução de alvos de lançamento
// ---------------------------------------------------------------------------

/** Um alvo de lançamento disponível para um jogo. */
export interface LaunchTarget {
  type: 'emulator' | 'native';
  label: string;
  executable: string;
  args: string[];
  features?: NativePortFeature[];
}

/**
 * Retorna todos os alvos de lançamento disponíveis para um jogo:
 * - Port nativo (se configurado e o jogo tem um port no catálogo)
 * - Emulador (se configurado para a plataforma do jogo)
 *
 * A UI usa esta lista para oferecer alternâncias ao usuário.
 * Port nativo é listado primeiro quando disponível (experiência superior).
 */
export function resolveLaunchTargets(
  gameId: string,
  platform: EmulatorPlatform,
  config: RunnerConfig,
): LaunchTarget[] {
  const targets: LaunchTarget[] = [];

  // 1. Port nativo (preferido quando disponível)
  const portInfo = nativePortForGame(gameId);
  if (portInfo) {
    const nativeEntry = config.nativePorts.find(p => p.portId === portInfo.portId);
    if (nativeEntry) {
      targets.push({
        type: 'native',
        label: nativeEntry.name,
        executable: nativeEntry.executable,
        args: nativeEntry.args,
        features: nativeEntry.features,
      });
    }
  }

  // 2. Emulador (fallback)
  const emulator = config.emulators.find(e => e.platform === platform);
  if (emulator) {
    targets.push({
      type: 'emulator',
      label: emulator.name,
      executable: emulator.executable,
      args: emulator.args,
    });
  }

  return targets;
}

/** True se o jogo possui um port nativo configurado e pronto para uso. */
export function hasConfiguredNativePort(gameId: string, config: RunnerConfig): boolean {
  const info = nativePortForGame(gameId);
  if (!info) return false;
  return config.nativePorts.some(p => p.portId === info.portId && p.executable.trim().length > 0);
}
