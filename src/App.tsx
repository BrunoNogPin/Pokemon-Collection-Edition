import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { moveGroup, moveVersion, type Selection } from './domain/catalog';
import { loadSavedState, loadSettings, saveSettings, saveState, type SavedState } from './domain/storage';
import { BankStick, connectedPads, keyboardCommand, padFamily, PadReader, scaleShortcut, setPadLayout, RETURN_MS, type Command, type Device } from './domain/input';
import { Opening, type IntroHandle, type IntroStep } from './components/IntroScreens';
import { LibraryScreen, VIEWS, type LibraryView } from './components/LibraryScreen';
import type { PanelHandle } from './components/BankPanel';
import { SettingsScreen, type SettingsHandle } from './components/SettingsScreen';
import { CreditsScreen } from './components/CreditsScreen';
import type { PlayHandle } from './components/PlayAction';
import { nextScale, type AppSettings } from './domain/settings';
import { GameOpen } from './components/GameOpen';
import { findGame, PreparedAsk, PreparingNote } from './components/Preparing';
import type { ImportHandle } from './components/TrainerCard';
import { applyScale } from './domain/fit';
import { applyLook } from './domain/theme';
import { createStickScroller } from './domain/scroll';
import { Ask, type AskHandle } from './components/Ask';
import { LanguageContext, translate } from './domain/i18n';
import { music, playNavigate } from './domain/audio';
import type { PrepareProgress, TrainerCard } from './domain/bridge';

type Screen = IntroStep | 'start' | 'library';

export default function App() {
  const [saved] = useState(loadSavedState);
  const [screen, setScreen] = useState<Screen>(saved.preferences.skipIntro ? 'start' : 'developer');
  const [selection, setSelection] = useState<Selection>(saved.selection);
  const [reducedMotion] = useState(saved.preferences.reducedMotion);
  const [view, setView] = useState<LibraryView>('games');
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [device, setDevice] = useState<Device>('keyboard');
  const saveTimer = useRef<number>(0);
  const play = useRef<PlayHandle>(null);
  const importing = useRef<ImportHandle>(null);

  // Aplica a tela cheia salva; mudanças posteriores são aplicadas pela tela de Configurações.
  useEffect(() => {
    if (settings.graphics.screenMode !== 'windowed') void window.launcher?.applyWindow(settings.graphics);
  }, []);

  // Entrou ou saiu da tela cheia, aqui ou dentro de um jogo: a escolha fica guardada e vale para os dois.
  useEffect(() => window.launcher?.onFullscreen(value => setSettings(current => (
    (current.graphics.screenMode !== 'windowed') === value ? current : { ...current, graphics: { ...current.graphics, screenMode: value ? 'fullscreen' : 'windowed' } }
  ))), []);

  useEffect(() => applyScale(settings.uiSize), [settings.uiSize]);
  useMemo(() => applyLook(settings.look), [settings.look]); // antes de desenhar as telas, que já saem com ele
  setPadLayout(settings.padLayout); // antes de desenhar: os nomes dos botões dependem dele

  // Com um jogo aberto o launcher fica parado em segundo plano: nada aqui reage a teclado, mouse ou controle.
  const [playing, setPlaying] = useState<string | null>(null);
  useEffect(() => window.launcher?.onGameClosed(() => setPlaying(null)), []);

  useEffect(() => { document.documentElement.lang = settings.language; }, [settings.language]);

  useEffect(() => { music.configure(settings.audio.music, settings.audio.volume); }, [settings.audio.music, settings.audio.volume]);
  useEffect(() => { void music.refresh(); }, [settingsOpen]);
  // A música só toca na seleção de jogos: nem na abertura, nem na tela de Start.
  useEffect(() => { music.setInLibrary(screen === 'library'); }, [screen]);
  useEffect(() => window.launcher?.onGameClosed(() => music.setGameRunning(false)), []);

  // Som ao trocar de jogo, versão ou aba (não toca ao abrir a tela).
  const heard = useRef('');
  useEffect(() => {
    const current = `${selection.groupId}|${selection.versions[selection.groupId]}|${view}`;
    if (heard.current && heard.current !== current && settings.audio.effects) playNavigate(settings.audio.volume);
    heard.current = current;
  }, [selection, view]);

  // Persistência (debounce para não gravar a cada tecla).
  useEffect(() => {
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      // A abertura toca em toda inicialização; skipIntro só muda por preferência explícita.
      const state: SavedState = { schemaVersion: 1, selection, preferences: { reducedMotion, skipIntro: false } };
      saveState(state);
      saveSettings(settings);
    }, 250);
    return () => window.clearTimeout(saveTimer.current);
  }, [selection, reducedMotion, screen, settings]);

  // Discord: o jogo aberto ou a tela em que a pessoa está, desde quando.
  const { on: discordOn, id: discordId } = settings.discord;
  const activity = playing ?? (screen === 'library' ? view : 'games');
  useEffect(() => {
    if (!discordOn) { void window.launcher?.presence(null); return; }
    const text = (key: Parameters<typeof translate>[1]) => translate(settings.language, key);
    const place = { games: 'presenceGames', map: 'presenceMap', bank: 'presenceBank', dex: 'presenceDex' } as const;
    void window.launcher?.presence({ id: discordId, details: playing ?? 'Pokémon Collection Launcher', state: text(playing ? 'presencePlaying' : place[activity as LibraryView]), since: playing ? Date.now() : null });
  }, [discordOn, discordId, activity, settings.language]);

  const settingsMenu = useRef<SettingsHandle>(null);
  const panel = useRef<PanelHandle>(null);
  const root = useRef<HTMLDivElement>(null);

  // Cards dos saves: relidos ao entrar, ao fechar um jogo e depois de mexer num save.
  const [cards, setCards] = useState<Record<string, TrainerCard> | null>(null);
  const [resumable, setResumable] = useState<string[]>([]);
  const refreshCards = useCallback(() => {
    void window.launcher?.resumable(settings.paths).then(next => setResumable(next ?? []), () => setResumable([]));
    void window.launcher?.trainers({ paths: settings.paths, language: settings.language }).then(next => setCards(next ?? {}), () => setCards({}));
  }, [settings.paths, settings.language]);
  useEffect(() => { if (window.launcher) refreshCards(); else setCards({}); }, [refreshCards]);
  useEffect(() => window.launcher?.onGameClosed(refreshCards), [refreshCards]);

  const intro = useRef<IntroHandle>(null);
  const ask = useRef<AskHandle>(null);
  // Preparo de um jogo: segue em segundo plano, com o andamento à vista em qualquer tela e um aviso no fim.
  const [preparing, setPreparing] = useState<PrepareProgress | null>(null);
  const prepared = useRef<AskHandle>(null);
  const finishedPreparing = !playing && preparing?.done === true;
  useEffect(() => window.launcher?.onPrepareProgress(setPreparing), []);
  useEffect(() => window.launcher?.onAskLeave(() => setLeaving(true)), []);
  const [playNext, setPlayNext] = useState<string | null>(null);
  useEffect(() => {
    if (!playNext) return;
    setPlayNext(null);
    play.current?.play();
  }, [playNext]);

  const quit = useCallback(() => { saveSettings(settings); void window.launcher?.quit(); }, [settings]);

  const handleCommand = useCallback((command: Command) => {
    if (playing) return;
    if (screen === 'developer' || screen === 'anniversary' || screen === 'disclaimer') return; // na abertura, qualquer botão só passa a tela
    if (command === 'fullscreen') {
      void window.launcher?.toggleFullscreen();
      return;
    }
    if (leaving) { ask.current?.command(command); return; }
    if (finishedPreparing) { prepared.current?.command(command); return; }
    if (creditsOpen) {
      if (command === 'back' || command === 'credits') setCreditsOpen(false);
      // Tela só de leitura: cima e baixo rolam o texto.
      if (command === 'up' || command === 'down') root.current?.querySelector('.credits-list')?.scrollBy({ top: command === 'up' ? -120 : 120 });
      return;
    }
    // Editando um Pokémon, tudo é do editor: trocar de tela perderia as mudanças.
    if (screen === 'library' && view === 'bank' && !settingsOpen && panel.current?.editing?.()) { panel.current.command(command); return; }
    if (command === 'credits') {
      setSettingsOpen(false);
      setCreditsOpen(true);
      return;
    }
    // Configurações abrem de Start e Biblioteca (F1); Esc fecha.
    if (command === 'menu' && !(settingsOpen && settingsMenu.current?.typing())) {
      setSettingsOpen(open => !open);
      return;
    }
    if (settingsOpen) {
      settingsMenu.current?.command(command);
      return;
    }
    if (screen === 'start') {
      if (command === 'confirm') setScreen('library');
      if (command === 'back' && window.launcher) setLeaving(true);
      return;
    }
    if (command === 'view' || command === 'viewBack') {
      const step = command === 'view' ? 1 : VIEWS.length - 1;
      setView(current => VIEWS[(VIEWS.indexOf(current) + step) % VIEWS.length]);
      return;
    }
    if (command === 'dex') {
      setView(current => (current === 'dex' ? 'games' : 'dex'));
      return;
    }
    if (view !== 'games') { panel.current?.command(command); return; }
    if (command === 'back') { setScreen('start'); return; }
    if (command === 'confirm') { play.current?.play(); return; }
    if (command === 'restart') { play.current?.restart(); return; }
    if (command === 'select' || command === 'nextGame') { importing.current?.pick(); return; }
    if (command === 'left') setSelection(current => moveGroup(current, -1));
    if (command === 'right') setSelection(current => moveGroup(current, 1));
    if (command === 'up') setSelection(current => moveVersion(current, -1));
    if (command === 'down') setSelection(current => moveVersion(current, 1));
  }, [screen, view, settingsOpen, creditsOpen, leaving, playing, finishedPreparing]);

  // Voltando de um jogo: o botão que confirmou "Fechar jogo" não pode valer como Jogar.
  const focusedAt = useRef(-Infinity);
  useEffect(() => {
    const focused = () => { focusedAt.current = performance.now(); reader.current.waitRelease(focusedAt.current); };
    window.addEventListener('focus', focused);
    return () => window.removeEventListener('focus', focused);
  }, []);

  // Teclado.
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      setDevice('keyboard');
      const scale = scaleShortcut(event);
      if (scale !== undefined) {
        event.preventDefault();
        setSettings(current => ({ ...current, uiSize: nextScale(current.uiSize, scale) }));
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const command = keyboardCommand(event.key, inBank.current);
      if (intro.current && command !== 'fullscreen') {
        event.preventDefault();
        if (!event.repeat) intro.current.next();
        return;
      }
      if (!command) return;
      event.preventDefault();
      if (command === 'confirm' && (event.repeat || performance.now() - focusedAt.current < RETURN_MS)) return;
      handleCommand(command);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleCommand, screen, settingsOpen, creditsOpen]);

  // Controles (Gamepad API): lê todos, então dá para trocar de um para outro a qualquer momento.
  const reader = useRef(new PadReader());
  const commandRef = useRef(handleCommand);
  commandRef.current = handleCommand;
  const inBank = useRef(false);
  inBank.current = screen === 'library' && view === 'bank' && !settingsOpen && !creditsOpen;
  const inDex = useRef(false);
  inDex.current = screen === 'library' && view === 'dex' && !settingsOpen && !creditsOpen;
  const atStart = useRef(false);
  atStart.current = screen === 'start' && !settingsOpen && !creditsOpen && !leaving;
  useEffect(() => {
    let frame = 0;
    const scroll = createStickScroller();
    const stick = new BankStick();
    const poll = () => {
      // Com o jogo aberto a janela perde o foco; o controle é só do jogo.
      const pads = document.hasFocus() ? connectedPads() : [];
      // No Bank o analógico direito troca de jogo e de caixa; no editor dele e nas outras telas, rola a lista.
      const writing = inBank.current && panel.current?.editing?.() === true;
      scroll(inBank.current && !writing ? [] : pads, performance.now());
      const { commands, used } = reader.current.update(pads, performance.now());
      const turn = inBank.current && !writing ? stick.update(pads, performance.now()) : undefined;
      if (turn) { commands.push(turn); setDevice(padFamily(pads[0].id)); }
      if (used) setDevice(used);
      if (intro.current) {
        if (used) intro.current.next();
        commands.length = 0;
      }
      for (const command of commands) {
        // Em "Press Start", o Start do controle entra no launcher (F1 continua abrindo as Configurações).
        // No Bank, o botão da Pokédex seleciona vários, como nos jogos; na própria Pokédex, mostra o brilhante.
        commandRef.current(command === 'menu' && atStart.current ? 'confirm' : command === 'dex' && (inBank.current || inDex.current) ? 'select' : command);
      }
      frame = window.requestAnimationFrame(poll);
    };
    frame = window.requestAnimationFrame(poll);
    // Desconectou o último controle: as legendas voltam para o teclado.
    const disconnected = () => { if (connectedPads().length === 0) setDevice('keyboard'); };
    window.addEventListener('gamepaddisconnected', disconnected);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('gamepaddisconnected', disconnected);
    };
  }, []);

  const finishIntro = useCallback(() => setScreen('start'), []);
  const enter = useCallback(() => setScreen('library'), []);
  const selectGroup = useCallback((groupId: string) => setSelection(current => ({ ...current, groupId })), []);
  const selectVersion = useCallback((gameId: string) => {
    setSelection(current => ({ ...current, versions: { ...current.versions, [current.groupId]: gameId } }));
  }, []);

  const openGame = useCallback((groupId: string, gameId: string) => {
    setSelection(current => ({ groupId, versions: { ...current.versions, [groupId]: gameId } }));
    setView('games');
  }, []);
  const seePrepared = () => {
    if (!preparing) return;
    setPreparing(null);
    setSettingsOpen(false);
    setCreditsOpen(false);
    setScreen('library');
    openGame(findGame(preparing.gameId).groupId, preparing.gameId);
  };
  const shownGame = screen === 'library' && view === 'games' && !settingsOpen && !creditsOpen ? selection.versions[selection.groupId] : null;

  return (
    <LanguageContext.Provider value={settings.language}>
    <div className="app" data-screen={screen} ref={root}>
      {screen !== 'library' && <Opening ref={intro} screen={screen} reducedMotion={reducedMotion} onFinish={finishIntro} onStart={enter} />}
      {screen === 'library' && (
        <LibraryScreen
          selection={selection}
          reducedMotion={reducedMotion}
          view={view}
          device={device}
          settings={settings}
          cards={cards}
          resumable={settings.quickResume ? resumable : []}
          panelRef={panel}
          onSettings={setSettings}
          onSavesChanged={refreshCards}
          onViewChange={setView}
          onSelectGroup={selectGroup}
          onSelectVersion={selectVersion}
          onOpenGame={openGame}
          playRef={play}
          importRef={importing}
          onPlaying={setPlaying}
          onCommand={handleCommand}
        />
      )}
      {settingsOpen && (screen === 'start' || screen === 'library') && (
        <SettingsScreen
          ref={settingsMenu}
          cards={cards}
          onSavesChanged={refreshCards}
          settings={settings}
          device={device}
          onChange={setSettings}
          onClose={() => setSettingsOpen(false)}
          onCredits={() => { setSettingsOpen(false); setCreditsOpen(true); }}
        />
      )}
      {preparing && !preparing.done && !playing && (screen === 'start' || screen === 'library') && shownGame !== preparing.gameId && <PreparingNote progress={preparing} />}
      {finishedPreparing && (screen === 'start' || screen === 'library') && (
        <PreparedAsk ref={prepared} progress={preparing} onPlay={() => { seePrepared(); setPlayNext(preparing.gameId); }} onSee={seePrepared} onClose={() => setPreparing(null)} />
      )}
      {playing && <GameOpen title={playing} />}
      {leaving && <Ask ref={ask} question={translate(settings.language, 'leaveLauncher')} note={preparing && !preparing.done ? translate(settings.language, 'leavePreparing', { game: findGame(preparing.gameId).title }) : undefined} yes={translate(settings.language, 'leaveNow')} onYes={quit} onNo={() => setLeaving(false)} />}
      {creditsOpen && <CreditsScreen device={device} onClose={() => setCreditsOpen(false)} />}
    </div>
    </LanguageContext.Provider>
  );
}
