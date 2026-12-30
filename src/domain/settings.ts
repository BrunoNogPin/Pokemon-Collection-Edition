/** Configurações do launcher, guardadas em JSON com versão. */
import { isLook, wasDark, type Look, type Tone } from './theme';

const LANGUAGE_CODES = ['pt-BR', 'en', 'es', 'ja'] as const;
export type Language = (typeof LANGUAGE_CODES)[number];
export type ScreenMode = 'windowed' | 'fullscreen' | 'borderless';
/** Padrão: o botão de baixo confirma. Nintendo: o da direita. */
export type PadLayout = 'standard' | 'nintendo';
export type BoxArtRegion = 'american' | 'japanese';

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
  /** Outras pastas em que o launcher procura jogos, além da dele. */
  romsDirs: string[];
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
  /** Jogos de Game Boy pelo nosso FullDex, em tela larga e com as opções novas, ou pelo núcleo do launcher. */
  gameBoyMode: 'wide' | 'classic';
  padLayout: PadLayout;
  /** Telas no estilo de cada jogo; desligado, o visual único do launcher. */
  look: Look;
  /** Painéis claros ou escuros, em qualquer tema. */
  tone: Tone;
  /** Permissão para usar cheats: a de cada jogo ou, sem escolha própria, a geral. */
  cheats: { all: boolean; games: Record<string, boolean> };
  /** Mostrar no Discord o que se joga. */
  presence: boolean;
  /** Tamanho dos textos e botões do launcher, em %. Até a versão 0.3 ficava em uiScale, em que o 100 de agora era 80. */
  uiSize: number;
}

/**
 * Próximo valor de "Cheats em todos os jogos": desligado, a escolha de cada jogo (own, se houver) e ligado.
 * As escolhas de cada jogo voltam ao passar por elas de novo.
 */
export function nextCheats(now: 'off' | 'mixed' | 'on', own: AppSettings['cheats'] | null, step: number): AppSettings['cheats'] {
  const values = [{ all: false, games: {} }, ...(own ? [own] : []), { all: true, games: {} }];
  const at = now === 'off' ? 0 : now === 'on' ? values.length - 1 : 1;
  return values[(at + step + values.length) % values.length];
}
export const cheatsAllowed = ({ cheats }: Pick<AppSettings, 'cheats'>, gameId: string) => cheats.games[gameId] ?? cheats.all;

/**
 * Número do cadastro do launcher no Discord, um só para todos: quem usa não entra em conta nenhuma. Não é segredo.
 */
export const DISCORD_APP = '1587162006081765540';
export const MAX_FOLDERS = 20;

export const UI_SCALE = { min: 70, max: 200, step: 10 };
const clampScale = (scale: number) => Math.min(UI_SCALE.max, Math.max(UI_SCALE.min, Math.round(scale / UI_SCALE.step) * UI_SCALE.step));
/** Próximo tamanho; passo 0 volta ao normal. */
export const nextScale = (scale: number, step: number) =>
  (step === 0 ? 100 : clampScale(scale + step * UI_SCALE.step));

export const EMULATOR_SLOTS = [
  { platform: 'gba', label: 'Game Boy / GBC / GBA', suggestion: 'mGBA' },
  { platform: 'nds', label: 'Nintendo DS', suggestion: 'FullDex' },
  { platform: '3ds', label: 'Nintendo 3DS', suggestion: 'FullDex' },
  // Sem motor próprio: só abre com o emulador que a pessoa escolher.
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
    gameBoyMode: 'wide',
    padLayout: 'standard',
    look: 'dynamic',
    tone: 'light',
    cheats: { all: false, games: {} },
    presence: true,
    uiSize: 100,
    audio: { effects: true, music: true, volume: 50 },
    paths: { romsDirs: [], savesDir: 'saves', emulators: {}, roms: {}, biosDir: '' },
  };
}

export function parseSettings(raw: unknown): AppSettings {
  const fallback = defaultSettings();
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
  const record = raw as Record<string, unknown>;
  if (record.schemaVersion !== 1) return fallback;
  // Validação tolerante por seção: seção inválida volta ao padrão, sem zerar o resto.
  const out: AppSettings = structuredClone(fallback);
  out.language = LANGUAGE_CODES.find(code => code === record.language) ?? fallback.language;
  if (typeof record.quickResume === 'boolean') out.quickResume = record.quickResume;
  if (record.gameBoyMode === 'classic') out.gameBoyMode = 'classic';
  if (isLook(record.look)) out.look = record.look;
  else if (record.gameLook === false) out.look = 'classic'; // até a 0.7.1 era só ligar ou desligar
  // Até a 0.9.0 cada tema era só claro ou só escuro: quem fixou um escuro continua com ele.
  out.tone = record.tone === 'dark' || (record.tone !== 'light' && wasDark(out.look)) ? 'dark' : 'light';
  if (record.padLayout === 'nintendo') out.padLayout = 'nintendo';
  const c = record.cheats as Record<string, unknown> | undefined;
  if (c && typeof c === 'object') {
    if (typeof c.all === 'boolean') out.cheats.all = c.all;
    if (c.games && typeof c.games === 'object') out.cheats.games = Object.fromEntries(Object.entries(c.games).filter(([id, value]) => id.length <= 64 && typeof value === 'boolean'));
  }
  // O "discord" gravado até a 0.10.0 vinha desligado e não valia: agora começa ligado.
  if (typeof record.presence === 'boolean') out.presence = record.presence;
  if (typeof record.uiSize === 'number' && Number.isFinite(record.uiSize)) out.uiSize = clampScale(record.uiSize);
  // Quem nunca mexeu no tamanho recebe o padrão novo; quem escolheu um continua vendo o mesmo.
  else if (typeof record.uiScale === 'number' && Number.isFinite(record.uiScale) && record.uiScale !== 100) out.uiSize = clampScale(record.uiScale / 0.8);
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
    // Até a 0.9.0 era uma pasta só, em romsDir.
    const folders = Array.isArray(p.romsDirs) ? p.romsDirs : [p.romsDir];
    out.paths.romsDirs = [...new Set(folders.filter((folder): folder is string => typeof folder === 'string' && folder !== '' && folder.length <= 1024 && !folder.startsWith('<')))].slice(0, MAX_FOLDERS);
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
