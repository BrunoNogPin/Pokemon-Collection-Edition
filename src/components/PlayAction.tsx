import { forwardRef, useEffect, useImperativeHandle, useState } from 'react';
import type { LauncherError } from '../domain/bridge';
import type { AppSettings } from '../domain/settings';
import type { Game } from '../domain/catalog';
import { music } from '../domain/audio';
import { LoadingScreen } from './LoadingScreen';
import { isTextKey, useI18n, type TextKey } from '../domain/i18n';

type Status = { key: TextKey; values?: Record<string, string | number> } | null;

export interface PlayHandle { play: () => void }

/** Cor da versão no botão, com texto claro ou escuro conforme o contraste. */
function accentStyle(accent: string) {
  const [r, g, b] = [1, 3, 5].map(start => {
    const channel = parseInt(accent.slice(start, start + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return { background: accent, color: luminance > 0.22 ? '#0b1b1a' : '#ffffff' };
}

/** Botão Jogar: abre o jogo e, se faltar o motor, oferece instalar. */
export const PlayAction = forwardRef<PlayHandle, { game: Game; logo?: string; mascot?: string; settings: AppSettings }>(
  function PlayAction({ game, logo, mascot, settings }, ref) {
    const gameId = game.id;
    const [loading, setLoading] = useState<{ game: Game; logo?: string; mascot?: string } | null>(null);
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
        setLoading({ game, logo, mascot });
        music.setGameRunning(true);
        const result = await bridge.launchGame({
          gameId,
          paths: settings.paths,
          fullscreen: settings.graphics.screenMode !== 'windowed',
        });
        if (result.ok) {
          // Mantém o carregamento até a janela do jogo cobrir o launcher.
          await new Promise(resolve => window.setTimeout(resolve, 3500));
          setStatus(null);
          return;
        }
        music.setGameRunning(false);
        const { code, engine, sizeMb } = result.error;
        setStatus({ key: isTextKey(code) ? code : 'LAUNCH_FAILED', values: { engine: engine ?? '', size: sizeMb ?? '' } });
        setMissing(result.error.code === 'ENGINE_MISSING' ? result.error : null);
      } catch {
        music.setGameRunning(false);
        setStatus({ key: 'unexpected' });
      } finally {
        setBusy(false);
        setLoading(null);
      }
    };

    useImperativeHandle(ref, () => ({ play: () => { void play(); } }));

    return (
      <div className="action-row">
        {loading && <LoadingScreen {...loading} message="opening" />}
        <button type="button" className="play-button" style={accentStyle(game.accent)} onClick={() => void play()} disabled={!bridge || busy}>
          {t(missing ? 'installAndPlay' : 'play')}
        </button>
        <span className="action-hint" role="status">
          {bridge ? status && t(status.key, status.values) : t('desktopOnly')}
        </span>
      </div>
    );
  },
);
