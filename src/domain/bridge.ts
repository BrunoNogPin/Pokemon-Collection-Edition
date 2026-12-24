import type { AppSettings } from './settings';

export interface EngineInfo {
  id: string;
  name: string;
  version: string;
  license: string;
  sizeMb: number;
  source: string;
  installed: boolean;
}

export interface LauncherError { code?: string; message: string; engineId?: string; engine?: string; sizeMb?: number }
export type Result = { ok: true; engine?: string } | { ok: false; error: LauncherError };

/** API exposta pelo preload; não existe quando a interface roda no navegador. */
export interface LauncherBridge {
  listMusic: () => Promise<string[]>;
  readMusic: (name: string) => Promise<Uint8Array<ArrayBuffer> | null>;
  openMusicFolder: () => Promise<boolean>;
  toggleFullscreen: () => Promise<boolean>;
  applyWindow: (graphics: AppSettings['graphics']) => Promise<boolean>;
  chooseRom: () => Promise<string | null>;
  library: (paths: AppSettings['paths']) => Promise<{ engines: EngineInfo[]; roms: Record<string, string> }>;
  installEngine: (engineId: string) => Promise<Result>;
  launchGame: (request: { gameId: string; paths: AppSettings['paths']; fullscreen: boolean }) => Promise<Result>;
  onGameClosed: (listener: (info: { engine: string; code: number | null }) => void) => () => void;
}

declare global {
  interface Window { launcher?: LauncherBridge }
}
