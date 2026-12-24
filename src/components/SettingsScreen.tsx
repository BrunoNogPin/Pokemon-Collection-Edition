import { useCallback, useEffect, useState } from 'react';
import type { EngineInfo } from '../domain/bridge';
import { catalog } from '../domain/catalog';
import { EMULATOR_SLOTS, type AppSettings } from '../domain/settings';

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
  const [message, setMessage] = useState('');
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
    setMessage(`Baixando ${engine.name}…`);
    const result = await bridge.installEngine(engine.id);
    setMessage(result.ok ? `${engine.name} instalado.` : result.error.message);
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
    <section className="settings" data-testid="settings" aria-label="Configurações">
      <header className="settings-header">
        <h2>Configurações</h2>
        <div className="settings-actions">
          <button type="button" onClick={onCredits}>Créditos</button>
          <button type="button" onClick={onClose} aria-label="Fechar configurações">✕ <kbd>Esc</kbd></button>
        </div>
      </header>
      <div className="settings-body">
        <fieldset>
          <legend>Tela</legend>
          <label>Modo de tela
            <select value={settings.graphics.screenMode === 'windowed' ? 'windowed' : 'fullscreen'} onChange={e => setGraphics({ ...settings.graphics, screenMode: e.target.value as AppSettings['graphics']['screenMode'] })}>
              <option value="windowed">Janela</option>
              <option value="fullscreen">Tela cheia (jogos também)</option>
            </select>
          </label>
          <label>Resolução da janela
            <select value={settings.graphics.resolution} onChange={e => setGraphics({ ...settings.graphics, resolution: e.target.value })}>
              <option value="1280x720">1280x720</option>
              <option value="1600x900">1600x900</option>
              <option value="1920x1080">1920x1080</option>
              <option value="2560x1440">2560x1440</option>
            </select>
          </label>
        </fieldset>
        <fieldset disabled>
          <legend>Em breve</legend>
          <label>Idioma<select value="pt-BR" onChange={() => {}}><option value="pt-BR">Português (BR)</option></select></label>
          <label>Box art<select value="american" onChange={() => {}}><option value="american">Americana / Japonesa</option></select></label>
          <p className="settings-note">Proporção, CRT, filtro bilinear e letterbox: por enquanto, ajuste no menu do próprio jogo ou emulador.</p>
        </fieldset>
        <fieldset>
          <legend>Motores de jogo</legend>
          {!bridge && <p className="settings-note">Disponível no aplicativo de desktop.</p>}
          {engines.map(engine => (
            <div key={engine.id} className="engine-row">
              <span>{engine.name} <small>{engine.version} · {engine.license}</small></span>
              {engine.installed
                ? <span className="engine-ok">Instalado</span>
                : <button type="button" disabled={installing !== ''} onClick={() => void install(engine)}>Instalar ({engine.sizeMb} MB)</button>}
            </div>
          ))}
          <p className="settings-note" role="status">{message || 'Baixados do projeto oficial de cada um, só quando você pede.'}</p>
        </fieldset>
        <fieldset>
          <legend>Pastas</legend>
          <label>Pasta extra de ROMs
            <input type="text" spellCheck={false} value={settings.paths.romsDir} onChange={e => setPaths({ ...settings.paths, romsDir: e.target.value })} placeholder="C:\ROMs\Pokemon" />
          </label>
          <label>Pasta de saves
            <input type="text" spellCheck={false} value={settings.paths.savesDir} onChange={e => setPaths({ ...settings.paths, savesDir: e.target.value })} placeholder="saves (na pasta do launcher)" />
          </label>
          <p className="settings-note">ROMs na pasta Roms do launcher são reconhecidas sozinhas. Use apenas dumps dos seus jogos.</p>
        </fieldset>
        <fieldset>
          <legend>Usar outro emulador (opcional)</legend>
          {EMULATOR_SLOTS.filter(slot => slot.platform !== 'switch').map(slot => (
            <label key={slot.platform}>{slot.label}
              <input type="text" spellCheck={false} value={settings.paths.emulators[slot.platform] ?? ''} onChange={e => setPaths({ ...settings.paths, emulators: { ...settings.paths.emulators, [slot.platform]: e.target.value } })} placeholder="Vazio = usar o do launcher" />
            </label>
          ))}
        </fieldset>
        <fieldset className="settings-wide">
          <legend>ROMs dos jogos</legend>
          <div className="rom-associations">
            {games.map(g => (
              <div key={g.id} className="rom-row">
                <span className="rom-game">{g.title} <small>({g.platform})</small></span>
                <span className="rom-path" title={roms[g.id]}>{roms[g.id] ?? '— sem ROM —'}</span>
                <button type="button" disabled={!bridge} onClick={() => void pickRom(g.id)}>Procurar…</button>
                {settings.paths.roms[g.id] && <button type="button" aria-label={`Remover ROM de ${g.title}`} onClick={() => removeRom(g.id)}>✕</button>}
              </div>
            ))}
          </div>
        </fieldset>
      </div>
    </section>
  );
}
