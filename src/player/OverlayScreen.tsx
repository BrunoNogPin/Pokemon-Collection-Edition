import { useEffect, useRef, useState } from 'react';
import type { CompanionData, DexEntry } from '../domain/bridge';
import { LanguageContext, translate, type TextKey } from '../domain/i18n';
import { applyScale } from '../domain/fit';
import { connectedPads, keyboardCommand, PadReader, setPadLayout, type Device } from '../domain/input';
import { createStickScroller } from '../domain/scroll';
import type { EngineCheat, EngineControls, EngineOption, OverlayInfo } from './bridge';
import { applyLook, themed } from '../domain/theme';
import { PauseMenu, type MenuHandle } from './PauseMenu';

interface Opened { fast: boolean; volume: number; hasState: boolean; options: EngineOption[]; cheats: EngineCheat[]; controls: EngineControls | null; /** Ação cuja tecla nova não pôde ser usada. */ refused?: string | null; /** O Quick Resume vai guardar o ponto ao fechar? */ keep: boolean; fullscreen: boolean }

/** O menu de pausa por cima de um jogo do FullDex ou de Switch, que fica parado enquanto ele está aberto. */
export function OverlayScreen() {
  const menu = useRef<MenuHandle>(null);
  const [info, setInfo] = useState<OverlayInfo | null>(null);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [visit, setVisit] = useState(0);
  const [busy, setBusy] = useState<TextKey | null>(null);
  const [changed, setChanged] = useState(false);
  const [device, setDevice] = useState<Device>('keyboard');
  const [companion, setCompanion] = useState<CompanionData | null | undefined>(undefined);
  const act = window.overlay.act;
  const active = useRef(false);
  active.current = opened !== null && !busy;
  const reader = useRef(new PadReader());
  // Leitura de uma abertura anterior não pode aparecer nesta.
  const reading = useRef(0);

  useEffect(() => {
    void window.overlay.info().then(next => { setPadLayout(next?.padLayout); applyScale(next?.uiSize); applyLook(next?.look, next?.tone); setInfo(next); if (next) document.documentElement.lang = next.language; });
    const offOpen = window.overlay.onOpen(({ changed: waiting, ...next }) => {
      const turn = ++reading.current;
      reader.current.waitRelease(performance.now());
      setBusy(null);
      setChanged(waiting);
      setOpened(next);
      setVisit(count => count + 1);
      setCompanion(undefined);
      void window.overlay.companion().then(data => { if (turn === reading.current) setCompanion(data); });
    });
    const offBusy = window.overlay.onBusy(setBusy);
    const offControls = window.overlay.onControls(({ changed: waiting, ...next }) => { setChanged(waiting); setOpened(current => current && { ...current, ...next }); });
    const offFullscreen = window.overlay.onFullscreen(fullscreen => setOpened(current => current && { ...current, fullscreen }));
    return () => { offOpen(); offBusy(); offControls(); offFullscreen(); };
  }, []);

  useEffect(() => {
    let frame = 0;
    const scroll = createStickScroller();
    const loop = () => {
      const pads = document.hasFocus() ? connectedPads() : [];
      if (active.current) scroll(pads, performance.now());
      const { commands, used } = reader.current.update(pads, performance.now());
      if (used) setDevice(used);
      if (active.current && !menu.current?.capturePad(pads)) for (const command of commands) {
        if (command === 'menu') act('resume');
        else menu.current?.command(command);
      }
      frame = window.requestAnimationFrame(loop);
    };
    frame = window.requestAnimationFrame(loop);
    const down = (event: KeyboardEvent) => {
      event.preventDefault();
      setDevice('keyboard');
      if (active.current && menu.current?.captureKey(event.code)) return;
      const command = keyboardCommand(event.key);
      if (command === 'fullscreen') { if (active.current && !event.repeat) act('fullscreen'); return; }
      if (active.current && command && !(event.repeat && (command === 'confirm' || command === 'back'))) menu.current?.command(command);
    };
    window.addEventListener('keydown', down);
    return () => { window.cancelAnimationFrame(frame); window.removeEventListener('keydown', down); };
  }, [act]);

  if (!info || !opened) return null;
  const patch = (next: Partial<Opened>) => setOpened(current => current && { ...current, ...next });
  return (
    <LanguageContext.Provider value={info.language}>
      <main className="player" {...themed(info.gameId)}>
        <PauseMenu
          key={visit}
          ref={menu}
          device={device}
          gameId={info.gameId}
          title={info.title}
          canResume
          hasState={opened.hasState}
          quickResume={opened.keep}
          fast={opened.fast}
          fullscreen={opened.fullscreen}
          dex={companion ? { caught: new Set(companion.caught), seen: new Set(companion.seen) } : null}
          guide={window.overlay.guide as () => Promise<DexEntry[] | null>}
          companion={companion}
          located={info.engine !== '3ds' && info.engine !== 'switch'}
          cheats={opened.cheats.map(cheat => ({
            id: cheat.id, on: cheat.on,
            note: cheat.buttons ? translate(info.language, 'cheatButtons', { buttons: cheat.buttons }) : info.engine === 'switch' ? '' : translate(info.language, 'optReopen'),
          }))}
          cheating={info.cheats}
          onGive={window.overlay.give}
          onCheat={id => {
            const cheats = opened.cheats.map(cheat => (cheat.id === id ? { ...cheat, on: !cheat.on } : cheat));
            patch({ cheats });
            setChanged(info.engine !== 'switch');
            act('cheats', cheats.filter(cheat => cheat.on).map(cheat => cheat.id));
          }}
          engine={{
            id: info.engine, options: opened.options, volume: opened.volume, changed,
            onOption: (id, value) => { patch({ options: opened.options.map(option => (option.id === id ? { ...option, value } : option)) }); setChanged(info.engine !== 'switch'); act('option', { id, value }); },
            onVolume: volume => { patch({ volume }); act('volume', volume); },
            onFullscreen: () => act('fullscreen'),
            controls: opened.controls, refused: opened.refused ?? null,
            onControl: change => act('control', change),
            onResetControls: kind => act('resetControls', kind),
          }}
          onFast={() => { patch({ fast: !opened.fast }); act('fast'); }}
          onRestart={() => act('restart')}
          onSaveState={() => act('saveState')}
          onLoadState={() => act('loadState')}
          onClose={() => act('resume')}
          onQuit={() => act('quit')}
        />
        {busy && <p className="overlay-busy" role="status">{translate(info.language, busy)}</p>}
      </main>
    </LanguageContext.Provider>
  );
}
