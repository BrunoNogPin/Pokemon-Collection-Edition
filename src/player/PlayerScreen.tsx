import { useCallback, useEffect, useRef, useState } from 'react';
import { applyScale } from '../domain/fit';
import { buttonName, connectedPads, keyboardCommand, PadReader, setPadLayout, type Device } from '../domain/input';
import { createStickScroller } from '../domain/scroll';
import { LanguageContext, translate, type TextKey } from '../domain/i18n';
import { catalog } from '../domain/catalog';
import type { CompanionData, GiveResult, WantedItem } from '../domain/bridge';
import { applyLook, themed } from '../domain/theme';
import type { Language } from '../domain/settings';
import './bridge';
import { FAST_KEY, GAME_BUTTONS, heldActions, keyName, loadConfig, pictureSize, saveConfig, type GameButton, type PadAction, type PlayerConfig } from './config';
import { cheatsFor, loadCheats, saveCheats, type Cheat } from './cheats';
import { GameBackdrop } from './GameBackdrop';
import { Emulator } from './emulator';
import { PauseMenu, type MenuHandle } from './PauseMenu';

const TIP_MS = 8000;
// Um toque mais curto que isso poderia cair entre duas leituras e o jogo não o veria.
const MIN_PRESS_MS = 60;

export function PlayerScreen() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const emulator = useRef<Emulator | null>(null);
  const menu = useRef<MenuHandle>(null);
  const [config, setConfig] = useState<PlayerConfig>(loadConfig);
  const [language, setLanguage] = useState<Language>('pt-BR');
  const [fullscreen, setFullscreen] = useState(false);
  const [gameSize, setGameSize] = useState({ width: 160, height: 144 });
  const [area, setArea] = useState({ width: window.innerWidth, height: window.innerHeight });
  const [paused, setPaused] = useState(false);
  const [device, setDevice] = useState<Device>('keyboard');
  const [running, setRunning] = useState(false);
  // A dica só aparece num jogo aberto do início: some depois do prazo, quando a pessoa já achou o botão A.
  const [tipExpired, setTipExpired] = useState(false);
  const [foundA, setFoundA] = useState(false);
  const [menuUsed, setMenuUsed] = useState(false);
  const [resumed, setResumed] = useState(false);
  const [title, setTitle] = useState('');
  const [gameId, setGameId] = useState('');
  const [cheats, setCheats] = useState<ReadonlySet<Cheat>>(new Set());
  const [cheating, setCheating] = useState(false);
  /** Itens a caminho da memória: o jogo só volta a andar depois deles. */
  const giving = useRef<Promise<unknown>>(Promise.resolve());
  const [dex, setDex] = useState<ReturnType<Emulator['dex']>>(null);
  const [companion, setCompanion] = useState<CompanionData | null | undefined>(undefined);
  const [fast, setFast] = useState(false);
  const [holdingFast, setHoldingFast] = useState(false);
  const [notice, setNotice] = useState<TextKey | null>(null);
  const [error, setError] = useState<TextKey | null>(null);

  const quit = useCallback(async () => {
    await emulator.current?.leave().catch(reason => console.error(reason));
    await window.player.close();
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const game = await window.player.game();
        setPadLayout(game.padLayout);
        applyScale(game.uiSize);
        applyLook(game.look, game.tone);
        setLanguage(game.language);
        setTitle(catalog.flatMap(group => group.games).find(entry => entry.id === game.gameId)?.title ?? '');
        document.documentElement.lang = game.language;
        setFullscreen(game.fullscreen);
        setGameSize(game.extension === '.gba' ? { width: 240, height: 160 } : { width: 160, height: 144 });
        emulator.current = await Emulator.start(canvas.current!, game, window.player, () => setError('saveFailed'));
        setResumed(emulator.current.resumed);
        setGameId(game.gameId);
        setCheating(game.cheats);
        const active = game.cheats ? loadCheats(game.gameId) : new Set<Cheat>();
        setCheats(active);
        // Cheats da última vez: a memória do jogo já precisa estar localizada.
        if (active.size > 0) { emulator.current.pause(); await emulator.current.findMemory().catch(reason => console.error(reason)); emulator.current.resume(); }
        setRunning(true);
        window.setTimeout(() => setTipExpired(true), TIP_MS);
      } catch (reason) {
        console.error(reason);
        setError('gameFailed');
        setPaused(true);
      }
    })();
    const resize = () => setArea({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', resize);
    const offFlush = window.player.onFlush(() => void quit());
    const offFullscreen = window.player.onFullscreen(setFullscreen);
    return () => { window.removeEventListener('resize', resize); offFlush(); offFullscreen(); };
  }, [quit]);

  useEffect(() => { saveConfig(config); }, [config]);
  useEffect(() => { if (running) emulator.current?.setFilter(config.filter); }, [running, config.filter]);
  useEffect(() => { if (running) emulator.current?.setVolume(config.volume); }, [running, config.volume]);
  useEffect(() => {
    if (!running) return;
    if (paused) {
      emulator.current?.pause();
      void emulator.current?.findMemory().catch(reason => { console.error(reason); return false; }).then(() => {
        setDex(emulator.current?.dex() ?? null);
        return window.player.companion(emulator.current?.wram() ?? null);
      }).then(setCompanion);
    } else {
      void giving.current.finally(() => { if (!live.current.paused) emulator.current?.resume(); });
      setCompanion(undefined);
    }
  }, [running, paused]);
  useEffect(() => { if (running) emulator.current?.setFast(fast || holdingFast); }, [running, fast, holdingFast]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), notice === 'stateNone' ? 7000 : 2500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  /** Cheat: o leitor de saves calcula o que muda na memória, e ela é gravada aqui, com o jogo parado. */
  const give = async (items: WantedItem[]): Promise<GiveResult> => {
    const change = async (): Promise<GiveResult> => {
      const wram = emulator.current?.wram();
      if (!wram) return { ok: false, error: 'NOT_LIVE' };
      const result = await window.player.give(wram, items).catch(() => null);
      if (!result?.ok) return result ?? { ok: false, error: 'UNEXPECTED' };
      emulator.current?.writeMemory(result.changes ?? []);
      return result;
    };
    const result = giving.current.then(change);
    giving.current = result;
    return result;
  };
  const saveState = async () => {
    const saved = await emulator.current?.saveState().catch(() => false);
    setNotice(saved ? 'stateSaved' : 'stateFailed');
    if (saved) closeMenu.current();
  };
  const loadState = () => {
    if (!emulator.current?.hasState) { setNotice('stateNone'); return; }
    const loaded = emulator.current?.loadState();
    setNotice(loaded ? 'stateLoaded' : 'stateFailed');
    if (loaded) closeMenu.current();
  };

  // Entrada: um laço lê teclado e controles e entrega ao jogo ou ao menu.
  const live = useRef({ config, paused, cheats, fullscreen });
  live.current = { config, paused, cheats, fullscreen };
  useEffect(() => {
    const keys = new Set<string>();
    const pressedAt = new Map<string, number>();
    const reader = new PadReader();
    const scroll = createStickScroller();
    let sent = new Set<GameButton>();
    // Botões ainda apertados ao abrir/fechar o menu só valem depois de soltos.
    let ignored = new Set<PadAction>();
    let frame = 0;

    const toggle = (open: boolean) => {
      live.current.paused = open;
      setPaused(open);
      setMenuUsed(true);
      ignored = heldActions(live.current.config, keys, connectedPads());
    };
    const loop = () => {
      const pads = document.hasFocus() ? connectedPads() : [];
      const { commands, used } = reader.update(pads, performance.now());
      if (used) setDevice(used);
      const held = heldActions(live.current.config, keys, pads);
      for (const action of ignored) if (!held.has(action)) ignored.delete(action);
      const active = new Set([...held].filter(action => !ignored.has(action)));

      if (live.current.paused) {
        scroll(pads, performance.now());
        if (!menu.current?.capturePad(pads)) {
          if (active.has('menu')) toggle(false);
          else for (const command of commands) if (command !== 'menu') menu.current?.command(command);
        }
      } else if (active.has('menu')) {
        toggle(true);
      }
      setHoldingFast(!live.current.paused && active.has('fast'));
      const wanted = new Set<GameButton>(live.current.paused ? [] : GAME_BUTTONS.filter(button => active.has(button)));
      if (emulator.current) {
        for (const button of sent) if (!wanted.has(button)) emulator.current.release(button);
        for (const button of wanted) if (!sent.has(button)) emulator.current.press(button);
        sent = wanted;
        if (wanted.has('a')) setFoundA(true);
        if (!live.current.paused && live.current.cheats.size > 0) emulator.current.applyCheats(live.current.cheats);
      }
      frame = window.requestAnimationFrame(loop);
    };
    frame = window.requestAnimationFrame(loop);

    const down = (event: KeyboardEvent) => {
      event.preventDefault();
      setDevice('keyboard');
      if (event.code === 'F11') { if (!event.repeat) void window.player.setFullscreen(!live.current.fullscreen); return; }
      // Antes dos comandos: a tecla que fecha o menu já entra na lista das ignoradas.
      keys.add(event.code);
      if (!event.repeat) pressedAt.set(event.code, performance.now());
      if (live.current.paused) {
        if (menu.current?.captureKey(event.code)) return;
        const command = keyboardCommand(event.key);
        if (command && !(event.repeat && (command === 'confirm' || command === 'back'))) menu.current?.command(command);
      } else if (event.code === 'Escape') {
        if (!event.repeat) toggle(true);
      }
    };
    const up = ({ code }: KeyboardEvent) => {
      const start = pressedAt.get(code) ?? 0;
      const remaining = start + MIN_PRESS_MS - performance.now();
      if (remaining <= 0) keys.delete(code);
      else window.setTimeout(() => { if (pressedAt.get(code) === start) keys.delete(code); }, remaining);
    };
    const blur = () => keys.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    closeMenu.current = () => toggle(false);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);
  const closeMenu = useRef(() => {});

  const t = (key: TextKey, values?: Record<string, string>) => translate(language, key, values);
  const picture = pictureSize(config.size, gameSize, area, window.devicePixelRatio);
  const tipNames = device === 'keyboard'
    ? { menu: 'Esc', fast: FAST_KEY, a: keyName(config.keys.a), b: keyName(config.keys.b), start: keyName(config.keys.start), select: keyName(config.keys.select) }
    : { menu: buttonName(device, config.pad.menu), fast: buttonName(device, config.pad.fast), a: buttonName(device, config.pad.a), b: buttonName(device, config.pad.b), start: buttonName(device, config.pad.start), select: buttonName(device, config.pad.select) };

  const tip = !resumed && !menuUsed && !(tipExpired && foundA);

  return (
    <LanguageContext.Provider value={language}>
      <main className="player" {...themed(gameId)}>
        {config.backdrop && config.size !== 'stretch' && <GameBackdrop game={canvas} active={running && !paused} />}
        <canvas ref={canvas} data-testid="game" style={{ ...picture, imageRendering: config.filter === 'sharp' ? 'pixelated' : 'auto' }} />
        {running && tip && !paused && !notice && (
          <p className="player-tip">{t('menuTip', tipNames)}</p>
        )}
        {(fast || holdingFast) && !paused && <p className="player-fast" aria-label={t('fastForward')}>▶▶</p>}
        {notice && !error && <p className="player-tip">{t(notice)}</p>}
        {error && <p className="player-error" role="alert">{t(error)}</p>}
        {paused && (
          <PauseMenu
            ref={menu}
            config={config}
            device={device}
            gameId={gameId}
            title={title}
            canResume={running}
            hasState={emulator.current?.hasState ?? false}
            quickResume={emulator.current?.quickResume ?? false}
            fast={fast}
            dex={dex}
            guide={window.player.guide}
            companion={companion}
            located
            cheating={cheating}
            onGive={give}
            cheats={(cheating ? cheatsFor(gameId) : []).map(id => ({ id, on: cheats.has(id), note: t(`cheat_${id}_note`) }))}
            onCheat={id => {
              const cheat = id as Cheat;
              const next = new Set(cheats);
              if (!next.delete(cheat)) next.add(cheat);
              setCheats(next);
              saveCheats(gameId, next);
            }}
            onRestart={() => { closeMenu.current(); emulator.current?.restart(); }}
            onFast={() => setFast(current => !current)}
            onSaveState={() => void saveState()}
            onLoadState={loadState}
            fullscreen={fullscreen}
            onChange={setConfig}
            onFullscreen={value => { setFullscreen(value); void window.player.setFullscreen(value); }}
            onClose={() => { if (running) closeMenu.current(); }}
            onQuit={() => void quit()}
          />
        )}
      </main>
    </LanguageContext.Provider>
  );
}
