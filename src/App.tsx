import { useCallback, useEffect, useRef, useState } from 'react';
import { moveGroup, moveVersion, type Selection } from './domain/catalog';
import { loadSavedState, loadSettings, saveSettings, saveState, type SavedState } from './domain/storage';
import { keyboardCommand, padCommand, PadRepeater, type Command } from './domain/input';
import { IntroScreens, StartScreen, type IntroStep } from './components/IntroScreens';
import { LibraryScreen } from './components/LibraryScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { CreditsScreen } from './components/CreditsScreen';
import type { AppSettings } from './domain/settings';

type Screen = IntroStep | 'start' | 'library' | 'credits';

declare global {
  interface Window {
    launcher?: { toggleFullscreen: () => Promise<boolean>; launchGame: (params: unknown) => Promise<unknown>; showOpenDialog: (options: unknown) => Promise<string[]> };
  }
}

export default function App() {
  const [saved] = useState(loadSavedState);
  const [screen, setScreen] = useState<Screen>(saved.preferences.skipIntro ? 'start' : 'developer');
  const [selection, setSelection] = useState<Selection>(saved.selection);
  const [reducedMotion, setReducedMotion] = useState(saved.preferences.reducedMotion);
  const [view, setView] = useState<'games' | 'bank'>('games');
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const saveTimer = useRef<number>(0);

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
    if (screen !== 'library') return;
    if (command === 'view') {
      setView(current => (current === 'games' ? 'bank' : 'games'));
      return;
    }
    if (command === 'back') { setScreen('start'); return; }
    if (command === 'left') setSelection(current => moveGroup(current, -1));
    if (command === 'right') setSelection(current => moveGroup(current, 1));
    if (command === 'up') setSelection(current => moveVersion(current, -1));
    if (command === 'down') setSelection(current => moveVersion(current, 1));
  }, [screen, settingsOpen]);

  // Teclado.
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const command = keyboardCommand(event.key);
      if (!command) return;
      event.preventDefault();
      handleCommand(command);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleCommand, screen]);

  // Controle (Gamepad API) com repetição para direcionais.
  const repeater = useRef(new PadRepeater());
  const commandRef = useRef(handleCommand);
  commandRef.current = handleCommand;
  useEffect(() => {
    let frame = 0;
    const poll = () => {
      const pad = navigator.getGamepads?.()[0];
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
        />
      )}
      {screen === 'credits' && <CreditsScreen reducedMotion={reducedMotion} />}
      {settingsOpen && (screen === 'start' || screen === 'library') && (
        <SettingsScreen settings={settings} onChange={setSettings} onClose={() => setSettingsOpen(false)} />
      )}
    </div>
  );
}