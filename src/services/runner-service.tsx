import { useState, useCallback } from 'react';
import { parseRunnerConfig, runErrorFromCode, type RunnerErrorCode } from '../domain/runner';
import { defaultRunnerConfig } from '../domain/runner';

export type RunState = 'idle' | 'selecting' | 'launching' | 'success' | 'error';

export interface RunnerService {
  config: ReturnType<typeof parseRunnerConfig>;
  runState: RunState;
  runError: RunError | null;
  setRunState: (state: RunState) => void;
  setRunError: (error: RunError | null) => void;
  launchGame: (params: unknown) => Promise<void>;
}

export interface RunError {
  code: RunnerErrorCode;
  message: string;
}

/** Serviço de execução: valida entradas, chama a ponte IPC e mantém estado de UI. */
export function useRunnerService(): RunnerService {
  const [config] = useState<ReturnType<typeof parseRunnerConfig>>(() => parseRunnerConfig(undefined));
  const [runState, setRunState] = useState<RunState>('idle');
  const [runError, setRunError] = useState<RunError | null>(null);

  const launchGame = useCallback(async (params: unknown) => {
    setRunState('launching');
    setRunError(null);

    // 1. Valida estrutura mínima
    if (!params || typeof params !== 'object') {
      setRunState('error');
      setRunError(runErrorFromCode('ROM_MISSING'));
      return;
    }
    const p = params as {
      gameId?: string;
      platform?: string;
      emulatorName?: string;
      executable?: string;
      romPath?: string;
      args?: string[];
      savesDir?: string;
      biosDir?: string;
    };

    if (!p.romPath || typeof p.romPath !== 'string' || p.romPath.length === 0) {
      setRunState('error');
      setRunError(runErrorFromCode('ROM_MISSING'));
      return;
    }

    if (!p.executable || typeof p.executable !== 'string' || p.executable.length === 0) {
      setRunState('error');
      setRunError(runErrorFromCode('EMULATOR_MISSING'));
      return;
    }

    // 2. Chama a ponte IPC (Electron)
    try {
      const result = await window.launcher?.launchGame?.({
        gameId: p.gameId ?? 'unknown',
        platform: p.platform ?? 'gba',
        emulatorName: p.emulatorName ?? 'unknown',
        executable: p.executable,
        romPath: p.romPath,
        args: Array.isArray(p.args) ? p.args : [],
        savesDir: p.savesDir ?? '<raiz-do-app>/saves',
        biosDir: p.biosDir ?? '<pasta-da-bios>',
      });

      if (result && typeof (result as { ok?: boolean }).ok === 'boolean') {
        const r = result as { ok: boolean; error?: RunError };
        if (!r.ok) {
          setRunState('error');
          setRunError(r.error as RunError);
        } else {
          setRunState('success');
        }
      } else {
        // Resultado do navegador (web) → apenas sucesso
        setRunState('success');
      }
    } catch (err: unknown) {
      console.error('[runner] Erro na chamada:', err);
      setRunState('error');
      setRunError(runErrorFromCode('LAUNCH_FAILED'));
    }
  }, []);

  return {
    config,
    runState,
    runError,
    setRunState,
    setRunError,
    launchGame,
  };
}
