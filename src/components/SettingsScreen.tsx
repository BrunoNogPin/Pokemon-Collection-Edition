import { useCallback, useEffect, useState } from 'react';
import type { EngineInfo } from '../domain/bridge';
import { catalog } from '../domain/catalog';
import { EMULATOR_SLOTS, type AppSettings, type Language } from '../domain/settings';
import { music } from '../domain/audio';
import { LANGUAGES, useI18n, type TextKey } from '../domain/i18n';

interface SettingsProps {
  settings: AppSettings;
  onChange: (settings: AppSettings) => void;
  onClose: () => void;
  onCredits: () => void;
}

const games = catalog.flatMap(g => g.games.map(game => ({ id: game.id, title: game.title, platform: g.platform })));

export function SettingsScreen({ settings, onChange, onClose, onCredits }: SettingsProps) {
  const [engines, setEngines] = useState<EngineInfo[]>([]);
  const [roms, setRoms] = useState<Record<string, string>>({});
  const [installing, setInstalling] = useState('');
  const [message, setMessage] = useState<{ key: TextKey; engine: string } | null>(null);
  const { t } = useI18n();
  const [tracks, setTracks] = useState(0);
  useEffect(() => { void music.refresh().then(setTracks); }, []);
  const setAudio = (change: Partial<AppSettings['audio']>) => set({ audio: { ...settings.audio, ...change } });
  const bridge = window.launcher;

  const set = (patch: Partial<AppSettings>) => onChange({ ...settings, ...patch });
  const setPaths = (paths: AppSettings['paths']) => set({ paths });
  const setGraphics = (graphics: AppSettings['graphics']) => {
    set({ graphics });
    void bridge?.applyWindow(graphics);
  };

  const refresh = useCallback(async () => {
    const library = await bridge?.library(settings.paths);
    if (!library) return;
    setEngines(library.engines);
    setRoms(library.roms);
  }, [bridge, settings.paths]);
  useEffect(() => { void refresh(); }, [refresh]);

  const install = async (engine: EngineInfo) => {
    if (!bridge) return;
    setInstalling(engine.id);
    setMessage({ key: 'downloading', engine: engine.name });
    const result = await bridge.installEngine(engine.id);
    setMessage({ key: result.ok ? 'installedNow' : 'installFailed', engine: engine.name });
    setInstalling('');
    await refresh();
  };

  const pickRom = async (gameId: string) => {
    const file = await bridge?.chooseRom();
    if (file) setPaths({ ...settings.paths, roms: { ...settings.paths.roms, [gameId]: file } });
  };

  const removeRom = (gameId: string) => {
    const chosen = { ...settings.paths.roms };
    delete chosen[gameId];
    setPaths({ ...settings.paths, roms: chosen });
  };

  return (
    <section className="settings" data-testid="settings" aria-label={t('settings')}>
      <header className="settings-header">
        <h2>{t('settings')}</h2>
        <div className="settings-actions">
          <button type="button" onClick={onCredits}>{t('credits')}</button>
          <button type="button" onClick={onClose} aria-label={t('close')}>✕ <kbd>Esc</kbd></button>
        </div>
      </header>
      <div className="settings-body">
        <fieldset>
          <legend>{t('screen')}</legend>
          <label>{t('language')}
            <select data-testid="language" value={settings.language} onChange={e => set({ language: e.target.value as Language })}>
              {Object.entries(LANGUAGES).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
          </label>
          <label>{t('screenMode')}
            <select value={settings.graphics.screenMode === 'windowed' ? 'windowed' : 'fullscreen'} onChange={e => setGraphics({ ...settings.graphics, screenMode: e.target.value as AppSettings['graphics']['screenMode'] })}>
              <option value="windowed">{t('windowed')}</option>
              <option value="fullscreen">{t('fullscreen')}</option>
            </select>
          </label>
          <label>{t('resolution')}
            <select value={settings.graphics.resolution} onChange={e => setGraphics({ ...settings.graphics, resolution: e.target.value })}>
              <option value="1280x720">1280x720</option>
              <option value="1600x900">1600x900</option>
              <option value="1920x1080">1920x1080</option>
              <option value="2560x1440">2560x1440</option>
            </select>
          </label>
        </fieldset>
        <fieldset>
          <legend>{t('sound')}</legend>
          <label><span><input type="checkbox" checked={settings.audio.effects} onChange={e => setAudio({ effects: e.target.checked })} />{t('effects')}</span></label>
          <label><span><input type="checkbox" checked={settings.audio.music} onChange={e => setAudio({ music: e.target.checked })} />{t('music')}</span></label>
          <label>{t('volume')} ({settings.audio.volume}%)
            <input type="range" min={0} max={100} step={5} value={settings.audio.volume} onChange={e => setAudio({ volume: Number(e.target.value) })} />
          </label>
          <p className="settings-note">{t('musicNote', { count: tracks })}</p>
          {window.launcher && <button type="button" onClick={() => void window.launcher?.openMusicFolder()}>{t('openMusicFolder')}</button>}
        </fieldset>
        <fieldset>
          <legend>{t('engines')}</legend>
          {!bridge && <p className="settings-note">{t('desktopAvailable')}</p>}
          {engines.map(engine => (
            <div key={engine.id} className="engine-row">
              <span>{engine.name} <small>{engine.version} · {engine.license}</small></span>
              {engine.installed
                ? <span className="engine-ok">{t('installed')}</span>
                : <button type="button" disabled={installing !== ''} onClick={() => void install(engine)}>{t('install', { size: engine.sizeMb })}</button>}
            </div>
          ))}
          <p className="settings-note" role="status">{message ? t(message.key, { engine: message.engine }) : t('enginesNote')}</p>
        </fieldset>
        <fieldset>
          <legend>{t('folders')}</legend>
          <label>{t('romsDir')}
            <input type="text" spellCheck={false} value={settings.paths.romsDir} onChange={e => setPaths({ ...settings.paths, romsDir: e.target.value })} placeholder="C:\ROMs\Pokemon" />
          </label>
          <label>{t('savesDir')}
            <input type="text" spellCheck={false} value={settings.paths.savesDir} onChange={e => setPaths({ ...settings.paths, savesDir: e.target.value })} placeholder={t('savesPlaceholder')} />
          </label>
          <p className="settings-note">{t('romsNote')}</p>
        </fieldset>
        <fieldset>
          <legend>{t('otherEmulator')}</legend>
          {EMULATOR_SLOTS.filter(slot => slot.platform !== 'switch').map(slot => (
            <label key={slot.platform}>{slot.label}
              <input type="text" spellCheck={false} value={settings.paths.emulators[slot.platform] ?? ''} onChange={e => setPaths({ ...settings.paths, emulators: { ...settings.paths.emulators, [slot.platform]: e.target.value } })} placeholder={t('emulatorPlaceholder')} />
            </label>
          ))}
        </fieldset>
        <fieldset className="settings-wide">
          <legend>{t('gameRoms')}</legend>
          <div className="rom-associations">
            {games.map(g => (
              <div key={g.id} className="rom-row">
                <span className="rom-game">{g.title} <small>({g.platform})</small></span>
                <span className="rom-path" title={roms[g.id]}>{roms[g.id] ?? t('noRom')}</span>
                <button type="button" disabled={!bridge} onClick={() => void pickRom(g.id)}>{t('browse')}</button>
                {settings.paths.roms[g.id] && <button type="button" aria-label={t('removeRom', { game: g.title })} onClick={() => removeRom(g.id)}>✕</button>}
              </div>
            ))}
          </div>
        </fieldset>
      </div>
    </section>
  );
}
