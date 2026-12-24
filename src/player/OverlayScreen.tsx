import { useEffect, useRef, useState } from 'react';
import type { CompanionData, DexEntry } from '../domain/bridge';
import { LanguageContext, translate, type TextKey } from '../domain/i18n';
import { connectedPads, keyboardCommand, PadReader, type Device } from '../domain/input';
import type { EngineCheat, EngineOption, OverlayInfo } from './bridge';
import { PauseMenu, type MenuHandle } from './PauseMenu';

interface Opened { fast: boolean; volume: number; hasState: boolean; options: EngineOption[]; cheats: EngineCheat[]; /** O Quick Resume vai guardar o ponto ao fechar? */ keep: boolean; }

/** As cores do jogo, já reduzidas pela ponte a 16 × 9 pontos, viram o fundo desfocado. */
function backdropOf(colors: string): Promise<ImageBitmap> | null {
  const bytes = colors.match(/../g)?.map(value => parseInt(value, 16)) ?? [];
  if (bytes.length !== 16 * 9 * 3) return null;
  const image = new ImageData(16, 9);
  for (let index = 0; index < 16 * 9; index++) image.data.set([bytes[index * 3], bytes[index * 3 + 1], bytes[index * 3 + 2], 255], index * 4);
  return createImageBitmap(image);
}

/** O menu de pausa por cima de um jogo do FullDex, que fica parado enquanto ele está aberto. */
export function OverlayScreen() {
  const menu = useRef<MenuHandle>(null);
  const [info, setInfo] = useState<OverlayInfo | null>(null);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [visit, setVisit] = useState(0);
  const [busy, setBusy] = useState<TextKey | null>(null);
  const [changed, setChanged] = useState(false);
  const [device, setDevice] = useState<Device>('keyboard');
  const [backdrop, setBackdrop] = useState<ImageBitmap | null>(null);
  const [companion, setCompanion] = useState<CompanionData | null | undefined>(undefined);
  const act = window.overlay.act;
  const active = useRef(false);
  active.current = opened !== null && !busy;
  const reader = useRef(new PadReader());
  // Leitura de uma abertura anterior não pode aparecer nesta.
  const reading = useRef(0);

  useEffect(() => {
    void window.overlay.info().then(next => { setInfo(next); if (next) document.documentElement.lang = next.language; });
    const offOpen = window.overlay.onOpen(({ colors, changed: waiting, ...next }) => {
      const turn = ++reading.current;
      reader.current.waitRelease(performance.now());
      setBusy(null);
      setChanged(waiting);
      setOpened(next);
      setVisit(count => count + 1);
      setCompanion(undefined);
      setBackdrop(null);
      void backdropOf(colors)?.then(setBackdrop);
      void window.overlay.companion().then(data => { if (turn === reading.current) setCompanion(data); });
    });
    const offBusy = window.overlay.onBusy(setBusy);
    return () => { offOpen(); offBusy(); };
  }, []);

  useEffect(() => {
    let frame = 0;
    const loop = () => {
      const { commands, used } = reader.current.update(document.hasFocus() ? connectedPads() : [], performance.now());
      if (used) setDevice(used);
      if (active.current) for (const command of commands) {
        if (command === 'menu') act('resume');
        else menu.current?.command(command);
      }
      frame = window.requestAnimationFrame(loop);
    };
    frame = window.requestAnimationFrame(loop);
    const down = (event: KeyboardEvent) => {
      event.preventDefault();
      setDevice('keyboard');
      const command = keyboardCommand(event.key);
      if (active.current && command && !(event.repeat && (command === 'confirm' || command === 'back'))) menu.current?.command(command);
    };
    window.addEventListener('keydown', down);
    return () => { window.cancelAnimationFrame(frame); window.removeEventListener('keydown', down); };
  }, [act]);

  if (!info || !opened) return null;
  const patch = (next: Partial<Opened>) => setOpened(current => current && { ...current, ...next });
  return (
    <LanguageContext.Provider value={info.language}>
      <main className="player">
        <PauseMenu
          key={visit}
          ref={menu}
          device={device}
          title={info.title}
          backdrop={backdrop}
          canResume
          hasState={opened.hasState}
          quickResume={opened.keep}
          fast={opened.fast}
          dex={companion ? { caught: new Set(companion.caught), seen: new Set(companion.seen) } : null}
          guide={window.overlay.guide as () => Promise<DexEntry[] | null>}
          companion={companion}
          located={info.engine !== '3ds'}
          cheats={opened.cheats.map(cheat => ({
            id: cheat.id, on: cheat.on,
            note: cheat.buttons ? translate(info.language, 'cheatButtons', { buttons: cheat.buttons }) : translate(info.language, 'optReopen'),
          }))}
          onCheat={id => {
            const cheats = opened.cheats.map(cheat => (cheat.id === id ? { ...cheat, on: !cheat.on } : cheat));
            patch({ cheats });
            setChanged(true);
            act('cheats', cheats.filter(cheat => cheat.on).map(cheat => cheat.id));
          }}
          engine={{
            id: info.engine, options: opened.options, volume: opened.volume, changed,
            onOption: (id, value) => { patch({ options: opened.options.map(option => (option.id === id ? { ...option, value } : option)) }); setChanged(true); act('option', { id, value }); },
            onVolume: volume => { patch({ volume }); act('volume', volume); },
            onFullscreen: () => act('fullscreen'),
            onAdvanced: () => act('advanced'),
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
