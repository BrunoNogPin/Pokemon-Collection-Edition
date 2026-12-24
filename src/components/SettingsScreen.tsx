import { EMULATOR_SLOTS, NATIVE_PORT_SLOTS, type AppSettings } from '../domain/settings';
import { catalog } from '../domain/catalog';

interface SettingsProps {
  settings: AppSettings;
  onChange: (settings: AppSettings) => void;
  onClose: () => void;
}

export function SettingsScreen({ settings, onChange, onClose }: SettingsProps) {
  const set = (patch: Partial<AppSettings>) => onChange({ ...settings, ...patch });
  const setGraphics = (graphics: AppSettings['graphics']) => set({ graphics });
  const setLetterbox = (letterbox: AppSettings['letterbox']) => set({ letterbox });
  const setPaths = (paths: AppSettings['paths']) => set({ paths });

  const games = catalog.flatMap(g => g.games.map(game => ({ id: game.id, title: game.title, platform: g.platform })));

  const pickRom = async (gameId: string) => {
    const paths = await window.launcher?.showOpenDialog?.({ filters: [{ name: 'ROMs', extensions: ['nds', 'gba', 'gbc', 'gb', '3ds', 'nsp', 'xci'] }] });
    if (Array.isArray(paths) && paths.length > 0) {
      setPaths({ ...settings.paths, roms: { ...settings.paths.roms, [gameId]: paths[0] } });
    }
  };

  const removeRom = (gameId: string) => {
    const roms = { ...settings.paths.roms };
    delete roms[gameId];
    setPaths({ ...settings.paths, roms });
  };
  return (
    <section className="settings" data-testid="settings" aria-label="Configurações">
      <header className="settings-header">
        <h2>Configurações</h2>
        <button type="button" onClick={onClose} aria-label="Fechar configurações">✕ <kbd>Esc</kbd></button>
      </header>
      <div className="settings-body">
        <fieldset>
          <legend>Idioma</legend>
          <label><input type="radio" name="lang" checked={settings.language === 'pt-BR'} onChange={() => set({ language: 'pt-BR' })} /> Português (BR)</label>
          <label><input type="radio" name="lang" checked={settings.language === 'en'} onChange={() => set({ language: 'en' })} /> English</label>
        </fieldset>
        <fieldset>
          <legend>Gráficos</legend>
          <label>Resolução
            <select value={settings.graphics.resolution} onChange={e => setGraphics({ ...settings.graphics, resolution: e.target.value })}>
              <option value="1280x720">1280x720</option>
              <option value="1600x900">1600x900</option>
              <option value="1920x1080">1920x1080</option>
              <option value="2560x1440">2560x1440</option>
            </select>
          </label>
          <label>Modo de tela
            <select value={settings.graphics.screenMode} onChange={e => setGraphics({ ...settings.graphics, screenMode: e.target.value as AppSettings['graphics']['screenMode'] })}>
              <option value="windowed">Janela</option>
              <option value="fullscreen">Tela cheia</option>
              <option value="borderless">Sem bordas</option>
            </select>
          </label>
          <label>Box art
            <select value={settings.graphics.boxArt} onChange={e => setGraphics({ ...settings.graphics, boxArt: e.target.value as AppSettings['graphics']['boxArt'] })}>
              <option value="american">Americana</option>
              <option value="japanese">Japonesa</option>
            </select>
          </label>
          <label>Proporção
            <select value={settings.graphics.aspectRatio} onChange={e => setGraphics({ ...settings.graphics, aspectRatio: e.target.value })}>
              <option value="16:9">16:9</option>
              <option value="4:3">4:3</option>
              <option value="original">Original</option>
            </select>
          </label>
          <label className="check"><input type="checkbox" checked={settings.graphics.crtFilter} onChange={e => setGraphics({ ...settings.graphics, crtFilter: e.target.checked })} /> Filtro CRT</label>
          <label className="check"><input type="checkbox" checked={settings.graphics.bilinearFiltering} onChange={e => setGraphics({ ...settings.graphics, bilinearFiltering: e.target.checked })} /> Filtragem bilinear</label>
        </fieldset>
        <fieldset>
          <legend>Letterbox (barras laterais no 4:3)</legend>
          <label className="check"><input type="checkbox" checked={settings.letterbox.enabled} onChange={e => setLetterbox({ ...settings.letterbox, enabled: e.target.checked })} /> Preencher barras laterais</label>
          <label>Cor do preenchimento
            <input type="color" value={settings.letterbox.fill.length === 7 ? settings.letterbox.fill : '#0b1b1a'} onChange={e => setLetterbox({ ...settings.letterbox, fill: e.target.value })} />
          </label>
        </fieldset>
        <fieldset>
          <legend>Pastas e arquivos</legend>
          <label>Pasta das ROMs
            <input type="text" spellCheck={false} value={settings.paths.romsDir} onChange={e => setPaths({ ...settings.paths, romsDir: e.target.value })} placeholder="C:\ROMs\Pokemon" />
          </label>
          <label>Pasta de saves
            <input type="text" spellCheck={false} value={settings.paths.savesDir} onChange={e => setPaths({ ...settings.paths, savesDir: e.target.value })} placeholder="<raiz-do-app>/saves" />
          </label>
          <label>Pasta de BIOS/keys
            <input type="text" spellCheck={false} value={settings.paths.biosDir} onChange={e => setPaths({ ...settings.paths, biosDir: e.target.value })} placeholder="C:\BIOS" />
          </label>
          <p className="settings-note">Use apenas dumps próprios dos seus jogos e consoles. Nenhum arquivo é enviado ou redistribuído.</p>
        </fieldset>
        <fieldset>
          <legend>Emuladores externos</legend>
          {EMULATOR_SLOTS.map(slot => (
            <label key={slot.platform}>{slot.label} <span className="suggestion">({slot.suggestion})</span>
              <input type="text" spellCheck={false} value={settings.paths.emulators[slot.platform] ?? ''} onChange={e => setPaths({ ...settings.paths, emulators: { ...settings.paths.emulators, [slot.platform]: e.target.value } })} placeholder="Caminho do executável" />
            </label>
          ))}
          <p className="settings-note">O launcher não emula: ele abre o emulador que você já tem instalado.</p>
        </fieldset>
        <fieldset>
          <legend>Ports nativos (recomps)</legend>
          {NATIVE_PORT_SLOTS.map(slot => (
            <label key={slot.portId}>{slot.label} <span className="suggestion">({slot.suggestion})</span>
              <input type="text" spellCheck={false} value={settings.paths.nativePorts[slot.portId] ?? ''} onChange={e => setPaths({ ...settings.paths, nativePorts: { ...settings.paths.nativePorts, [slot.portId]: e.target.value } })} placeholder="Caminho do executável" />
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>ROMs dos jogos</legend>
          <p className="settings-note">Associe cada jogo à sua ROM dumpada. Sem associação, o botão "Jogar" não terá o que executar.</p>
          <div className="rom-associations">
            {games.map(g => (
              <div key={g.id} className="rom-row">
                <span className="rom-game">{g.title} <small>({g.platform})</small></span>
                <span className="rom-path">{settings.paths.roms[g.id] ?? '— sem ROM —'}</span>
                <button type="button" onClick={() => pickRom(g.id)}>Procurar…</button>
                {settings.paths.roms[g.id] && <button type="button" onClick={() => removeRom(g.id)}>✕</button>}
              </div>
            ))}
          </div>
        </fieldset>
      </div>
    </section>
  );
}
