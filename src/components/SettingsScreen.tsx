import { useCallback, useEffect, useImperativeHandle, useState, type Ref } from 'react';
import type { EngineInfo, TrainerCard } from '../domain/bridge';
import { catalog } from '../domain/catalog';
import { EMULATOR_SLOTS, nextScale, type AppSettings, type Language } from '../domain/settings';
import type { Command, Device } from '../domain/input';
import { music } from '../domain/audio';
import { saveMessage } from '../domain/saveMessages';
import { LANGUAGES, useI18n, type TextKey } from '../domain/i18n';
import { MenuView, moveIndex, type MenuItem } from './MenuView';

type Page = 'main' | 'games' | 'game' | 'screen' | 'sound' | 'language' | 'engines';

export interface SettingsHandle { command: (command: Command) => void }

interface SettingsProps {
  ref: Ref<SettingsHandle>;
  settings: AppSettings;
  cards: Record<string, TrainerCard> | null;
  device: Device;
  onChange: (settings: AppSettings) => void;
  onClose: () => void;
  onCredits: () => void;
  onSavesChanged: () => void;
}

const RESOLUTIONS = ['1280x720', '1600x900', '1920x1080', '2560x1440'];
// Jogos de Switch ainda não abrem pelo launcher.
const games = catalog.filter(group => !group.platform.includes('Switch'))
  .flatMap(group => group.games.map(game => ({ id: game.id, title: game.title, platform: group.platform })));
const PARENT_ITEM: Record<Page, string> = { main: '', games: 'games', game: '', screen: 'screen', sound: 'sound', language: 'language', engines: 'engines' };
const HEADINGS: Record<Exclude<Page, 'game'>, TextKey> = {
  main: 'settings', games: 'myGames', screen: 'screen', sound: 'sound', language: 'language', engines: 'engines',
};
const fileName = (file: string) => file.split(/[\\/]/).pop() ?? file;

export function SettingsScreen({ ref, settings, cards, device, onChange, onClose, onCredits, onSavesChanged }: SettingsProps) {
  const { t } = useI18n();
  const bridge = window.launcher;
  const [page, setPage] = useState<Page>('main');
  const [selected, setSelected] = useState('');
  const [gameId, setGameId] = useState('');
  const [engines, setEngines] = useState<EngineInfo[]>([]);
  const [roms, setRoms] = useState<Record<string, string>>({});
  const [tracks, setTracks] = useState(0);
  const [installing, setInstalling] = useState('');
  const [status, setStatus] = useState('');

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
  }, [bridge, settings.paths]);
  // Voltar do Explorador de Arquivos também atualiza: o jogo recém-colocado na pasta aparece sozinho.
  useEffect(() => {
    const update = () => void refresh();
    update();
    window.addEventListener('focus', update);
    return () => window.removeEventListener('focus', update);
  }, [refresh]);

  const open = (next: Page, item = '') => { setPage(next); setSelected(item); setStatus(''); };
  const back = () => {
    if (page === 'main') onClose();
    else if (page === 'game') open('games', gameId);
    else open('main', PARENT_ITEM[page]);
  };
  const backItem: MenuItem = { id: 'back', label: t('back'), confirm: back };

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
    const file = await bridge?.chooseRom();
    if (!file) return;
    setPaths({ roms: { ...settings.paths.roms, [gameId]: file } });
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
  const pickFolder = async (key: 'romsDir' | 'savesDir') => {
    const folder = await bridge?.chooseFolder();
    if (folder) setPaths({ [key]: folder });
  };
  const pickEmulator = async (platform: string) => {
    const file = await bridge?.chooseProgram();
    if (file) setPaths({ emulators: { ...settings.paths.emulators, [platform]: file } });
  };

  const onOff = (value: boolean) => t(value ? 'on' : 'off');
  const fullscreen = settings.graphics.screenMode !== 'windowed';
  const game = games.find(entry => entry.id === gameId);
  const customSaves = settings.paths.savesDir !== '' && settings.paths.savesDir !== 'saves';

  const pages: Record<Page, () => MenuItem[]> = {
    main: () => [
      { id: 'games', icon: 'games', label: t('myGames'), value: Object.keys(roms).length ? t('gamesFound', { count: Object.keys(roms).length }) : undefined, confirm: () => open('games') },
      { id: 'screen', icon: 'screen', label: t('screen'), confirm: () => open('screen') },
      { id: 'sound', icon: 'sound', label: t('sound'), confirm: () => open('sound') },
      { id: 'language', icon: 'language', label: t('language'), value: LANGUAGES[settings.language], confirm: () => open('language', settings.language) },
      { id: 'engines', icon: 'engine', label: t('engines'), confirm: () => open('engines') },
      { id: 'credits', icon: 'credits', label: t('credits'), confirm: onCredits },
    ],
    games: () => [
      { id: 'roms-folder', label: t('openRomsFolder'), disabled: !bridge, confirm: () => void bridge?.openRomsFolder() },
      // Os que já têm jogo primeiro.
      ...[...games].sort((a, b) => Number(!roms[a.id]) - Number(!roms[b.id])).map((entry): MenuItem => ({
        id: entry.id, label: entry.title, value: roms[entry.id] ? `✔ ${t('ready')} · ${cards?.[entry.id] ? t('withSave', { trainer: cards[entry.id].trainer }) : t('withoutSave')}` : t('chooseFile'),
        confirm: () => { setGameId(entry.id); open('game'); },
      })),
      { id: 'roms-dir', label: t('romsDir'), value: settings.paths.romsDir || t('none'), disabled: !bridge, confirm: () => void pickFolder('romsDir') },
      ...(settings.paths.romsDir ? [{ id: 'roms-dir-clear', label: t('romsDirClear'), confirm: () => { setPaths({ romsDir: '' }); setSelected('roms-dir'); } }] : []),
      { id: 'saves-dir', label: t('savesDir'), value: customSaves ? settings.paths.savesDir : t('savesPlaceholder'), disabled: !bridge, confirm: () => void pickFolder('savesDir') },
      ...(customSaves ? [{ id: 'saves-dir-clear', label: t('savesDirClear'), confirm: () => { setPaths({ savesDir: 'saves' }); setSelected('saves-dir'); } }] : []),
      backItem,
    ],
    game: () => [
      { id: 'rom', label: t('chooseRom'), value: roms[gameId] ? fileName(roms[gameId]) : t('noRom'), disabled: !bridge, confirm: () => void pickRom() },
      ...(settings.paths.roms[gameId] ? [{ id: 'remove', label: t('removeRom'), confirm: removeRom }] : []),
      { id: 'import', label: t('importSave'), value: cards?.[gameId] ? t('withSave', { trainer: cards[gameId].trainer }) : t('withoutSave'), disabled: !bridge, confirm: () => void importSave() },
      backItem,
    ],
    screen: () => [
      { id: 'quick-resume', label: t('quickResume'), value: onOff(settings.quickResume), change: () => onChange({ ...settings, quickResume: !settings.quickResume }) },
      { id: 'ui-scale', label: t('uiScale'), value: `${settings.uiScale}%`, change: step => onChange({ ...settings, uiScale: nextScale(settings.uiScale, step) }) },
      { id: 'mode', label: t('fullscreen'), value: onOff(fullscreen), change: () => setGraphics({ screenMode: fullscreen ? 'windowed' : 'fullscreen' }) },
      {
        id: 'resolution', label: t('resolution'), value: settings.graphics.resolution, disabled: fullscreen,
        change: step => setGraphics({ resolution: RESOLUTIONS[(RESOLUTIONS.indexOf(settings.graphics.resolution) + step + RESOLUTIONS.length) % RESOLUTIONS.length] }),
      },
      backItem,
    ],
    sound: () => [
      { id: 'effects', label: t('effects'), value: onOff(settings.audio.effects), change: () => setAudio({ effects: !settings.audio.effects }) },
      { id: 'music', label: t('music'), value: onOff(settings.audio.music), change: () => setAudio({ music: !settings.audio.music }) },
      { id: 'volume', label: t('volume'), value: `${settings.audio.volume}%`, change: step => setAudio({ volume: Math.min(100, Math.max(0, settings.audio.volume + step * 5)) }) },
      { id: 'music-folder', label: t('openMusicFolder'), disabled: !bridge, confirm: () => void bridge?.openMusicFolder() },
      backItem,
    ],
    language: () => [
      ...Object.entries(LANGUAGES).map(([code, name]): MenuItem => ({
        id: code, label: name, value: code === settings.language ? '✔' : undefined, confirm: () => set({ language: code as Language }),
      })),
      backItem,
    ],
    engines: () => [
      ...engines.map((engine): MenuItem => ({
        id: engine.id, label: engine.name, value: engine.installed ? `✔ ${t('installed')}` : t('install', { size: engine.sizeMb }),
        confirm: () => { if (!engine.installed) void install(engine); },
      })),
      ...EMULATOR_SLOTS.filter(slot => slot.platform !== 'switch').flatMap((slot): MenuItem[] => {
        const custom = settings.paths.emulators[slot.platform];
        const clear = () => {
          const emulators = { ...settings.paths.emulators };
          delete emulators[slot.platform];
          setPaths({ emulators });
        };
        return [{
          id: `custom-${slot.platform}`, label: t('otherEmulator', { platform: slot.label }), value: custom ? `${fileName(custom)} ✕` : t('launcherDefault'),
          disabled: !bridge, confirm: () => (custom ? clear() : void pickEmulator(slot.platform)),
        }];
      }),
      backItem,
    ],
  };
  const items = pages[page]();
  // Guarda o item, não a posição: a lista muda de ordem quando um jogo é encontrado.
  const index = Math.max(0, items.findIndex(item => item.id === selected));
  const activate = (item: MenuItem) => {
    if (item.disabled) return;
    if (item.confirm) item.confirm();
    else item.change?.(1);
  };

  useImperativeHandle(ref, () => ({
    command(command) {
      const item = items[index];
      const next = moveIndex(command, index, items.length, page === 'main');
      if (next !== undefined) setSelected(items[next].id);
      else if (command === 'left' && !item.disabled) item.change?.(-1);
      else if (command === 'right' && !item.disabled) item.change?.(1);
      else if (command === 'confirm') activate(item);
      else if (command === 'back') back();
    },
  }));

  const notes: Partial<Record<Page, string>> = {
    games: t('romsNote'),
    game: t('gameNote'),
    sound: t('musicNote', { count: tracks }),
    engines: t(bridge ? 'enginesNote' : 'desktopAvailable'),
  };
  return (
    <MenuView
      testId="settings"
      page={page}
      title={page === 'game' ? game?.title ?? '' : t(HEADINGS[page])}
      aside={page === 'main' ? undefined : page === 'game' ? game?.platform : t('settings')}
      note={notes[page]}
      status={status}
      items={items}
      index={index}
      grid={page === 'main'}
      device={device}
      backLabel={t(page === 'main' ? 'close' : 'back')}
      onIndex={position => setSelected(items[position].id)}
      onActivate={activate}
      onBack={back}
    />
  );
}
