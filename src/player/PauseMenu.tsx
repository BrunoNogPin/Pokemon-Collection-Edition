import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { MenuList, moveIndex, SectionCards, type MenuItem, type Section } from '../components/MenuView';
import { MonSheet, otherCard, type SheetCard } from '../components/MonSheet';
import { HintBar, keyNames, type Hint } from '../components/ui';
import { isTextKey, useI18n, type TextKey } from '../domain/i18n';
import { buttonName, swapFace, tabStep, type Command, type Device, type PadState } from '../domain/input';
import type { CompanionData, DexEntry, GiveResult, WantedItem } from '../domain/bridge';
import type { ControlChange, EngineControls, EngineId, EngineOption, OptionPage } from './bridge';
import { Bag, Boxes, type BagChanges } from './BagAndBoxes';
import { GameDex } from './GameDex';
import { TeamSide, WildDetails, wildHere, type TeamTab } from './TeamSide';
import {
  defaultConfig, defaultKeys, defaultPad, FILTERS, GAME_BUTTONS, keyName, rebind, SIZES,
  type Filter, type GameButton, type PadAction, type PlayerConfig, type Size,
} from './config';

type ListPage = 'main' | 'cheats' | 'restart' | 'quit' | OptionPage;
type Page = ListPage | 'dex' | 'bag' | 'boxes';

export interface MenuHandle {
  command: (command: Command) => void;
  /** Escolhendo um botão novo: consome a entrada e devolve true. */
  captureKey: (code: string) => boolean;
  capturePad: (pads: readonly PadState[]) => boolean;
}

/** Configurações de um jogo do FullDex ou de Switch. */
interface EngineMenu {
  id: EngineId;
  options: EngineOption[];
  volume: number;
  /** Há mudanças que fazem o jogo reabrir ao fechar o menu (só no FullDex). */
  changed: boolean;
  onOption: (id: string, value: string) => void;
  onVolume: (volume: number) => void;
  onFullscreen: () => void;
  /** null: este motor não deixa trocar os botões. */
  controls: EngineControls | null;
  /** Ação cuja tecla nova não pôde ser usada. */
  refused: string | null;
  onControl: (change: ControlChange) => void;
  onResetControls: (kind: ControlChange['kind']) => void;
}

interface MenuProps {
  ref: Ref<MenuHandle>;
  /** Controles e vídeo dos jogos que rodam no launcher. Os outros usam engine. */
  config?: PlayerConfig;
  engine?: EngineMenu;
  device: Device;
  gameId: string;
  title: string;
  canResume: boolean;
  hasState: boolean;
  quickResume: boolean;
  fast: boolean;
  fullscreen?: boolean;
  /** Pokédex no momento da pausa; null se este jogo não tem. */
  dex: { caught: Set<number>; seen: Set<number> } | null;
  /** Fichas da Pokédex deste jogo. */
  guide: () => Promise<DexEntry[] | null>;
  /** Equipe, mochila, caixas e local; undefined enquanto carrega, null se não há jogo salvo. */
  companion: CompanionData | null | undefined;
  /** O jogo informa onde o jogador está? */
  located: boolean;
  cheats: { id: string; on: boolean; note: string }[];
  /** Cheats permitidos nas Configurações: a mochila também muda. */
  cheating: boolean;
  onGive: (items: WantedItem[]) => Promise<GiveResult>;
  onCheat: (id: string) => void;
  onFast: () => void;
  onRestart: () => void;
  onSaveState: () => void;
  onLoadState: () => void;
  onChange?: (config: PlayerConfig) => void;
  onFullscreen?: (value: boolean) => void;
  onClose: () => void;
  onQuit: () => void;
}

/** Item do menu principal que abre cada página, quando não é o do próprio nome. */
/** No controle de 3DS, dois botões juntos mexem nas telas. */
const SCREEN_COMBOS: [text: TextKey, actions: string[]][] = [['n3Swap', ['nav', 'l']], ['n3Layout', ['nav', 'r']]];
const OPENED_BY: Partial<Record<Page, string>> = { graphics: 'settings', video: 'settings', gameplay: 'settings', controls: 'settings', advanced: 'settings' };
const CAPTURE_MS = 5000;
const ACTION_TEXT: Record<PadAction, TextKey | null> = {
  up: 'actUp', down: 'actDown', left: 'actLeft', right: 'actRight', menu: 'actMenu', fast: 'fastForward',
  a: null, b: null, start: null, select: null, l: null, r: null,
};
const SIZE_TEXT: Record<Size, TextKey> = { fit: 'sizeFit', integer: 'sizeInteger', stretch: 'sizeStretch' };
const FILTER_TEXT: Record<Filter, TextKey> = { sharp: 'filterSharp', smooth: 'filterSmooth', color: 'filterColor', lcd: 'filterLcd', scanlines: 'filterScanlines' };

const cycle = <T,>(values: readonly T[], current: T, step: number) => values[(values.indexOf(current) + step + values.length) % values.length];

export function PauseMenu({
  ref, config: given, engine, device, gameId, title, canResume, hasState, quickResume, fast, fullscreen = false,
  dex, guide, companion, located, cheats, cheating, onGive, onCheat, onChange = () => {}, onFullscreen = () => {}, onFast, onRestart, onSaveState, onLoadState, onClose, onQuit,
}: MenuProps) {
  const { t } = useI18n();
  const config = given ?? defaultConfig();
  const [page, setPage] = useState<Page>('main');
  const [index, setIndex] = useState(0);
  /** Nas Configurações: a seleção está nas categorias, e não nas opções da que está aberta. */
  const [picking, setPicking] = useState(false);
  const [editing, setEditing] = useState<'keyboard' | 'gamepad'>(device === 'keyboard' ? 'keyboard' : 'gamepad');
  const [capturing, setCapturing] = useState<string | null>(null);
  // Botões do controle já vistos soltos: só um aperto novo conta na captura.
  const released = useRef(false);
  const view = useRef<{ command: (command: Command) => void }>(null);
  const [tab, setTab] = useState<TeamTab>('party');
  /** Pokémon escolhido no lado esquerdo; null com a seleção no menu. */
  const [mon, setMon] = useState<number | null>(null);
  const [detailed, setDetailed] = useState(false);
  const [card, setCard] = useState<SheetCard>('summary');
  const [changes, setChanges] = useState<BagChanges>(new Map());
  const [entries, setEntries] = useState<DexEntry[] | null>(null);
  const family = device === 'keyboard' ? 'xbox' : device;

  useEffect(() => {
    if (!capturing) return;
    released.current = false;
    const timer = window.setTimeout(() => setCapturing(null), CAPTURE_MS);
    return () => window.clearTimeout(timer);
  }, [capturing]);

  useEffect(() => { if (tab === 'here' && !entries) void guide().then(next => setEntries(next ?? [])); }, [tab, entries, guide]);
  const wild = useMemo(() => wildHere(companion, entries), [companion, entries]);
  const openTab = (next: TeamTab) => { setTab(next); setMon(null); setDetailed(false); };

  const open = (next: Page, at = 0) => { setPage(next); setIndex(at); };
  const back = () => {
    if (page === 'main') { onClose(); return; }
    if (section >= 0 && !picking) { setPicking(true); return; }
    open('main', Math.max(0, pages.main().findIndex(item => item.id === (OPENED_BY[page] ?? page))));
  };
  const isSwitch = engine?.id === 'switch';
  const menuButton = device === 'keyboard' ? 'Esc' : buttonName(device, 9);
  const activeCheats = cheats.filter(cheat => cheat.on).length;
  const optionItems = (name: OptionPage): MenuItem[] => (engine?.options ?? []).filter(option => option.page === name).map(option => {
    if (option.labels) {
      const [label, shown] = [`sw_${option.id}`, option.labels[option.values.indexOf(option.value)]];
      return { id: option.id, label: isTextKey(label) ? t(label) : option.id, value: isTextKey(shown) ? t(shown) : shown, change: step => engine?.onOption(option.id, cycle(option.values, option.value, step)) };
    }
    const label = `opt_${option.id}`;
    const own = `val_${option.id}_${option.value}`;
    const shown = isTextKey(own) ? t(own) : option.values.join() === '0,1' || option.values.join() === '1,0' ? t(option.value === '1' ? 'on' : 'off')
      : option.id === 'wide_lines' ? `${option.value}p` : option.id === 'music' || option.id === 'effects' ? `${option.value}%` : option.id.endsWith('speed') ? `${option.value}×` : option.value === 'auto' ? t('optAuto') : option.value;
    // Na ordem natural, para ← diminuir e → aumentar.
    const ordered = option.values.every(value => Number.isFinite(Number(value))) ? [...option.values].sort((a, b) => Number(a) - Number(b)) : option.values;
    return { id: option.id, label: isTextKey(label) ? t(label) : option.id, value: shown, change: step => engine?.onOption(option.id, cycle(ordered, option.value, step)) };
  });
  /** Só com a permissão das Configurações. */
  const cheatsItem = (group = false): MenuItem[] => (!cheating ? [] : [{ id: 'cheats', group, icon: 'cheats', label: t('cheats'), value: activeCheats > 0 ? String(activeCheats) : undefined, confirm: () => open('cheats') }]);
  const backItem: MenuItem = { id: 'back', label: t('back'), confirm: back };

  const pages: Record<ListPage, () => MenuItem[]> = {
    main: () => [
      { id: 'resume', icon: 'resume', label: t('resume'), disabled: !canResume, confirm: onClose },
      { id: 'bag', icon: 'bag', label: t('compBag'), disabled: !canResume, confirm: () => open('bag') },
      { id: 'boxes', icon: 'boxes', label: t('compBoxes'), disabled: !canResume, confirm: () => open('boxes') },
      { id: 'dex', icon: 'dex', label: 'Pokédex', value: dex ? String(dex.caught.size) : undefined, disabled: !dex, confirm: () => open('dex') },
      // Os jogos de Switch não têm estados nem avanço rápido pelo launcher, e só alguns têm trapaças.
      ...(isSwitch ? cheatsItem(true) : [
        { id: 'save-state', group: true, icon: 'save', label: t('saveState'), disabled: !canResume, confirm: onSaveState },
        { id: 'load-state', icon: 'load', label: t('loadState'), value: hasState ? undefined : t('stateEmpty'), dim: !hasState, disabled: !canResume, confirm: onLoadState },
        { id: 'fast', icon: 'fast', label: t('fastForward'), value: t(fast ? 'on' : 'off'), confirm: onFast },
        ...cheatsItem(),
      ] satisfies MenuItem[]),
      { id: 'settings', group: true, icon: 'settings', label: t('settings'), confirm: () => { setPicking(true); open(sections[0].id); } },
      { id: 'restart', icon: 'restart', label: t('restartGame'), disabled: !canResume, confirm: () => open('restart') },
      { id: 'quit', icon: 'quit', label: t('quitGame'), confirm: () => (canResume ? open('quit') : onQuit()) },
    ],
    cheats: () => [
      { id: 'cheat-bag', label: t('cheatBag'), disabled: !canResume, confirm: () => open('bag') },
      ...cheats.map(({ id, on }): MenuItem => ({ id, label: t(`cheat_${id}` as TextKey), value: t(on ? 'on' : 'off'), change: () => onCheat(id) })),
      backItem,
    ],
    graphics: () => optionItems('graphics'),
    gameplay: () => optionItems('gameplay'),
    advanced: () => optionItems('advanced'),
    restart: () => [backItem, { id: 'confirm-restart', label: t('restartGame'), confirm: onRestart }],
    quit: () => [backItem, { id: 'confirm-quit', label: t('quitGame'), confirm: onQuit }],
    video: () => {
      if (engine) return [
        { id: 'fullscreen', label: t('fullscreenGame'), value: t(fullscreen ? 'on' : 'off'), change: engine.onFullscreen },
        { id: 'volume', label: t('volume'), value: `${engine.volume}%`, change: step => engine.onVolume(Math.min(100, Math.max(0, engine.volume + step * 10))) },
        ...optionItems('video'),
      ];
      const size = (step: number) => onChange({ ...config, size: cycle(SIZES, config.size, step) });
      const filter = (step: number) => onChange({ ...config, filter: cycle(FILTERS, config.filter, step) });
      return [
        { id: 'fullscreen', label: t('fullscreenGame'), value: t(fullscreen ? 'on' : 'off'), change: () => onFullscreen(!fullscreen) },
        { id: 'size', label: t('imageSize'), value: t(SIZE_TEXT[config.size]), change: size },
        { id: 'backdrop', label: t('sides'), value: t(config.backdrop ? 'sidesBlur' : 'sidesBlack'), change: () => onChange({ ...config, backdrop: !config.backdrop }) },
        { id: 'filter', label: t('filter'), value: t(FILTER_TEXT[config.filter]), change: filter },
        { id: 'volume', label: t('volume'), value: `${config.volume}%`, change: step => onChange({ ...config, volume: Math.min(100, Math.max(0, config.volume + step * 10)) }) },
      ];
    },
    controls: () => {
      const kind = editing === 'keyboard' ? 'key' : 'pad';
      const editingItem: MenuItem = { id: 'editing', label: t('adjusting'), value: t(editing), change: () => setEditing(editing === 'keyboard' ? 'gamepad' : 'keyboard') };
      const waiting = t(editing === 'keyboard' ? 'pressKey' : 'pressButton');
      if (engine) return [
        ...(engine.controls ? [
          editingItem,
          ...Object.entries(engine.controls).filter(([, control]) => control[kind] !== null).map(([action, control]): MenuItem => {
            const label = `ctl_${action}`;
            return {
              id: action, label: isTextKey(label) ? t(label) : action.toUpperCase(),
              value: capturing === action ? waiting : kind === 'key' ? keyName(control.key) : buttonName(family, swapFace(control.pad!)),
              confirm: () => setCapturing(action),
            };
          }),
          ...(isSwitch && editing === 'gamepad' ? [{ id: 'plus-hold', label: t('ctl_plus'), value: t('controlPlusHold', { button: buttonName(family, 9) }) }] : []),
          ...(engine.id === '3ds' && editing === 'gamepad' ? SCREEN_COMBOS.map(([text, actions]): MenuItem => ({ id: text, label: t(text), value: actions.map(action => buttonName(family, swapFace(engine.controls![action]!.pad!))).join(' + ') })) : []),
        ] : []),
        { id: 'menu', label: t('actMenu'), value: engine.controls && editing === 'gamepad' ? buttonName(family, 9) : menuButton },
        ...(engine.id === 'ds' ? [{ id: 'touch', label: t('optTouch'), value: t(editing === 'keyboard' ? 'mouseTouch' : 'optTouchPad', editing === 'keyboard' ? {} : { press: buttonName(family, 6) }) }] : []),
        ...(engine.controls ? [{ id: 'reset', label: t('resetControls'), confirm: () => engine.onResetControls(kind) }] : []),
        ...optionItems('controls'),
      ];
      const actions: PadAction[] = editing === 'keyboard' ? [...GAME_BUTTONS] : [...GAME_BUTTONS, 'fast', 'menu'];
      return [
        editingItem,
        ...actions.map((action): MenuItem => ({
          id: action,
          label: ACTION_TEXT[action] ? t(ACTION_TEXT[action]) : action.toUpperCase(),
          value: capturing === action ? waiting : editing === 'keyboard' ? keyName(config.keys[action as GameButton]) : buttonName(family, config.pad[action]),
          confirm: () => setCapturing(action),
        })),
        { id: 'reset', label: t('resetControls'), confirm: () => onChange(editing === 'keyboard' ? { ...config, keys: { ...defaultKeys } } : { ...config, pad: { ...defaultPad } }) },
      ];
    },
  };
  const graphical = engine?.options.some(option => option.page === 'graphics') ?? false;
  const sections: Section<OptionPage>[] = [
    ...(graphical ? [{ id: 'graphics' as const, icon: 'video' as const, label: t('graphics'), hint: t('graphicsHint') }] : []),
    { id: 'video', icon: graphical ? 'screen' : 'video', label: t('video'), hint: t(graphical ? 'videoSwitchHint' : 'videoHint') },
    ...(engine?.options.some(option => option.page === 'gameplay') ? [{ id: 'gameplay' as const, icon: 'dex' as const, label: t('gameplay'), hint: t(isSwitch ? 'gameplaySwitchHint' : 'gameplayHint') }] : []),
    { id: 'controls', icon: 'controls', label: t('controls'), hint: t(isSwitch ? 'controlsSwitchHint' : 'controlsHint') },
    ...(engine?.options.some(option => option.page === 'advanced') ? [{ id: 'advanced' as const, icon: 'settings' as const, label: t('advanced'), hint: t('advancedTuning') }] : []),
  ];
  const section = sections.findIndex(item => item.id === page);
  const openSection = (step: number) => open(sections[(section + step + sections.length) % sections.length].id);
  const choosing = section >= 0 && picking;
  const own = page === 'dex' || page === 'bag' || page === 'boxes';
  const items = own ? [] : pages[page]();
  const team = tab === 'party' ? companion?.party ?? [] : wild;
  const inDetail = page === 'main' && detailed && mon !== null;
  /** Ficha de um da equipe aberta: LB e RB trocam o cartão dela, não a lista. */
  const inSheet = inDetail && tab === 'party';
  const activate = (item: MenuItem) => {
    if (item.disabled) return;
    if (item.confirm) item.confirm();
    else item.change?.(1);
  };

  useImperativeHandle(ref, () => ({
    command(command) {
      if (capturing) return;
      if (own) { view.current?.command(command); return; }
      const step = tabStep(command);
      if (step && inSheet) { setCard(otherCard(card)); return; }
      if (step && page === 'main') { if (located) openTab(tab === 'party' ? 'here' : 'party'); return; }
      if (step && section >= 0) { openSection(step); return; }
      if (choosing) {
        const next = moveIndex(command, section, sections.length);
        if (next !== undefined) open(sections[next].id);
        else if (command === 'confirm' || command === 'right') setPicking(false);
        else if (command === 'back' || command === 'left') back();
        return;
      }
      if (page === 'main' && mon !== null) {
        const next = moveIndex(command, mon, team.length);
        if (next !== undefined) setMon(next);
        else if (command === 'confirm') setDetailed(true);
        else if (command === 'right' || (command === 'back' && detailed)) { if (!detailed || command === 'right') setMon(null); setDetailed(false); }
        else if (command === 'back') onClose();
        return;
      }
      if (page === 'main' && command === 'left' && team.length > 0) { setMon(0); return; }
      const item = items[index];
      const next = moveIndex(command, index, items.length);
      if (next !== undefined) setIndex(next);
      else if (command === 'left' && section >= 0 && !item?.change) setPicking(true);
      else if (command === 'left') item?.change?.(-1);
      else if (command === 'right') item?.change?.(1);
      if (command === 'confirm' && item) activate(item);
      if (command === 'back') back();
    },
    captureKey(code) {
      if (!capturing) return false;
      if (code !== 'Escape' && editing === 'gamepad') return true;
      if (code !== 'Escape' && engine) engine.onControl({ action: capturing, kind: 'key', value: code });
      else if (code !== 'Escape') onChange({ ...config, keys: rebind(config.keys, capturing as GameButton, code) });
      setCapturing(null);
      return true;
    },
    capturePad(pads) {
      if (!capturing) return false;
      if (editing === 'keyboard') return true;
      const pressed = pads.flatMap(pad => pad.buttons.findIndex(button => button.pressed)).find(button => button >= 0);
      if (pressed === undefined) released.current = true;
      else if (released.current) {
        if (engine) engine.onControl({ action: capturing, kind: 'pad', value: swapFace(pressed) });
        else onChange({ ...config, pad: rebind(config.pad, capturing as PadAction, pressed) });
        setCapturing(null);
      }
      return true;
    },
  }));

  if (page === 'dex' && dex) return <GameDex ref={view} gameId={gameId} dex={dex} guide={guide} device={device} onBack={back} />;
  if (page === 'bag') return <Bag ref={view} data={companion} device={device} onBack={back} onGive={onGive} reopens={engine?.id === '3ds' || isSwitch} changes={changes} onChanges={setChanges} />;
  if (page === 'boxes') return <Boxes ref={view} data={companion} device={device} onBack={back} />;
  if (own) return null;

  const cheat = page === 'cheats' ? cheats.find(({ id }) => id === items[index]?.id) : undefined;
  // No GBA, um ponto guardado só serve no mesmo formato de imagem: ao mudá-lo, o jogo volta ao último save.
  const format = engine?.id === 'gba' ? engine.options.find(option => option.id === 'widescreen') : undefined;
  const fromSave = format !== undefined && (format.value !== format.saved || items[index]?.id === 'widescreen');
  const headings: Record<Exclude<ListPage, 'main'>, TextKey> = { graphics: 'graphics', gameplay: 'gameplay', cheats: 'cheats', controls: 'controls', video: 'video', advanced: 'advanced', restart: 'restartGame', quit: 'quitGame' };
  /** Aviso embaixo da lista. */
  const status = (): string | undefined => {
    if (fromSave) return t('optFromSave');
    if (page === 'controls' && engine?.refused && engine.refused === items[index]?.id) return t('controlTaken');
    if (page === 'cheats') return cheat ? cheat.note : engine ? undefined : t('cheatsNote');
    const note = engine?.options.find(option => option.id === items[index]?.id)?.note;
    const hint = isTextKey(note) ? t(note) : undefined;
    if (page === 'advanced' && !engine?.changed) return [t('advancedStatus'), hint].filter(Boolean).join(' ');
    if (!isSwitch) return hint ?? (engine?.changed || page === 'gameplay' ? t('optReopen') : undefined);
    if (page === 'main') return device === 'keyboard' ? undefined : t('plusTip', { button: menuButton });
    return hint ?? (page === 'graphics' ? t('slowTip') : undefined);
  };
  const tabKeys = keyNames(device, [4, 5], ['Q', 'E']);
  const select: Hint = { keys: keyNames(device, [0], ['Enter']), label: t('navSelect') };
  const close: Hint = { keys: keyNames(device, [1], ['Esc']), label: t(page === 'main' ? detailed ? 'back' : 'navResume' : 'back'), onClick: () => (detailed ? setDetailed(false) : back()) };
  const hints: Hint[] = choosing ? [{ keys: ['↑', '↓'], label: t('navPage') }, select, close]
    : section >= 0 ? [{ keys: tabKeys, label: t('navPage') }, { keys: ['←', '→'], label: t('navChange') }, select, close]
    : page !== 'main' ? [select, close]
      : mon === null ? [...(located ? [{ keys: tabKeys, label: t('navTeam') }] : []), ...(team.length > 0 ? [{ keys: ['←'], label: t('navMons') }] : []), select, close]
        : [...(inSheet || located ? [{ keys: tabKeys, label: inSheet ? `${t('sheetSummary')} / ${t('sheetBattle')}` : t('navTeam') }] : []), ...(inSheet && team.length > 1 ? [{ keys: ['↑', '↓'], label: t('navOther') }] : []), { keys: ['→'], label: t('navMenu') }, ...(detailed ? [] : [{ keys: select.keys, label: t('navDetails') }]), close];
  return (
    <section className="menu" data-testid="pause-menu" data-page={page} data-sheet={inSheet} data-narrow={page === 'main' || page === 'restart' || page === 'quit'}>
      {section >= 0
        ? <div className="menu-side"><h2 className="side-title">{t('settings')}</h2><SectionCards sections={sections} open={sections[section].id} focused={choosing} onOpen={id => { if (!capturing) { setPicking(false); open(id); } }} /></div>
        : (
          <TeamSide
            located={located} tab={tab} data={companion} wild={wild} index={mon} keys={inSheet ? null : tabKeys} onTab={openTab}
            empty={!companion?.location ? 'compUnknownPlace' : entries ? 'compNoWild' : 'bankMoving'}
            onPick={position => { if (page !== 'main') return; setMon(position); setDetailed(true); }}
          />
        )}
      <div className="menu-content">
        {inDetail
          ? tab === 'party' ? companion?.party[mon] && <MonSheet mon={companion.party[mon]} card={card} keys={tabKeys} onCard={setCard} />
            : <div className="panel mon-panel">{wild[mon] && <WildDetails wild={wild[mon]} />}</div>
          : (
            <MenuList
              title={page === 'main' ? 'Menu' : t(headings[page])}
              aside={title}
              note={page === 'quit' ? t(quickResume ? 'quitResume' : 'quitWarning') : page === 'restart' ? t('quitWarning') : undefined}
              status={status()}
              items={items}
              index={choosing || (page === 'main' && mon !== null) ? null : index}
              onIndex={position => { if (!capturing) { setIndex(position); setMon(null); setPicking(false); } }}
              onActivate={item => { if (!capturing) activate(item); }}
            />
          )}
      </div>
      <HintBar hints={hints} device={device} />
    </section>
  );
}
