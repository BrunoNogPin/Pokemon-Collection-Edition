import { forwardRef, useEffect, useImperativeHandle, useState } from 'react';
import type { LauncherError } from '../domain/bridge';
import type { AppSettings } from '../domain/settings';
import { isTextKey, useI18n, type TextKey } from '../domain/i18n';

type Status = { key: TextKey; values?: Record<string, string | number> } | null;

export interface PlayHandle { play: () => void }

/** Botão Jogar: abre o jogo e, se faltar o motor, oferece instalar. */
export const PlayAction = forwardRef<PlayHandle, { gameId: string; settings: AppSettings }>(
  function PlayAction({ gameId, settings }, ref) {
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState<Status>(null);
    const { t } = useI18n();
    const [missing, setMissing] = useState<LauncherError | null>(null);
    const bridge = window.launcher;

    useEffect(() => { setStatus(null); setMissing(null); }, [gameId]);
    useEffect(() => bridge?.onGameClosed(({ engine, code }) => {
      setStatus(code === 0 || code === null ? null : { key: 'closedWithError', values: { engine, code } });
    }), [bridge]);

    const play = async () => {
      if (!bridge || busy) return;
      setBusy(true);
      try {
        if (missing?.engineId) {
          setStatus({ key: 'downloading' });
          const installed = await bridge.installEngine(missing.engineId);
          if (!installed.ok) { setStatus({ key: 'installFailed' }); return; }
          setMissing(null);
        }
        setStatus({ key: 'opening' });
        const result = await bridge.launchGame({
          gameId,
          paths: settings.paths,
          fullscreen: settings.graphics.screenMode !== 'windowed',
        });
        if (result.ok) { setStatus(null); return; }
        const { code, engine, sizeMb } = result.error;
        setStatus({ key: isTextKey(code) ? code : 'LAUNCH_FAILED', values: { engine: engine ?? '', size: sizeMb ?? '' } });
        setMissing(result.error.code === 'ENGINE_MISSING' ? result.error : null);
      } catch {
        setStatus({ key: 'unexpected' });
      } finally {
        setBusy(false);
      }
    };

    useImperativeHandle(ref, () => ({ play: () => { void play(); } }));

    return (
      <div className="action-row">
        <button type="button" className="play-button" onClick={() => void play()} disabled={!bridge || busy}>
          {t(missing ? 'installAndPlay' : 'play')}
        </button>
        <span className="action-hint" role="status">
          {bridge ? status && t(status.key, status.values) : t('desktopOnly')}
        </span>
      </div>
    );
  },
);
