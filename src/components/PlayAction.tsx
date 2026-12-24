import { forwardRef, useEffect, useImperativeHandle, useState } from 'react';
import type { LauncherError } from '../domain/bridge';
import type { AppSettings } from '../domain/settings';

export interface PlayHandle { play: () => void }

/** Botão Jogar: abre o jogo e, se faltar o motor, oferece instalar. */
export const PlayAction = forwardRef<PlayHandle, { gameId: string; settings: AppSettings }>(
  function PlayAction({ gameId, settings }, ref) {
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState('');
    const [missing, setMissing] = useState<LauncherError | null>(null);
    const bridge = window.launcher;

    useEffect(() => { setStatus(''); setMissing(null); }, [gameId]);
    useEffect(() => bridge?.onGameClosed(({ engine, code }) => {
      setStatus(code === 0 || code === null ? '' : `O ${engine} fechou com erro (código ${code}).`);
    }), [bridge]);

    const play = async () => {
      if (!bridge || busy) return;
      setBusy(true);
      try {
        if (missing?.engineId) {
          setStatus('Baixando e conferindo… isso pode levar alguns minutos.');
          const installed = await bridge.installEngine(missing.engineId);
          if (!installed.ok) { setStatus(installed.error.message); return; }
          setMissing(null);
        }
        setStatus('Abrindo…');
        const result = await bridge.launchGame({
          gameId,
          paths: settings.paths,
          fullscreen: settings.graphics.screenMode !== 'windowed',
        });
        if (result.ok) { setStatus(''); return; }
        setStatus(result.error.message);
        setMissing(result.error.code === 'ENGINE_MISSING' ? result.error : null);
      } catch {
        setStatus('Falha inesperada ao abrir o jogo.');
      } finally {
        setBusy(false);
      }
    };

    useImperativeHandle(ref, () => ({ play: () => { void play(); } }));

    return (
      <div className="action-row">
        <button type="button" className="play-button" onClick={() => void play()} disabled={!bridge || busy}>
          {missing ? 'Instalar e jogar' : 'Jogar'}
        </button>
        <span className="action-hint" role="status">
          {bridge ? status : 'Abrir jogos só funciona no aplicativo de desktop.'}
        </span>
      </div>
    );
  },
);
