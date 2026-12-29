import { forwardRef, useEffect, useImperativeHandle, useState } from 'react';
import type { LauncherError, PrepareProgress } from '../domain/bridge';
import { cheatsAllowed, type AppSettings } from '../domain/settings';
import type { Game } from '../domain/catalog';
import { music } from '../domain/audio';
import { connectedPads, type Device } from '../domain/input';
import { Icon } from './Icon';
import { keyNames } from './ui';
import { LoadingScreen } from './LoadingScreen';
import { isTextKey, useI18n, type TextKey } from '../domain/i18n';

/** O que falta e o próprio botão Jogar resolve. */
const CHOOSE_FILE = ['ROM_MISSING', 'SWITCH_FILE_MISSING', 'SWITCH_NEEDS_OPEN_COPY', 'OTHER_GAME_FILE', 'OTHER_VERSION', 'PREPARE_FAILED'];
/** Depois disto, a tela de carregamento explica a demora. */
const LONG_WAIT_MS = 12_000;
const FIXABLE = ['ENGINE_MISSING', 'EMULATOR_MISSING', ...CHOOSE_FILE];

type Status = { key: TextKey; values?: Record<string, string | number> } | null;

export interface PlayHandle { play: () => void; restart: () => void }

/** Botão Jogar: abre o jogo e, se faltar o motor, oferece instalar. */
export const PlayAction = forwardRef<PlayHandle, { game: Game; logo?: string; mascot?: string; device: Device; settings: AppSettings; resumable: boolean; onSettings: (settings: AppSettings) => void; onPlaying: (title: string | null) => void }>(
  function PlayAction({ game, logo, mascot, device, settings, resumable, onSettings, onPlaying }, ref) {
    const gameId = game.id;
    const [loading, setLoading] = useState<{ game: Game; logo?: string; mascot?: string; resuming: boolean; message: TextKey } | null>(null);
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

    useEffect(() => bridge?.onPrepareProgress(progress => {
      setPreparing(progress);
      // Num jogo de Switch, a causa mais comum é a cópia: o botão oferece trocá-la.
      if (progress.error && progress.version && progress.gameId === gameId) setMissing({ code: 'PREPARE_FAILED', message: '' });
    }), [bridge, gameId]);
    const mine = preparing?.gameId === gameId ? preparing : null;

    const play = async (fresh = false) => {
      if (!bridge || busy || (mine && !mine.done)) return;
      setBusy(true);
      let waiting = 0;
      try {
        // Sem um arquivo que sirva, o próprio botão abre a escolha.
        if (missing?.code && CHOOSE_FILE.includes(missing.code)) {
          const choice = await bridge.chooseRom({ gameId, paths: settings.paths });
          if (!choice) {
            if (missing.code === 'PREPARE_FAILED') setMissing(null); // desistiu de trocar: pode tentar com a mesma cópia
            return;
          }
          if ('error' in choice) { setStatus({ key: isTextKey(choice.error) ? choice.error : 'unexpected', values: { game: game.title, version: choice.version ?? '' } }); return; }
          onSettings({ ...settings, paths: { ...settings.paths, roms: { ...settings.paths.roms, [gameId]: choice.file } } });
          setMissing(null);
          setPreparing(current => (current?.gameId === gameId ? null : current));
          setStatus({ key: 'gameChosen' });
          return;
        }
        if (missing?.code === 'EMULATOR_MISSING') {
          const file = await bridge.chooseProgram();
          if (!file) return;
          onSettings({ ...settings, paths: { ...settings.paths, emulators: { ...settings.paths.emulators, switch: file } } });
          setMissing(null);
          setStatus({ key: 'emulatorChosen' });
          return;
        }
        if (missing?.engineId) {
          setStatus({ key: 'downloading' });
          const installed = await bridge.installEngine(missing.engineId);
          if (!installed.ok) { setStatus({ key: 'installFailed' }); return; }
          setMissing(null);
        }
        setStatus({ key: 'opening' });
        setLoading({ game, logo, mascot, resuming: resumable && !fresh, message: 'opening' });
        waiting = window.setTimeout(() => setLoading(current => current && { ...current, resuming: false, message: 'openingLong' }), LONG_WAIT_MS);
        music.setGameRunning(true);
        onPlaying(game.title);
        const result = await bridge.launchGame({
          gameId,
          paths: settings.paths,
          language: settings.language,
          padLayout: settings.padLayout,
          pad: connectedPads().length > 0,
          uiSize: settings.uiSize,
          look: settings.look,
          tone: settings.tone,
          fullscreen: settings.graphics.screenMode !== 'windowed',
          quickResume: settings.quickResume,
          wideGameBoy: settings.gameBoyMode === 'wide',
          cheats: cheatsAllowed(settings, gameId),
          fresh,
        });
        // A resposta vem quando o jogo já aparece (ou se ele fechou antes disso, com o motivo já na tela).
        if (result.ok) { setStatus(current => (current?.key === 'opening' ? null : current)); return; }
        music.setGameRunning(false);
        onPlaying(null);
        if (result.error.code === 'NEEDS_PREPARE') {
          setStatus(await bridge.prepareGame({ gameId, paths: settings.paths, padLayout: settings.padLayout, notice: { done: t('gameReadyTitle', { game: game.title }), failed: t('gameNotReady', { game: game.title }) } }) ? null : { key: 'prepareBusy' });
          return;
        }
        const { code, engine, sizeMb, version } = result.error;
        setStatus({ key: isTextKey(code) ? code : 'LAUNCH_FAILED', values: { engine: engine ?? '', size: sizeMb ?? '', game: game.title, version: version ?? '' } });
        setMissing(FIXABLE.includes(code ?? '') ? result.error : null);
      } catch {
        music.setGameRunning(false);
        onPlaying(null);
        setStatus({ key: 'unexpected' });
      } finally {
        window.clearTimeout(waiting);
        setBusy(false);
        setLoading(null);
      }
    };

    useImperativeHandle(ref, () => ({ play: () => { void play(); }, restart: () => { if (resumable && !missing) void play(true); } }));

    const message = !bridge ? t('desktopOnly') : status ? t(status.key, status.values)
      : mine && (mine.done ? t(!mine.error ? 'prepareDone' : mine.version ? 'prepareFailedSwitch' : 'prepareFailed', { version: mine.version ?? '' }) : t('preparing', { percent: mine.percent ?? 0 }));
    const label = t(missing ? (CHOOSE_FILE.includes(missing.code ?? '') ? (['PREPARE_FAILED', 'OTHER_VERSION'].includes(missing.code ?? '') ? 'chooseOtherRom' : 'chooseRom') : missing.code === 'EMULATOR_MISSING' ? 'chooseEmulator' : 'installAndPlay') : resumable ? 'continueGame' : 'play');
    return (
      <div className="panel actions">
        {loading && <LoadingScreen {...loading} />}
        <button type="button" tabIndex={-1} className="row is-active play-button" onClick={() => void play()} disabled={!bridge || busy || (mine !== null && !mine.done)}>
          <Icon name="resume" /><span>{label}</span>{mine && !mine.done && <strong>{mine.percent ?? 0}%</strong>}
        </button>
        {resumable && !missing && (
          <button type="button" tabIndex={-1} className="row fresh-button" onClick={() => void play(true)} disabled={busy}>
            <Icon name="restart" /><span>{t('startFresh')}</span><strong><kbd className="key">{keyNames(device, [3], ['R'])[0]}</kbd></strong>
          </button>
        )}
        {mine && !mine.done && <progress className="prepare-bar" max={100} value={mine.percent} />}
        {message && <p role="status">{message}</p>}
        {mine && !mine.done && <p className="prepare-tip">{t('prepareKeepOpen')}</p>}
      </div>
    );
  },
);
