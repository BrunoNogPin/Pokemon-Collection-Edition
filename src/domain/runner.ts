import { z, type infer as Infer } from './validation';

/** Contrato da etapa 3: biblioteca pessoal + emuladores externos. */
export const platformSchema = z.enum(['gb', 'gbc', 'gba', 'nds', '3ds', 'switch'] as const);
export type EmulatorPlatform = Infer<typeof platformSchema>;

export interface EmulatorEntry {
  platform: EmulatorPlatform;
  /** Nome de exibição, ex.: "mGBA". */
  name: string;
  /** Caminho absoluto do executável configurado pelo usuário. */
  executable: string;
  /** Argumentos extras (sem shell — array, nunca string concatenada). */
  args: string[];
}

/** Recursos típicos de ports nativos (recomps) — para exibir na UI. */
export type NativePortFeature =
  | 'widescreen'
  | '60fps'
  | 'dynamic-widescreen'
  | 'upscale-4x'
  | 'save-editor'
  | 'pal-park'
  | 'lan-multiplayer'
  | 'online-relay'
  | 'camera-control'
  | 'speed-control'
  | 'snapshot'
  | 'quick-save';

export interface NativePortEntry {
  /** Identificador do port nativo (ex: 'gen4recomp'). */
  portId: string;
  /** Nome de exibição, ex.: 'Gen4Recomp — Pokémon Platinum'. */
  name: string;
  /** Caminho absoluto do executável configurado pelo usuário. */
  executable: string;
  /** Argumentos; o placeholder {ROM} é substituído pelo caminho da ROM. */
  args: string[];
  /** Recursos oferecidos pelo port. */
  features: NativePortFeature[];
  /** SHA-1(s) dos ROMs compatíveis (validação clean-room). */
  romSha1: string[];
}

/** Alvo de execução — emulador ou port nativo. */
export type RunTarget = EmulatorEntry | NativePortEntry;

export interface LibraryEntry {
  gameId: string;
  /** Caminho absoluto da ROM dumpada pelo usuário. */
  romPath: string;
  platform: EmulatorPlatform;
  completed: boolean;
  playTimeMinutes: number;
}

export interface RunnerConfig {
  schemaVersion: 1;
  emulators: EmulatorEntry[];
  nativePorts: NativePortEntry[];
  library: LibraryEntry[];
  savesDir: string;
}

export const emulatorEntrySchema = z.object({
  platform: platformSchema,
  name: z.string().min(1).max(80),
  executable: z.string().min(1).max(1024),
  args: z.array(z.string().max(512)).max(32),
});

export const nativePortFeatureSchema = z.enum([
  'widescreen', '60fps', 'dynamic-widescreen', 'upscale-4x',
  'save-editor', 'pal-park', 'lan-multiplayer', 'online-relay',
  'camera-control', 'speed-control', 'snapshot', 'quick-save',
] as const);

export const nativePortEntrySchema = z.object({
  portId: z.string().min(1).max(64),
  name: z.string().min(1).max(100),
  executable: z.string().min(1).max(1024),
  args: z.array(z.string().max(512)).max(32),
  features: z.array(nativePortFeatureSchema).max(16),
  romSha1: z.array(z.string().min(40).max(40)).max(8),
});

export const libraryEntrySchema = z.object({
  gameId: z.string().min(1).max(64),
  romPath: z.string().min(1).max(1024),
  platform: platformSchema,
  completed: z.boolean(),
  playTimeMinutes: z.number().int().min(0).max(1_000_000),
});

export const runnerConfigSchema = z.object({
  schemaVersion: z.literal(1),
  emulators: z.array(emulatorEntrySchema).max(16),
  nativePorts: z.array(nativePortEntrySchema).max(16),
  library: z.array(libraryEntrySchema).max(256),
  savesDir: z.string().min(1).max(1024),
});

export const DEFAULT_SAVES_DIR = '<raiz-do-app>/saves';

export function defaultRunnerConfig(): RunnerConfig {
  return { schemaVersion: 1, emulators: [], nativePorts: [], library: [], savesDir: DEFAULT_SAVES_DIR };
}

export function parseRunnerConfig(raw: unknown): RunnerConfig {
  const parsed = runnerConfigSchema.safeParse(raw);
  if (!parsed.success) return defaultRunnerConfig();
  return parsed.data;
}

/** Erros de execução com códigos estáveis para a UI exibir sem vazar detalhes internos. */
export const RUNNER_ERRORS = {
  ROM_MISSING: 'ROM_MISSING',
  ROM_PATH_INVALID: 'ROM_PATH_INVALID',
  EMULATOR_MISSING: 'EMULATOR_MISSING',
  EMULATOR_PATH_INVALID: 'EMULATOR_PATH_INVALID',
  INVALID_ARGS: 'INVALID_ARGS',
  LAUNCH_FAILED: 'LAUNCH_FAILED',
  PLATFORM_NOT_CONFIGURED: 'PLATFORM_NOT_CONFIGURED',
  NATIVE_PORT_MISSING: 'NATIVE_PORT_MISSING',
  NATIVE_PORT_PATH_INVALID: 'NATIVE_PORT_PATH_INVALID',
  ROM_SHA1_MISMATCH: 'ROM_SHA1_MISMATCH',
} as const;

export type RunnerErrorCode =
  | (typeof RUNNER_ERRORS)[keyof typeof RUNNER_ERRORS]
  | 'UNKNOWN';

export interface RunError {
  code: RunnerErrorCode;
  /** Mensagem amigável em PT-BR para exibir ao usuário. */
  message: string;
}

/** Mapeamento de código → mensagem amigável. */
function errorMessage(code: RunnerErrorCode): string {
  switch (code) {
    case RUNNER_ERRORS.ROM_MISSING:
      return 'ROM não encontrada. Verifique o caminho no Configurações.';
    case RUNNER_ERRORS.ROM_PATH_INVALID:
      return 'O arquivo ROM não é um caminho válido.';
    case RUNNER_ERRORS.EMULATOR_MISSING:
      return 'Emulador não configurado para esta plataforma.';
    case RUNNER_ERRORS.EMULATOR_PATH_INVALID:
      return 'O executável do emulador não foi encontrado. Verifique o caminho.';
    case RUNNER_ERRORS.INVALID_ARGS:
      return 'Argumentos inválidos no campo de emulador.';
    case RUNNER_ERRORS.LAUNCH_FAILED:
      return 'Não foi possível iniciar o emulador. Verifique se o caminho está correto.';
    case RUNNER_ERRORS.PLATFORM_NOT_CONFIGURED:
      return 'Nenhum emulador configurado para a plataforma deste jogo.';
    case RUNNER_ERRORS.NATIVE_PORT_MISSING:
      return 'Port nativo não configurado. Configure na tela de Configurações.';
    case RUNNER_ERRORS.NATIVE_PORT_PATH_INVALID:
      return 'O executável do port nativo não foi encontrado. Verifique o caminho.';
    case RUNNER_ERRORS.ROM_SHA1_MISMATCH:
      return 'O SHA-1 da ROM não corresponde ao port nativo configurado. Verifique se o ROM está correto.';
    case 'UNKNOWN':
      return 'Erro desconhecido ao iniciar o jogo.';
    default:
      return 'Erro desconhecido ao iniciar o jogo.';
  }
}

export function runErrorFromCode(code: RunnerErrorCode): RunError {
  return { code, message: errorMessage(code) };
}

/** Plataforma sugerida por jogo (para a UI pré-selecionar o emulador certo). */
export function suggestedPlatform(gameId: string, platformOfGroup: string): EmulatorPlatform {
  const p = platformOfGroup.toLowerCase();
  if (p.includes('game boy color')) return 'gbc';
  if (p.includes('game boy advance')) return 'gba';
  if (p.includes('game boy')) return 'gb';
  if (p.includes('nintendo ds')) return 'nds';
  if (p.includes('3ds')) return '3ds';
  if (p.includes('switch')) return 'switch';
  void gameId;
  return 'gba';
}

// ---------------------------------------------------------------------------
// Ports nativos (recomps) — catálogo estático de ports conhecidos
// ---------------------------------------------------------------------------

export interface NativePortInfo {
  /** Identificador interno do port (ex: 'gen4recomp'). */
  portId: string;
  /** Nome de exibição. */
  name: string;
  /** SHA-1(s) dos ROMs compatíveis (validação clean-room). */
  romSha1: string[];
  /** Recursos oferecidos pelo port. */
  features: NativePortFeature[];
  /** Nome do executável padrão do port. */
  executableName: string;
}

/**
 * Catálogo estático de ports nativos conhecidos.
 * Mapeia gameId → informações do port compatível.
 *
 * Fonte: ssrecomp (ClickingMaster), Gen4Recomp/nativeplat (sohamb117),
 *        EmeraldRecomp, pokerecomp (Decryptu).
 *
 * Aviso: este catálogo contém APENAS metadados — nenhum asset, ROM ou código
 *        proprietário é distribuído. O usuário fornece sua própria ROM legal.
 */
export const nativePortCatalog: Record<string, NativePortInfo> = {
  // Gen 4 — Gen4Recomp / nativeplat (sohamb117)
  diamond: {
    portId: 'gen4recomp',
    name: 'Gen4Recomp — Pokémon Diamond',
    romSha1: ['a46233d8b79a69ea87aa295a0efad5237d02841e'],
    features: ['upscale-4x', 'dynamic-widescreen', 'save-editor', 'pal-park', 'lan-multiplayer', 'speed-control'],
    executableName: 'nativeplat.exe',
  },
  pearl: {
    portId: 'gen4recomp',
    name: 'Gen4Recomp — Pokémon Pearl',
    romSha1: ['99083bf15ec7c6b81b4ba241ee10abd9e80999ac'],
    features: ['upscale-4x', 'dynamic-widescreen', 'save-editor', 'pal-park', 'lan-multiplayer', 'speed-control'],
    executableName: 'nativeplat.exe',
  },
  platinum: {
    portId: 'gen4recomp',
    name: 'Gen4Recomp — Pokémon Platinum',
    romSha1: ['0862ec35b24de5c7e2dcb88c9eea0873110d755c'],
    features: ['upscale-4x', 'dynamic-widescreen', 'save-editor', 'pal-park', 'lan-multiplayer', 'speed-control'],
    executableName: 'nativeplat.exe',
  },
  // Gen 4 — ssrecomp (ClickingMaster) — HG + SS em um único port
  heartgold: {
    portId: 'ssrecomp',
    name: 'ssrecomp — Pokémon HeartGold',
    romSha1: [], // ssrecomp valida internamente; SHA-1 do HG a confirmar
    features: ['widescreen', '60fps', 'dynamic-widescreen'],
    executableName: 'ssrecomp.exe',
  },
  soulsilver: {
    portId: 'ssrecomp',
    name: 'ssrecomp — Pokémon SoulSilver',
    romSha1: ['f8dc38ea20c17541a43b58c5e6d18c1732c7e582'],
    features: ['widescreen', '60fps', 'dynamic-widescreen'],
    executableName: 'ssrecomp.exe',
  },
};

/**
 * Retorna as informações do port nativo compatível com um jogo, se existir.
 * Usado pela UI para indicar disponibilidade de port nativo e por
 * runner-catalog.ts para pré-preencher a configuração.
 */
export function nativePortForGame(gameId: string): NativePortInfo | undefined {
  return nativePortCatalog[gameId];
}

/** Verdadeiro se o jogo tem um port nativo listado no catálogo. */
export function hasNativePort(gameId: string): boolean {
  return gameId in nativePortCatalog;
}

/**
 * Busca informações de port nativo pelo portId (não pelo gameId).
 * Múltiplos jogos podem compartilhar o mesmo portId (ex: diamond/pearl/platinum → gen4recomp).
 * Combina SHA-1s e features de todas as entradas com o mesmo portId.
 */
export function nativePortInfoByPortId(portId: string): NativePortInfo | undefined {
  const matching = Object.values(nativePortCatalog).filter(info => info.portId === portId);
  if (matching.length === 0) return undefined;
  // Merge: combina SHA-1s e features de todos os jogos que compartilham o port
  const romSha1 = Array.from(new Set(matching.flatMap(info => info.romSha1)));
  const features = Array.from(new Set(matching.flatMap(info => info.features))) as NativePortFeature[];
  return {
    portId,
    name: matching[0].name,
    romSha1,
    features,
    executableName: matching[0].executableName,
  };
}
