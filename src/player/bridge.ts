import type { CompanionData, DexEntry } from '../domain/bridge';
import type { TextKey } from '../domain/i18n';
import type { Language } from '../domain/settings';

export interface GameData {
  gameId: string;
  language: Language;
  fullscreen: boolean;
  extension: string;
  rom: Uint8Array<ArrayBuffer>;
  save: Uint8Array<ArrayBuffer> | null;
  state: Uint8Array<ArrayBuffer> | null;
  /** Guardar um estado ao fechar, e o que foi guardado da última vez. */
  quickResume: boolean;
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
  setFullscreen: (value: boolean) => Promise<void>;
  close: () => Promise<void>;
  onFlush: (listener: () => void) => () => void;
}

/** Motor em uso: os três do FullDex e os jogos de Switch. */
export type EngineId = 'ds' | 'gba' | '3ds' | 'switch';
export type OptionPage = 'graphics' | 'video' | 'gameplay' | 'controls';
export interface OverlayInfo { title: string; gameId: string; engine: EngineId; language: Language }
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
export interface EngineCheat { id: string; on: boolean; buttons: string | null }

/** API do menu que aparece sobre os jogos do FullDex e de Switch, exposta por electron/overlay-preload.cjs. */
export interface OverlayBridge {
  info: () => Promise<OverlayInfo | null>;
  act: (name: string, value?: unknown) => Promise<void>;
  companion: () => Promise<CompanionData | null>;
  guide: () => Promise<DexEntry[] | null>;
  onOpen: (listener: (state: { fast: boolean; volume: number; hasState: boolean; options: EngineOption[]; cheats: EngineCheat[]; changed: boolean; keep: boolean }) => void) => () => void;
  /** Texto a mostrar enquanto o jogo reabre ou salva um estado; null quando acaba. */
  onBusy: (listener: (busy: TextKey | null) => void) => () => void;
}

declare global {
  interface Window { player: PlayerBridge; overlay: OverlayBridge }
}
