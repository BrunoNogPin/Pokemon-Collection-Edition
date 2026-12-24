import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { MenuView, moveIndex, type MenuItem } from '../components/MenuView';
import { useI18n, type TextKey } from '../domain/i18n';
import { buttonName, type Command, type Device, type PadState } from '../domain/input';
import type { Cheat } from './cheats';
import { GameDex } from './GameDex';
import {
  defaultKeys, defaultPad, FILTERS, GAME_BUTTONS, keyName, rebind, SIZES,
  type Filter, type GameButton, type PadAction, type PlayerConfig, type Size,
} from './config';

type Page = 'main' | 'dex' | 'cheats' | 'settings' | 'controls' | 'video' | 'restart' | 'quit';

export interface MenuHandle {
  command: (command: Command) => void;
  /** Escolhendo um botão novo: consome a entrada e devolve true. */
  captureKey: (code: string) => boolean;
  capturePad: (pads: readonly PadState[]) => boolean;
}

interface MenuProps {
  ref: Ref<MenuHandle>;
  config: PlayerConfig;
  device: Device;
  title: string;
  backdrop: ImageBitmap | null;
  canResume: boolean;
  hasState: boolean;
  quickResume: boolean;
  fast: boolean;
  fullscreen: boolean;
  /** Pokédex no momento da pausa; null se este jogo não tem. */
  dex: { caught: Set<number>; seen: Set<number> } | null;
  /** Cheats que o jogo aceita e os que estão ligados. */
  cheats: Cheat[];
  activeCheats: ReadonlySet<Cheat>;
  onCheat: (cheat: Cheat) => void;
  onFast: () => void;
  onRestart: () => void;
  onSaveState: () => void;
  onLoadState: () => void;
  onChange: (config: PlayerConfig) => void;
  onFullscreen: (value: boolean) => void;
  onClose: () => void;
  onQuit: () => void;
}

const PARENT: Record<Page, [Page, number]> = { main: ['main', 0], dex: ['main', 3], cheats: ['main', 4], settings: ['main', 6], restart: ['main', 7], quit: ['main', 8], controls: ['settings', 0], video: ['settings', 1] };
const CAPTURE_MS = 5000;
const ACTION_TEXT: Record<PadAction, TextKey | null> = {
  up: 'actUp', down: 'actDown', left: 'actLeft', right: 'actRight', menu: 'actMenu', fast: 'fastForward',
  a: null, b: null, start: null, select: null, l: null, r: null,
};
const SIZE_TEXT: Record<Size, TextKey> = { fit: 'sizeFit', integer: 'sizeInteger', stretch: 'sizeStretch' };
const FILTER_TEXT: Record<Filter, TextKey> = { sharp: 'filterSharp', smooth: 'filterSmooth', color: 'filterColor', lcd: 'filterLcd', scanlines: 'filterScanlines' };

const cycle = <T,>(values: readonly T[], current: T, step: number) => values[(values.indexOf(current) + step + values.length) % values.length];

export function PauseMenu({
  ref, config, device, title, backdrop, canResume, hasState, quickResume, fast, fullscreen,
  dex, cheats, activeCheats, onCheat, onChange, onFullscreen, onFast, onRestart, onSaveState, onLoadState, onClose, onQuit,
}: MenuProps) {
  const { t } = useI18n();
  const [page, setPage] = useState<Page>('main');
  const [index, setIndex] = useState(0);
  const [editing, setEditing] = useState<'keyboard' | 'gamepad'>(device === 'keyboard' ? 'keyboard' : 'gamepad');
  const [capturing, setCapturing] = useState<PadAction | null>(null);
  // Botões do controle já vistos soltos: só um aperto novo conta na captura.
  const released = useRef(false);
  const dexView = useRef<{ command: (command: Command) => void }>(null);
  const family = device === 'keyboard' ? 'xbox' : device;

  useEffect(() => {
    if (!capturing) return;
    released.current = false;
    const timer = window.setTimeout(() => setCapturing(null), CAPTURE_MS);
    return () => window.clearTimeout(timer);
  }, [capturing]);

  const open = (next: Page, at = 0) => { setPage(next); setIndex(at); };
  const back = () => {
    if (page === 'main') onClose();
    else open(...PARENT[page]);
  };
  const backItem: MenuItem = { id: 'back', label: t('back'), confirm: back };

  const pages: Record<Page, () => MenuItem[]> = {
    main: () => [
      { id: 'resume', icon: 'resume', label: t('resume'), disabled: !canResume, confirm: onClose },
      { id: 'save-state', icon: 'save', label: t('saveState'), disabled: !canResume, confirm: onSaveState },
      { id: 'load-state', icon: 'load', label: t('loadState'), value: hasState ? undefined : t('stateEmpty'), dim: !hasState, disabled: !canResume, confirm: onLoadState },
      { id: 'dex', icon: 'dex', label: 'Pokédex', value: dex ? String(dex.caught.size) : undefined, disabled: !dex, confirm: () => open('dex') },
      { id: 'cheats', icon: 'cheats', label: t('cheats'), value: activeCheats.size > 0 ? String(activeCheats.size) : undefined, disabled: cheats.length === 0, confirm: () => open('cheats') },
      { id: 'fast', icon: 'fast', label: t('fastForward'), value: t(fast ? 'on' : 'off'), confirm: onFast },
      { id: 'settings', icon: 'settings', label: t('settings'), confirm: () => open('settings') },
      { id: 'restart', icon: 'restart', label: t('restartGame'), disabled: !canResume, confirm: () => open('restart') },
      { id: 'quit', icon: 'quit', label: t('quitGame'), confirm: () => (canResume ? open('quit') : onQuit()) },
    ],
    dex: () => [],
    cheats: () => [
      ...cheats.map((cheat): MenuItem => ({ id: cheat, label: t(`cheat_${cheat}`), value: t(activeCheats.has(cheat) ? 'on' : 'off'), change: () => onCheat(cheat) })),
      backItem,
    ],
    settings: () => [
      { id: 'controls', label: t('controls'), confirm: () => open('controls') },
      { id: 'video', label: t('video'), confirm: () => open('video') },
      backItem,
    ],
    restart: () => [backItem, { id: 'confirm-restart', label: t('restartGame'), confirm: onRestart }],
    quit: () => [backItem, { id: 'confirm-quit', label: t('quitGame'), confirm: onQuit }],
    video: () => {
      const size = (step: number) => onChange({ ...config, size: cycle(SIZES, config.size, step) });
      const filter = (step: number) => onChange({ ...config, filter: cycle(FILTERS, config.filter, step) });
      return [
        { id: 'fullscreen', label: t('fullscreenGame'), value: t(fullscreen ? 'on' : 'off'), change: () => onFullscreen(!fullscreen) },
        { id: 'size', label: t('imageSize'), value: t(SIZE_TEXT[config.size]), change: size },
        { id: 'backdrop', label: t('sides'), value: t(config.backdrop ? 'sidesBlur' : 'sidesBlack'), change: () => onChange({ ...config, backdrop: !config.backdrop }) },
        { id: 'filter', label: t('filter'), value: t(FILTER_TEXT[config.filter]), change: filter },
        { id: 'volume', label: t('volume'), value: `${config.volume}%`, change: step => onChange({ ...config, volume: Math.min(100, Math.max(0, config.volume + step * 10)) }) },
        backItem,
      ];
    },
    controls: () => {
      const actions: PadAction[] = editing === 'keyboard' ? [...GAME_BUTTONS] : [...GAME_BUTTONS, 'fast', 'menu'];
      return [
        { id: 'editing', label: t('adjusting'), value: t(editing), change: () => setEditing(editing === 'keyboard' ? 'gamepad' : 'keyboard') },
        ...actions.map((action): MenuItem => ({
          id: action,
          label: ACTION_TEXT[action] ? t(ACTION_TEXT[action]) : action.toUpperCase(),
          value: capturing === action
            ? t(editing === 'keyboard' ? 'pressKey' : 'pressButton')
            : editing === 'keyboard' ? keyName(config.keys[action as GameButton]) : buttonName(family, config.pad[action]),
          confirm: () => setCapturing(action),
        })),
        { id: 'reset', label: t('resetControls'), confirm: () => onChange(editing === 'keyboard' ? { ...config, keys: { ...defaultKeys } } : { ...config, pad: { ...defaultPad } }) },
        backItem,
      ];
    },
  };
  const items = pages[page]();
  const activate = (item: MenuItem) => {
    if (item.disabled) return;
    if (item.confirm) item.confirm();
    else item.change?.(1);
  };

  useImperativeHandle(ref, () => ({
    command(command) {
      if (capturing) return;
      if (page === 'dex') { dexView.current?.command(command); return; }
      const item = items[index];
      const next = moveIndex(command, index, items.length, page === 'main');
      if (next !== undefined) setIndex(next);
      else if (command === 'left') item?.change?.(-1);
      else if (command === 'right') item?.change?.(1);
      if (command === 'confirm' && item) activate(item);
      if (command === 'back') back();
    },
    captureKey(code) {
      if (!capturing) return false;
      if (code !== 'Escape' && editing === 'gamepad') return true;
      if (code !== 'Escape') onChange({ ...config, keys: rebind(config.keys, capturing as GameButton, code) });
      setCapturing(null);
      return true;
    },
    capturePad(pads) {
      if (!capturing) return false;
      if (editing === 'keyboard') return true;
      const pressed = pads.flatMap(pad => pad.buttons.findIndex(button => button.pressed)).find(button => button >= 0);
      if (pressed === undefined) released.current = true;
      else if (released.current) {
        onChange({ ...config, pad: rebind(config.pad, capturing, pressed) });
        setCapturing(null);
      }
      return true;
    },
  }));

  if (page === 'dex' && dex) {
    return <div className="player-dex"><Backdrop picture={backdrop} /><GameDex ref={dexView} title={title} dex={dex} device={device} onBack={back} /></div>;
  }
  const headings: Record<Exclude<Page, 'main' | 'dex'>, TextKey> = { cheats: 'cheats', settings: 'settings', controls: 'controls', video: 'video', restart: 'restartGame', quit: 'quitGame' };
  const heading = page === 'main' || page === 'dex' ? title : t(headings[page]);
  const cheat = page === 'cheats' ? cheats[index] : undefined;
  return (
    <MenuView
      testId="pause-menu"
      page={page}
      title={heading}
      aside={t('paused')}
      note={page === 'quit' ? t(quickResume ? 'quitResume' : 'quitWarning') : page === 'restart' ? t('quitWarning') : undefined}
      status={page === 'cheats' ? t(cheat ? `cheat_${cheat}_note` : 'cheatsNote') : undefined}
      items={items}
      index={index}
      grid={page === 'main'}
      device={device}
      backLabel={t(page === 'main' ? 'resume' : 'back')}
      onIndex={position => { if (!capturing) setIndex(position); }}
      onActivate={item => { if (!capturing) activate(item); }}
    >
      <Backdrop picture={backdrop} />
    </MenuView>
  );
}

/** Desfoque barato: a imagem do jogo reduzida a poucos pixels e ampliada com suavização. */
function Backdrop({ picture }: { picture: ImageBitmap | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, 16, 9);
    context.imageSmoothingQuality = 'high';
    if (picture) context.drawImage(picture, 0, 0, 16, 9);
  }, [picture]);
  return <canvas ref={canvas} className="menu-backdrop" width={16} height={9} />;
}
