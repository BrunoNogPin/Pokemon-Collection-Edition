import type { CompanionData, DexEntry, GiveResult, WantedItem } from '../domain/bridge';
import type { TextKey } from '../domain/i18n';
import type { Language, PadLayout } from '../domain/settings';
import type { Look, Tone } from '../domain/theme';

export interface GameData {
  gameId: string;
  language: Language;
  padLayout?: PadLayout;
  /** Tamanho da interface, em %. */
  uiSize?: number;
  look?: Look;
  tone?: Tone;
  fullscreen: boolean;
  extension: string;
  rom: Uint8Array<ArrayBuffer>;
  save: Uint8Array<ArrayBuffer> | null;
  state: Uint8Array<ArrayBuffer> | null;
  /** Guardar um estado ao fechar, e o que foi guardado da última vez. */
  quickResume: boolean;
  /** Cheats permitidos nas Configurações. */
  cheats: boolean;
  resume: Uint8Array<ArrayBuffer> | null;
}

/** API da janela do jogo, exposta por electron/player-preload.cjs. */
export interface PlayerBridge {
  game: () => Promise<GameData>;
  writeSave: (data: Uint8Array) => Promise<boolean>;
  writeState: (data: Uint8Array) => Promise<boolean>;
  writeResume: (data: Uint8Array) => Promise<boolean>;
  /** Fichas da Pokédex deste jogo. */
  guide: () => Promise<DexEntry[] | null>;
  /** Equipe, mochila, local e caixas; sem a memória do jogo, do último save. */
  companion: (wram: Uint8Array | null) => Promise<CompanionData | null>;
  /** Cheat: muda a mochila. changes: o que gravar na memória do jogo. */
  give: (wram: Uint8Array, items: WantedItem[]) => Promise<GiveResult & { changes?: { offset: number; bytes: Uint8Array }[] }>;
  setFullscreen: (value: boolean) => Promise<void>;
  /** A janela entrou ou saiu da tela cheia. */
  onFullscreen: (listener: (value: boolean) => void) => () => void;
  close: () => Promise<void>;
  onFlush: (listener: () => void) => () => void;
}

/** Motor em uso: os três do FullDex e os jogos de Switch. */
export type EngineId = 'ds' | 'gba' | '3ds' | 'switch';
export type OptionPage = 'graphics' | 'video' | 'gameplay' | 'controls' | 'advanced';
export interface OverlayInfo { title: string; gameId: string; engine: EngineId; language: Language; padLayout?: PadLayout; uiSize?: number; look?: Look; tone?: Tone; cheats: boolean }
export interface EngineOption {
  id: string;
  page: OptionPage;
  values: string[];
  value: string;
  /** O que vale no jogo aberto. */
  saved: string;
  /** Nome de cada valor: um texto do i18n ou o próprio texto a mostrar. */
  labels?: string[];
  /** Quando a mudança passa a valer, se não for na hora. */
  note?: string;
}
/** Tecla e botão de cada ação do jogo; o botão é contado pela posição, e null quer dizer que a ação não tem um. */
export type EngineControls = Record<string, { key: string; pad: number | null }>;
export interface ControlChange { action: string; kind: 'key' | 'pad'; value: string | number }
export interface EngineCheat { id: string; on: boolean; buttons: string | null }

/** API do menu que aparece sobre os jogos do FullDex e de Switch, exposta por electron/overlay-preload.cjs. */
export interface OverlayBridge {
  info: () => Promise<OverlayInfo | null>;
  act: (name: string, value?: unknown) => Promise<void>;
  companion: () => Promise<CompanionData | null>;
  guide: () => Promise<DexEntry[] | null>;
  /** Cheat: muda a mochila, na memória ou (3DS e Switch) reabrindo o jogo do último save. */
  give: (items: WantedItem[]) => Promise<GiveResult>;
  onOpen: (listener: (state: { fast: boolean; volume: number; hasState: boolean; options: EngineOption[]; cheats: EngineCheat[]; controls: EngineControls | null; changed: boolean; keep: boolean; fullscreen: boolean }) => void) => () => void;
  /** Controles depois de uma troca; refused: a ação que ficou como estava, porque o menu usa aquela tecla ou botão. */
  onControls: (listener: (state: { controls: EngineControls | null; changed: boolean; refused: string | null }) => void) => () => void;
  onFullscreen: (listener: (value: boolean) => void) => () => void;
  /** Texto a mostrar enquanto o jogo reabre ou salva um estado; null quando acaba. */
  onBusy: (listener: (busy: TextKey | null) => void) => () => void;
}

declare global {
  interface Window { player: PlayerBridge; overlay: OverlayBridge }
}
