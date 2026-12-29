import { applyLook, isLook, LOOKS, SKIN_NAMES, SKINS, themed, type Look } from '../domain/theme';
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import type { EngineInfo, TrainerCard } from '../domain/bridge';
import { catalog } from '../domain/catalog';
import { CHEAT_GUIDE, cheatsIn, cheatText } from '../domain/cheatGuide';
import { cheatsAllowed, EMULATOR_SLOTS, MAX_FOLDERS, nextCheats, nextScale, type AppSettings, type Language } from '../domain/settings';
import { tabStep, type Command, type Device } from '../domain/input';
import { music } from '../domain/audio';
import { saveMessage } from '../domain/saveMessages';
import { LANGUAGES, isTextKey, useI18n } from '../domain/i18n';
import { gameArt } from '../domain/art';
import { CreditsList } from './CreditsScreen';
import { MenuList, moveIndex, SectionCards, type MenuItem, type Section } from './MenuView';
import { HintBar, keyNames, Panel, type Hint } from './ui';

type SectionId = 'games' | 'cheats' | 'screen' | 'sound' | 'language' | 'engines' | 'credits';
/** main: a seleção está nos cartões das páginas; credits: lendo os Créditos; game: um jogo aberto a partir de Meus jogos; cheatGuide: o que cada cheat faz; look: os temas. */
type Page = 'main' | 'game' | 'cheatGuide' | 'look' | SectionId;

export interface SettingsHandle { command: (command: Command) => void }

interface SettingsProps {
  ref: Ref<SettingsHandle>;
  settings: AppSettings;
  cards: Record<string, TrainerCard> | null;
  device: Device;
  onChange: (settings: AppSettings) => void;
  onClose: () => void;
  onSavesChanged: () => void;
}

const RESOLUTIONS = ['1280x720', '1600x900', '1920x1080', '2560x1440'];
const games = catalog.flatMap(group => group.games.map(game => ({ id: game.id, title: game.title, platform: group.platform })));
const fileName = (file: string) => file.split(/[\\/]/).pop() ?? file;

export function SettingsScreen({ ref, settings, cards, device, onChange, onClose, onSavesChanged }: SettingsProps) {
  const { t } = useI18n();
  const bridge = window.launcher;
  const [page, setPage] = useState<Page>('main');
  const [section, setSection] = useState<SectionId>('games');
  const [selected, setSelected] = useState('');
  const [gameId, setGameId] = useState('');
  const [engines, setEngines] = useState<EngineInfo[]>([]);
  const [roms, setRoms] = useState<Record<string, string>>({});
  const [unprepared, setUnprepared] = useState<string[]>([]);
  const [canWiden, setCanWiden] = useState(false);
  const [tracks, setTracks] = useState(0);
  const [installing, setInstalling] = useState('');
  const [status, setStatus] = useState('');
  const [folders, setFolders] = useState({ roms: 'Roms', saves: 'saves' });
  const content = useRef<HTMLDivElement>(null);

  const set = (patch: Partial<AppSettings>) => onChange({ ...settings, ...patch });
  const setPaths = (patch: Partial<AppSettings['paths']>) => set({ paths: { ...settings.paths, ...patch } });
  const setAudio = (patch: Partial<AppSettings['audio']>) => set({ audio: { ...settings.audio, ...patch } });
  const setGraphics = (patch: Partial<AppSettings['graphics']>) => {
    const graphics = { ...settings.graphics, ...patch };
    set({ graphics });
    void bridge?.applyWindow(graphics);
  };

  const refresh = useCallback(async () => {
    void music.refresh().then(setTracks);
    const library = await bridge?.library(settings.paths);
    if (!library) return;
    setEngines(library.engines);
    setRoms(library.roms);
    setUnprepared(library.unprepared ?? []);
    setCanWiden(library.wideGameBoy === true);
    if (library.folders) setFolders(library.folders);
  }, [bridge, settings.paths]);
  // Voltar do Explorador de Arquivos também atualiza: o jogo recém-colocado na pasta aparece sozinho.
  useEffect(() => {
    const update = () => void refresh();
    update();
    window.addEventListener('focus', update);
    return () => window.removeEventListener('focus', update);
  }, [refresh]);

  const open = (next: Page, item = '') => { setPage(next); setSelected(item); setStatus(''); };
  const enter = (next: SectionId) => {
    setSection(next);
    open(next, next === 'language' ? settings.language : '');
  };
  const back = () => {
    if (page === 'main') onClose();
    else if (page === 'game') open('games', gameId);
    else if (page === 'cheatGuide') open('cheats', 'cheat-guide');
    else if (page === 'look') open('screen', 'look');
    else open('main');
  };

  const install = async (engine: EngineInfo) => {
    if (!bridge || installing) return;
    setInstalling(engine.id);
    setStatus(t('downloading'));
    const result = await bridge.installEngine(engine.id);
    setStatus(t(result.ok ? 'installedNow' : 'installFailed', { engine: engine.name }));
    setInstalling('');
    await refresh();
  };
  const pickRom = async () => {
    const choice = await bridge?.chooseRom({ gameId, paths: settings.paths });
    if (!choice) return;
    if ('error' in choice) { setStatus(t(isTextKey(choice.error) ? choice.error : 'unexpected', { game: game?.title ?? '', version: choice.version ?? '' })); return; }
    setPaths({ roms: { ...settings.paths.roms, [gameId]: choice.file } });
    setStatus(t('gameReady'));
  };
  const removeRom = () => {
    const chosen = { ...settings.paths.roms };
    delete chosen[gameId];
    setPaths({ roms: chosen });
    setSelected('rom');
  };
  const importSave = async () => {
    const result = await bridge?.importSave({ paths: settings.paths, language: settings.language, gameId });
    if (!result) return;
    setStatus(saveMessage(result, t));
    if (result.ok) onSavesChanged();
  };
  const { romsDirs } = settings.paths;
  const addFolder = async () => {
    const folder = await bridge?.chooseFolder();
    if (!folder) return;
    const same = (other: string) => other.toLowerCase() === folder.toLowerCase();
    if ([...romsDirs, folders.roms].some(same)) { setStatus(t('folderAlready')); return; }
    setPaths({ romsDirs: [...romsDirs, folder] });
    setStatus(t('folderAdded'));
  };
  const dropFolder = (folder: string) => {
    const at = romsDirs.indexOf(folder);
    const left = romsDirs.filter(other => other !== folder);
    setPaths({ romsDirs: left });
    setSelected(left[Math.min(at, left.length - 1)] ?? 'roms-add');
    setStatus(t('folderRemoved'));
  };
  const pickEmulator = async (platform: string) => {
    const file = await bridge?.chooseProgram();
    if (file) setPaths({ emulators: { ...settings.paths.emulators, [platform]: file } });
  };

  const titles = (ids: readonly string[]) => games.filter(entry => ids.includes(entry.id)).map(entry => entry.title.replace(/^Pokémon (Legends: )?/, '')).join(', ');
  const lookName = (look: Look) => (look === 'dynamic' ? t('lookDynamic') : look === 'classic' ? t('lookClassic') : SKIN_NAMES[look]);
  /** Na página dos temas, o que está sob a seleção aparece antes de ser escolhido. */
  const tried = page === 'look' && isLook(selected) ? selected : settings.look;
  useLayoutEffect(() => { applyLook(tried, settings.tone); return () => applyLook(settings.look, settings.tone); }, [tried, settings.look, settings.tone]);
  if (page === 'look') applyLook(tried, settings.tone); // vale já neste desenho

  const onOff = (value: boolean) => t(value ? 'on' : 'off');
  const fullscreen = settings.graphics.screenMode !== 'windowed';
  const game = games.find(entry => entry.id === gameId);
  const customSaves = settings.paths.savesDir !== '' && settings.paths.savesDir !== 'saves';

  const cheating = games.filter(entry => cheatsAllowed(settings, entry.id)).length;
  const mixed = cheating > 0 && cheating < games.length;
  const ownCheats = useRef(mixed ? settings.cheats : null); // a escolha de cada jogo, para voltar a ela
  const cheatsForAll = (step: number) => {
    if (mixed) ownCheats.current = settings.cheats;
    set({ cheats: nextCheats(mixed ? 'mixed' : cheating > 0 ? 'on' : 'off', ownCheats.current, step) });
  };
  const cheatsForGame = (id: string) => set({ cheats: { ...settings.cheats, games: { ...settings.cheats.games, [id]: !cheatsAllowed(settings, id) } } });
  const cheatName = (id: string) => { const key = `cheat_${id}`; return isTextKey(key) ? t(key) : id; };

  const found = games.filter(entry => roms[entry.id]);
  const configured = found.filter(entry => !unprepared.includes(entry.id));
  // Os que já têm arquivo e só precisam do preparo vêm antes dos que nem arquivo têm.
  const waiting = [...found.filter(entry => unprepared.includes(entry.id)), ...games.filter(entry => !roms[entry.id])];
  const gameItem = (entry: (typeof games)[number]): MenuItem => ({
    id: entry.id, image: gameArt(entry.id).logo, label: entry.title,
    value: roms[entry.id] ? `${unprepared.includes(entry.id) ? t('needsSetup') : `✔ ${t('ready')}`} · ${cards?.[entry.id] ? t('withSave', { trainer: cards[entry.id].trainer }) : t('withoutSave')}` : t('chooseFile'),
    confirm: () => { setGameId(entry.id); open('game'); },
  });
  const pages: Record<Exclude<Page, 'main' | 'credits'>, () => MenuItem[]> = {
    games: () => [
      { id: 'roms-folder', icon: 'load', label: t('openRomsFolder'), value: folders.roms, disabled: !bridge, confirm: () => void bridge?.openRomsFolder() },
      { id: 'saves-folder', icon: 'save', label: t('openSavesFolder'), value: folders.saves, disabled: !bridge, confirm: () => void bridge?.openSavesFolder(settings.paths) },
      ...(customSaves ? [{ id: 'saves-dir-clear', label: t('savesDirClear'), confirm: () => { setPaths({ savesDir: 'saves' }); setSelected('saves-folder'); } }] : []),
      { id: 'roms-add', group: true, icon: 'settings', label: t('romsDirs'), value: t('addFolder'), disabled: !bridge || romsDirs.length >= MAX_FOLDERS, confirm: () => void addFolder() },
      ...romsDirs.map((folder): MenuItem => ({ id: folder, icon: 'load', label: folder, value: `${t('removeFolder')} ✕`, confirm: () => dropFolder(folder) })),
      ...[waiting, configured].flatMap(list => list.map((entry, index) => ({ ...gameItem(entry), group: index === 0 }))),
    ],
    cheats: () => [
      { id: 'cheats-all', icon: 'cheats', label: t('cheatsAll'), value: mixed ? t('cheatsMixed', { count: cheating }) : onOff(cheating > 0), change: cheatsForAll },
      { id: 'cheat-guide', icon: 'dex', label: t('cheatGuide'), value: `${CHEAT_GUIDE.length} ›`, confirm: () => open('cheatGuide') },
      ...[found, games.filter(entry => !roms[entry.id])].flatMap(list => list.map((entry, index): MenuItem => ({
        id: entry.id, group: index === 0, image: gameArt(entry.id).logo, label: entry.title, value: onOff(cheatsAllowed(settings, entry.id)), change: () => cheatsForGame(entry.id),
      }))),
    ],
    cheatGuide: () => CHEAT_GUIDE.map((cheat): MenuItem => ({ id: cheat.id, label: cheatName(cheat.id), value: cheat.games.length === games.length ? t('cheatEveryGame') : t('cheatGames', { count: cheat.games.length }) })),
    game: () => [
      { id: 'rom', label: t('chooseRom'), value: roms[gameId] ? fileName(roms[gameId]) : t('noRom'), disabled: !bridge, confirm: () => void pickRom() },
      ...(settings.paths.roms[gameId] ? [{ id: 'remove', label: t('removeRom'), confirm: removeRom }] : []),
      { id: 'import', label: t('importSave'), value: cards?.[gameId] ? t('withSave', { trainer: cards[gameId].trainer }) : t('withoutSave'), disabled: !bridge, confirm: () => void importSave() },
      { id: 'cheats', label: t('cheatsGame'), value: onOff(cheatsAllowed(settings, gameId)), change: () => cheatsForGame(gameId) },
    ],
    screen: () => [
      { id: 'quick-resume', label: t('quickResume'), value: onOff(settings.quickResume), change: () => onChange({ ...settings, quickResume: !settings.quickResume }) },
      ...(canWiden ? [{ id: 'wide-game-boy', label: t('wideGameBoy'), value: onOff(settings.gameBoyMode === 'wide'), change: () => set({ gameBoyMode: settings.gameBoyMode === 'wide' ? 'classic' : 'wide' }) }] : []),
      { id: 'look', label: t('look'), value: `${lookName(settings.look)} ›`, confirm: () => open('look', settings.look) },
      { id: 'tone', label: t('tone'), value: t(settings.tone === 'dark' ? 'toneDark' : 'toneLight'), change: () => set({ tone: settings.tone === 'dark' ? 'light' : 'dark' }) },
      { id: 'ui-scale', label: t('uiScale'), value: `${settings.uiSize}%`, change: step => onChange({ ...settings, uiSize: nextScale(settings.uiSize, step) }) },
      { id: 'pad-layout', label: t('padLayout'), value: t(settings.padLayout === 'nintendo' ? 'padNintendo' : 'padStandard'), change: () => onChange({ ...settings, padLayout: settings.padLayout === 'nintendo' ? 'standard' : 'nintendo' }) },
      { id: 'discord', group: true, label: t('discord'), value: onOff(settings.presence), change: () => set({ presence: !settings.presence }) },
      { id: 'mode', group: true, label: t('fullscreen'), value: onOff(fullscreen), change: () => setGraphics({ screenMode: fullscreen ? 'windowed' : 'fullscreen' }) },
      {
        id: 'resolution', label: t('resolution'), value: settings.graphics.resolution, disabled: fullscreen,
        change: step => setGraphics({ resolution: RESOLUTIONS[(RESOLUTIONS.indexOf(settings.graphics.resolution) + step + RESOLUTIONS.length) % RESOLUTIONS.length] }),
      },
    ],
    look: () => LOOKS.map((look): MenuItem => ({
      id: look, group: look === LOOKS[2], label: lookName(look), value: look === settings.look ? '✔' : undefined, confirm: () => set({ look }),
    })),
    sound: () => [
      { id: 'effects', label: t('effects'), value: onOff(settings.audio.effects), change: () => setAudio({ effects: !settings.audio.effects }) },
      { id: 'music', label: t('music'), value: onOff(settings.audio.music), change: () => setAudio({ music: !settings.audio.music }) },
      { id: 'volume', label: t('volume'), value: `${settings.audio.volume}%`, change: step => setAudio({ volume: Math.min(100, Math.max(0, settings.audio.volume + step * 5)) }) },
      { id: 'music-folder', label: t('openMusicFolder'), disabled: !bridge, confirm: () => void bridge?.openMusicFolder() },
    ],
    language: () => [
      ...Object.entries(LANGUAGES).map(([code, name]): MenuItem => ({
        id: code, label: name, value: code === settings.language ? '✔' : undefined, confirm: () => set({ language: code as Language }),
      })),
    ],
    engines: () => [
      ...engines.map((engine): MenuItem => ({
        id: engine.id, label: engine.name, value: engine.installed ? `✔ ${t('installed')}` : t('install', { size: engine.sizeMb }),
        confirm: () => { if (!engine.installed) void install(engine); },
      })),
      ...EMULATOR_SLOTS.flatMap((slot): MenuItem[] => {
        const custom = settings.paths.emulators[slot.platform];
        const clear = () => {
          const emulators = { ...settings.paths.emulators };
          delete emulators[slot.platform];
          setPaths({ emulators });
        };
        return [{
          id: `custom-${slot.platform}`, label: t(slot.platform === 'switch' ? 'yourEmulator' : 'otherEmulator', { platform: slot.label }),
          value: custom ? `${fileName(custom)} ✕` : t(slot.platform === 'switch' ? 'chooseFile' : 'launcherDefault'),
          disabled: !bridge, confirm: () => (custom ? clear() : void pickEmulator(slot.platform)),
        }];
      }),
    ],
  };
  const sections: Section<SectionId>[] = [
    { id: 'games', icon: 'games', label: t('myGames'), hint: found.length ? t('gamesFound', { count: found.filter(entry => !unprepared.includes(entry.id)).length }) : t('chooseFile') },
    { id: 'cheats', icon: 'cheats', label: t('cheats'), hint: mixed ? t('cheatsMixed', { count: cheating }) : onOff(cheating > 0) },
    { id: 'screen', icon: 'screen', label: t('screen'), hint: t('screenHint') },
    { id: 'sound', icon: 'sound', label: t('sound'), hint: t('soundHint') },
    { id: 'language', icon: 'language', label: t('language'), hint: LANGUAGES[settings.language] },
    { id: 'engines', icon: 'engine', label: t('engines'), hint: t('enginesHint') },
    { id: 'credits', icon: 'credits', label: t('credits'), hint: t('creditsHint') },
  ];
  const shown = page === 'game' || page === 'cheatGuide' || page === 'look' ? page : section;
  const items = shown === 'credits' ? [] : pages[shown]();
  // Guarda o item, não a posição: a lista muda de ordem quando um jogo é encontrado.
  const index = Math.max(0, items.findIndex(item => item.id === selected));
  const openAt = (position: number) => {
    const next = sections[(position + sections.length) % sections.length].id;
    if (page === 'main') { setSection(next); open('main'); } else enter(next);
  };
  const activate = (item: MenuItem) => {
    if (item.disabled) return;
    if (item.confirm) item.confirm();
    else item.change?.(1);
  };

  useImperativeHandle(ref, () => ({
    command(command) {
      const at = sections.findIndex(item => item.id === section);
      const step = tabStep(command);
      if (step) { openAt(at + step); return; }
      if (page === 'main') {
        const next = moveIndex(command, at, sections.length);
        if (next !== undefined) openAt(next);
        else if (command === 'confirm' || command === 'right') enter(section);
        else if (command === 'back') back();
        return;
      }
      if (page === 'credits') {
        if (command === 'up' || command === 'down') content.current?.querySelector('.credits-list')?.scrollBy({ top: command === 'up' ? -120 : 120 });
        else if (command === 'back' || command === 'left') back();
        return;
      }
      const item = items[index];
      const next = moveIndex(command, index, items.length);
      if (next !== undefined) setSelected(items[next].id);
      else if (command === 'left' && !item?.change) back();
      else if (command === 'left' && !item.disabled) item.change?.(-1);
      else if (command === 'right' && !item?.disabled) item?.change?.(1);
      else if (command === 'confirm' && item) activate(item);
      else if (command === 'back') back();
    },
  }));

  const about = items[index]?.id ?? '';
  const inGame = games.find(entry => entry.id === about);
  const guided = CHEAT_GUIDE.find(cheat => cheat.id === about);
  const notes: Partial<Record<SectionId | 'game' | 'cheatGuide' | 'look', string>> = {
    games: inGame ? t('settingsGame') : about.startsWith('saves') ? undefined : t('romsNote'),
    cheats: inGame ? t('cheatsInGame', { list: cheatsIn(inGame.id).map(cheatName).join(', ') }) : t('cheatsAllNote'),
    cheatGuide: guided && `${cheatText(guided.id, settings.language)}${guided.games.length === games.length ? '' : ` ${t('cheatWhere', { games: titles(guided.games) })}`}`,
    game: t(selected === 'cheats' ? 'cheatsGameNote' : 'gameNote'),
    look: t(tried === 'dynamic' ? 'lookDynamicNote' : tried === 'classic' ? 'lookClassicNote' : 'lookFixedNote', { games: tried === 'dynamic' || tried === 'classic' ? '' : titles(SKINS[tried]) }),
    screen: page === 'screen' && selected === 'discord' ? t('discordNote') : page === 'screen' && (selected === 'look' || selected === 'tone') ? t(selected === 'look' ? 'lookNote' : 'toneNote') : page === 'screen' && selected === 'pad-layout' ? t(settings.padLayout === 'nintendo' ? 'padNintendoNote' : 'padStandardNote') : page === 'screen' && selected === 'wide-game-boy' ? t('wideGameBoyNote') : undefined,
    sound: t('musicNote', { count: tracks }),
    engines: t(bridge ? 'enginesNote' : 'desktopAvailable'),
  };
  const hints: Hint[] = [
    { keys: keyNames(device, [4, 5], ['Q', 'E']), label: t('navPage') },
    page === 'credits' ? { keys: ['↑', '↓'], label: t('hintScroll') } : { keys: keyNames(device, [0], ['Enter']), label: t('navSelect') },
    { keys: keyNames(device, [1], ['Esc']), label: t(page === 'main' ? 'close' : 'back'), onClick: back },
  ];
  return (
    <section className="menu" {...themed(undefined, tried)} data-testid="settings" data-page={page}>
      <div className="menu-side">
        <h2 className="side-title">{t('hintSettings')}</h2>
        <SectionCards sections={sections} open={section} focused={page === 'main'} onOpen={enter} />
      </div>
      <div className="menu-content" ref={content}>
        {shown === 'credits' ? <Panel title={t('credits')} className={page === 'credits' ? 'is-reading' : ''}><CreditsList /></Panel> : (
          <MenuList
            title={page === 'game' ? game?.title ?? '' : page === 'look' ? t('look') : page === 'cheatGuide' ? t('cheatGuide') : sections.find(item => item.id === section)?.label ?? ''}
            aside={page === 'game' ? game?.platform : undefined}
            note={notes[shown]}
            status={status}
            items={items}
            index={page === 'main' ? null : index}
            onIndex={position => { if (page === 'main') setPage(section as Page); setSelected(items[position].id); }}
            onActivate={activate}
          />
        )}
      </div>
      <HintBar hints={hints} device={device} />
    </section>
  );
}
