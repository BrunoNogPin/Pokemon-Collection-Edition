import { z, type infer as Infer } from './validation';

/**
 * Configurações do launcher (etapa 3): idioma, gráficos, letterbox,
 * caminhos de ROMs/emuladores. Persistido em JSON versionado.
 */

export const languageSchema = z.enum(['pt-BR', 'en', 'es', 'ja'] as const);
export type Language = Infer<typeof languageSchema>;

export const screenModeSchema = z.enum(['windowed', 'fullscreen', 'borderless'] as const);
export type ScreenMode = Infer<typeof screenModeSchema>;

export const boxArtSchema = z.enum(['american', 'japanese'] as const);
export type BoxArtRegion = Infer<typeof boxArtSchema>;

export interface GraphicsSettings {
  resolution: string;
  screenMode: ScreenMode;
  boxArt: BoxArtRegion;
  crtFilter: boolean;
  bilinearFiltering: boolean;
  aspectRatio: string;
}

export interface LetterboxSettings {
  /** Preenchimento das barras laterais no modo 4:3: cor sólida ou arte. */
  fill: string;
  enabled: boolean;
}

export interface AudioSettings {
  effects: boolean;
  music: boolean;
  /** 0 a 100. */
  volume: number;
}

export interface PathSettings {
  romsDir: string;
  savesDir: string;
  emulators: Record<string, string>;
  /** Caminho absoluto da ROM de cada jogo, indexado por gameId. */
  roms: Record<string, string>;
  biosDir: string;
}

export interface AppSettings {
  schemaVersion: 1;
  language: Language;
  graphics: GraphicsSettings;
  letterbox: LetterboxSettings;
  paths: PathSettings;
  audio: AudioSettings;
  /** Reabrir o jogo de onde parou. */
  quickResume: boolean;
  /** Tamanho dos textos e botões do launcher, em %. */
  uiScale: number;
}

export const UI_SCALE = { min: 60, max: 160, step: 10 };
/** Próximo tamanho; passo 0 volta ao normal. */
export const nextScale = (scale: number, step: number) =>
  (step === 0 ? 100 : Math.min(UI_SCALE.max, Math.max(UI_SCALE.min, scale + step * UI_SCALE.step)));

export const graphicsSchema = z.object({
  resolution: z.string().min(1).max(32),
  screenMode: screenModeSchema,
  boxArt: boxArtSchema,
  crtFilter: z.boolean(),
  bilinearFiltering: z.boolean(),
  aspectRatio: z.string().min(1).max(16),
});

export const letterboxSchema = z.object({
  fill: z.string().min(1).max(64),
  enabled: z.boolean(),
});

export const pathsSchema = z.object({
  romsDir: z.string().min(1).max(1024),
  savesDir: z.string().min(1).max(1024),
  emulators: z.object({}),
  roms: z.object({}),
  biosDir: z.string().min(1).max(1024),
});

export const appSettingsSchema = z.object({
  schemaVersion: z.literal(1),
  language: languageSchema,
  graphics: graphicsSchema,
  letterbox: letterboxSchema,
  paths: pathsSchema,
});

export const EMULATOR_SLOTS = [
  { platform: 'gba', label: 'Game Boy / GBC / GBA', suggestion: 'mGBA' },
  { platform: 'nds', label: 'Nintendo DS', suggestion: 'melonDS' },
  { platform: '3ds', label: 'Nintendo 3DS', suggestion: 'Azahar' },
  { platform: 'switch', label: 'Nintendo Switch', suggestion: '—' },
] as const;

export function defaultSettings(): AppSettings {
  return {
    schemaVersion: 1,
    language: 'pt-BR',
    graphics: {
      resolution: '1280x720',
      screenMode: 'windowed',
      boxArt: 'american',
      crtFilter: false,
      bilinearFiltering: true,
      aspectRatio: '16:9',
    },
    letterbox: { fill: '#0b1b1a', enabled: true },
    quickResume: true,
    uiScale: 100,
    audio: { effects: true, music: true, volume: 50 },
    paths: { romsDir: '', savesDir: 'saves', emulators: {}, roms: {}, biosDir: '' },
  };
}

export function parseSettings(raw: unknown): AppSettings {
  const fallback = defaultSettings();
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
  const record = raw as Record<string, unknown>;
  if (record.schemaVersion !== 1) return fallback;
  // Validação tolerante por seção: seção inválida volta ao padrão, sem zerar o resto.
  const out: AppSettings = structuredClone(fallback);
  const language = languageSchema.safeParse(record.language);
  if (language.success) out.language = language.data;
  if (typeof record.quickResume === 'boolean') out.quickResume = record.quickResume;
  if (typeof record.uiScale === 'number' && record.uiScale % UI_SCALE.step === 0) {
    out.uiScale = Math.min(UI_SCALE.max, Math.max(UI_SCALE.min, record.uiScale));
  }
  const g = record.graphics as Record<string, unknown> | undefined;
  if (g && typeof g === 'object') {
    if (typeof g.resolution === 'string' && g.resolution.length <= 32) out.graphics.resolution = g.resolution;
    if (g.screenMode === 'windowed' || g.screenMode === 'fullscreen' || g.screenMode === 'borderless') out.graphics.screenMode = g.screenMode;
    if (g.boxArt === 'american' || g.boxArt === 'japanese') out.graphics.boxArt = g.boxArt;
    if (typeof g.crtFilter === 'boolean') out.graphics.crtFilter = g.crtFilter;
    if (typeof g.bilinearFiltering === 'boolean') out.graphics.bilinearFiltering = g.bilinearFiltering;
    if (typeof g.aspectRatio === 'string' && g.aspectRatio.length <= 16) out.graphics.aspectRatio = g.aspectRatio;
  }
  const a = record.audio as Record<string, unknown> | undefined;
  if (a && typeof a === 'object') {
    if (typeof a.effects === 'boolean') out.audio.effects = a.effects;
    if (typeof a.music === 'boolean') out.audio.music = a.music;
    if (typeof a.volume === 'number' && a.volume >= 0 && a.volume <= 100) out.audio.volume = a.volume;
  }
  const l = record.letterbox as Record<string, unknown> | undefined;
  if (l && typeof l === 'object') {
    if (typeof l.fill === 'string' && l.fill.length <= 64) out.letterbox.fill = l.fill;
    if (typeof l.enabled === 'boolean') out.letterbox.enabled = l.enabled;
  }
  const p = record.paths as Record<string, unknown> | undefined;
  if (p && typeof p === 'object') {
    if (typeof p.romsDir === 'string' && p.romsDir.length <= 1024 && !p.romsDir.startsWith('<')) out.paths.romsDir = p.romsDir;
    if (typeof p.savesDir === 'string' && p.savesDir.length <= 1024 && !p.savesDir.startsWith('<')) out.paths.savesDir = p.savesDir;
    if (typeof p.biosDir === 'string' && p.biosDir.length <= 1024 && !p.biosDir.startsWith('<')) out.paths.biosDir = p.biosDir;
    if (p.emulators && typeof p.emulators === 'object' && !Array.isArray(p.emulators)) {
      const emus: Record<string, string> = {};
      for (const [k, v] of Object.entries(p.emulators as Record<string, unknown>)) {
        if (typeof v === 'string' && v.length <= 1024) emus[k] = v;
      }
      out.paths.emulators = emus;
    }
    if (p.roms && typeof p.roms === 'object' && !Array.isArray(p.roms)) {
      const roms: Record<string, string> = {};
      for (const [k, v] of Object.entries(p.roms as Record<string, unknown>)) {
        if (typeof v === 'string' && v.length <= 1024) roms[k] = v;
      }
      out.paths.roms = roms;
    }
  }
  return out;
}
