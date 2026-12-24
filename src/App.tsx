import { useCallback, useEffect, useRef, useState } from 'react';
import { moveGroup, moveVersion, type Selection } from './domain/catalog';
import { loadSavedState, loadSettings, saveSettings, saveState, type SavedState } from './domain/storage';
import { keyboardCommand, padCommand, PadRepeater, type Command } from './domain/input';
import { IntroScreens, StartScreen, type IntroStep } from './components/IntroScreens';
import { LibraryScreen } from './components/LibraryScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { CreditsScreen } from './components/CreditsScreen';
import type { PlayHandle } from './components/PlayAction';
import type { AppSettings } from './domain/settings';
import { LanguageContext } from './domain/i18n';
import { music, playNavigate } from './domain/audio';
import './domain/bridge';

type Screen = IntroStep | 'start' | 'library';

export default function App() {
  const [saved] = useState(loadSavedState);
  const [screen, setScreen] = useState<Screen>(saved.preferences.skipIntro ? 'start' : 'developer');
  const [selection, setSelection] = useState<Selection>(saved.selection);
  const [reducedMotion] = useState(saved.preferences.reducedMotion);
  const [view, setView] = useState<'games' | 'bank'>('games');
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const saveTimer = useRef<number>(0);
  const play = useRef<PlayHandle>(null);

  // Aplica a tela cheia salva; mudanças posteriores são aplicadas pela tela de Configurações.
  useEffect(() => {
    if (settings.graphics.screenMode !== 'windowed') void window.launcher?.applyWindow(settings.graphics);
  }, []);

  useEffect(() => { document.documentElement.lang = settings.language; }, [settings.language]);

  useEffect(() => { music.configure(settings.audio.music, settings.audio.volume); }, [settings.audio.music, settings.audio.volume]);
  useEffect(() => { void music.refresh(); }, [settingsOpen]);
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

  const handleCommand = useCallback((command: Command) => {
    if (screen === 'developer' || screen === 'anniversary' || screen === 'disclaimer') return; // abertura usa apenas Pular
    if (command === 'fullscreen') {
      void window.launcher?.toggleFullscreen();
      return;
    }
    if (creditsOpen) {
      if (command === 'back' || command === 'credits') setCreditsOpen(false);
      return;
    }
    if (command === 'credits') {
      setSettingsOpen(false);
      setCreditsOpen(true);
      return;
    }
    // Configurações abrem de Start e Biblioteca (F1); Esc fecha.
    if (command === 'menu') {
      setSettingsOpen(open => !open);
      return;
    }
    if (settingsOpen) {
      if (command === 'back') setSettingsOpen(false);
      return;
    }
    if (screen === 'start') {
      if (command === 'confirm' || command === 'back') setScreen('library');
      return;
    }
    if (command === 'view') {
      setView(current => (current === 'games' ? 'bank' : 'games'));
      return;
    }
    if (command === 'back') { setScreen('start'); return; }
    if (command === 'confirm') { play.current?.play(); return; }
    if (command === 'left') setSelection(current => moveGroup(current, -1));
    if (command === 'right') setSelection(current => moveGroup(current, 1));
    if (command === 'up') setSelection(current => moveVersion(current, -1));
    if (command === 'down') setSelection(current => moveVersion(current, 1));
  }, [screen, settingsOpen, creditsOpen]);

  // Teclado.
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const command = keyboardCommand(event.key);
      if (!command) return;
      // Digitando num campo: só Esc e F1 continuam sendo atalhos.
      const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement;
      if (typing && command !== 'back' && command !== 'menu') return;
      // Com um painel aberto, Enter e espaço acionam o botão focado.
      if ((settingsOpen || creditsOpen) && command === 'confirm') return;
      event.preventDefault();
      if (event.repeat && command === 'confirm') return;
      handleCommand(command);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleCommand, screen, settingsOpen, creditsOpen]);

  // Controle (Gamepad API) com repetição para direcionais.
  const repeater = useRef(new PadRepeater());
  const commandRef = useRef(handleCommand);
  commandRef.current = handleCommand;
  useEffect(() => {
    let frame = 0;
    const poll = () => {
      // Com o jogo aberto a janela perde o foco; o controle é só do jogo.
      const pad = document.hasFocus() ? navigator.getGamepads?.()[0] : null;
      const command = pad ? padCommand({ axes: pad.axes, buttons: pad.buttons.map(button => ({ pressed: button.pressed })) }) : undefined;
      const emitted = repeater.current.update(command, performance.now());
      if (emitted) commandRef.current(emitted);
      frame = window.requestAnimationFrame(poll);
    };
    frame = window.requestAnimationFrame(poll);
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const finishIntro = useCallback(() => setScreen('start'), []);
  const selectGroup = useCallback((groupId: string) => setSelection(current => ({ ...current, groupId })), []);
  const selectVersion = useCallback((gameId: string) => {
    setSelection(current => ({ ...current, versions: { ...current.versions, [current.groupId]: gameId } }));
  }, []);

  return (
    <LanguageContext.Provider value={settings.language}>
    <div className="app" data-screen={screen}>
      {screen === 'start' && <StartScreen reducedMotion={reducedMotion} onStart={() => setScreen('library')} />}
      {(screen === 'developer' || screen === 'anniversary' || screen === 'disclaimer') && (
        <IntroScreens initial={screen} reducedMotion={reducedMotion} onFinish={finishIntro} />
      )}
      {screen === 'library' && (
        <LibraryScreen
          selection={selection}
          reducedMotion={reducedMotion}
          view={view}
          settings={settings}
          onViewChange={setView}
          onSelectGroup={selectGroup}
          onSelectVersion={selectVersion}
          playRef={play}
        />
      )}
      {settingsOpen && (screen === 'start' || screen === 'library') && (
        <SettingsScreen
          settings={settings}
          onChange={setSettings}
          onClose={() => setSettingsOpen(false)}
          onCredits={() => { setSettingsOpen(false); setCreditsOpen(true); }}
        />
      )}
      {creditsOpen && <CreditsScreen onClose={() => setCreditsOpen(false)} />}
    </div>
    </LanguageContext.Provider>
  );
}
