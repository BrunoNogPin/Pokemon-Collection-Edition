import { forwardRef, useEffect, useImperativeHandle, useState } from 'react';
import type { LauncherError, PrepareProgress } from '../domain/bridge';
import type { AppSettings } from '../domain/settings';
import type { Game } from '../domain/catalog';
import { music } from '../domain/audio';
import { LoadingScreen } from './LoadingScreen';
import { isTextKey, useI18n, type TextKey } from '../domain/i18n';

type Status = { key: TextKey; values?: Record<string, string | number> } | null;

export interface PlayHandle { play: () => void; restart: () => void }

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
export const PlayAction = forwardRef<PlayHandle, { game: Game; logo?: string; mascot?: string; settings: AppSettings; resumable: boolean; onSettings: (settings: AppSettings) => void; onPlaying: (title: string | null) => void }>(
  function PlayAction({ game, logo, mascot, settings, resumable, onSettings, onPlaying }, ref) {
    const gameId = game.id;
    const [loading, setLoading] = useState<{ game: Game; logo?: string; mascot?: string; resuming: boolean } | null>(null);
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState<Status>(null);
    const { t } = useI18n();
    const [preparing, setPreparing] = useState<PrepareProgress | null>(null);
    const [missing, setMissing] = useState<LauncherError | null>(null);
    const bridge = window.launcher;

    useEffect(() => { setStatus(null); setMissing(null); }, [gameId]);
    useEffect(() => bridge?.onGameClosed(({ engine, code }) => {
      setStatus(code === 0 || code === null ? null : { key: 'closedWithError', values: { engine, code } });
    }), [bridge]);

    useEffect(() => bridge?.onPrepareProgress(progress => setPreparing(progress)), [bridge]);
    const mine = preparing?.gameId === gameId ? preparing : null;

    const play = async (fresh = false) => {
      if (!bridge || busy || (mine && !mine.done)) return;
      setBusy(true);
      try {
        // Sem o arquivo do jogo, o próprio botão abre a escolha.
        if (missing?.code === 'ROM_MISSING') {
          const file = await bridge.chooseRom();
          if (!file) return;
          onSettings({ ...settings, paths: { ...settings.paths, roms: { ...settings.paths.roms, [gameId]: file } } });
          setMissing(null);
          setStatus({ key: 'gameChosen' });
          return;
        }
        if (missing?.engineId) {
          setStatus({ key: 'downloading' });
          const installed = await bridge.installEngine(missing.engineId);
          if (!installed.ok) { setStatus({ key: 'installFailed' }); return; }
          setMissing(null);
        }
        setStatus({ key: 'opening' });
        setLoading({ game, logo, mascot, resuming: resumable && !fresh });
        music.setGameRunning(true);
        onPlaying(game.title);
        const result = await bridge.launchGame({
          gameId,
          paths: settings.paths,
          language: settings.language,
          fullscreen: settings.graphics.screenMode !== 'windowed',
          quickResume: settings.quickResume,
          fresh,
        });
        if (result.ok) {
          // Mantém o carregamento até a janela do jogo cobrir o launcher.
          await new Promise(resolve => window.setTimeout(resolve, 3500));
          setStatus(null);
          return;
        }
        music.setGameRunning(false);
        onPlaying(null);
        if (result.error.code === 'NEEDS_PREPARE') {
          setStatus(await bridge.prepareGame({ gameId, paths: settings.paths }) ? null : { key: 'prepareBusy' });
          return;
        }
        const { code, engine, sizeMb } = result.error;
        setStatus({ key: isTextKey(code) ? code : 'LAUNCH_FAILED', values: { engine: engine ?? '', size: sizeMb ?? '' } });
        setMissing(result.error.code === 'ENGINE_MISSING' || result.error.code === 'ROM_MISSING' ? result.error : null);
      } catch {
        music.setGameRunning(false);
        onPlaying(null);
        setStatus({ key: 'unexpected' });
      } finally {
        setBusy(false);
        setLoading(null);
      }
    };

    useImperativeHandle(ref, () => ({ play: () => { void play(); }, restart: () => { if (resumable && !missing) void play(true); } }));

    return (
      <div className="action-row">
        {mine && !mine.done && <progress className="prepare-bar" max={100} value={mine.percent} />}
        {loading && <LoadingScreen {...loading} message="opening" />}
        <button type="button" className="play-button" style={accentStyle(game.accent)} onClick={() => void play()} disabled={!bridge || busy || (mine !== null && !mine.done)}>
          {mine && !mine.done ? `${mine.percent ?? 0}%` : t(missing ? (missing.code === 'ROM_MISSING' ? 'chooseRom' : 'installAndPlay') : resumable ? 'continueGame' : 'play')}
        </button>
        {resumable && !missing && <button type="button" className="fresh-button" onClick={() => void play(true)} disabled={busy}>{t('startFresh')}</button>}
        <span className="action-hint" role="status">
          {!bridge ? t('desktopOnly') : status ? t(status.key, status.values)
            : mine && (mine.done ? t(mine.error ? 'prepareFailed' : 'prepareDone') : t('preparing', { percent: mine.percent ?? 0 }))}
        </span>
      </div>
    );
  },
);
