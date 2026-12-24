import type { DexEntry } from '../domain/bridge';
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
  setFullscreen: (value: boolean) => Promise<void>;
  close: () => Promise<void>;
  onFlush: (listener: () => void) => () => void;
}

declare global {
  interface Window { player: PlayerBridge }
}
