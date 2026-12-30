const { contextBridge, ipcRenderer } = require('electron');

// Ponte restrita: só estas ações ficam disponíveis para a interface.
contextBridge.exposeInMainWorld('launcher', {
  toggleFullscreen: () => ipcRenderer.invoke('window:toggle-fullscreen'),
  applyWindow: graphics => ipcRenderer.invoke('window:apply', graphics),
  presence: activity => ipcRenderer.invoke('launcher:presence', activity),
  quit: () => ipcRenderer.invoke('window:quit'),
  onFullscreen: listener => {
    const wrapped = (_event, value) => listener(value);
    ipcRenderer.on('window:fullscreen', wrapped);
    return () => ipcRenderer.removeListener('window:fullscreen', wrapped);
  },
  chooseRom: request => ipcRenderer.invoke('dialog:choose-rom', request),
  chooseFolder: () => ipcRenderer.invoke('dialog:choose-folder'),
  chooseProgram: () => ipcRenderer.invoke('dialog:choose-program'),
  openRomsFolder: () => ipcRenderer.invoke('launcher:open-roms-folder'),
  openSavesFolder: paths => ipcRenderer.invoke('launcher:open-saves-folder', paths),
  trainers: request => ipcRenderer.invoke('launcher:trainers', request),
  boxes: request => ipcRenderer.invoke('launcher:boxes', request),
  movePokemon: request => ipcRenderer.invoke('launcher:move-pokemon', request),
  editPokemon: request => ipcRenderer.invoke('launcher:edit-pokemon', request),
  pokemonChoices: request => ipcRenderer.invoke('launcher:pokemon-choices', request),
  editBoxes: request => ipcRenderer.invoke('launcher:edit-boxes', request),
  keepPokemon: request => ipcRenderer.invoke('launcher:keep-pokemon', request),
  trade: request => ipcRenderer.invoke('launcher:trade', request),
  onTrade: listener => {
    const channels = { view: 'launcher:trade-view', boxes: 'launcher:trade-boxes', notice: 'launcher:trade-notice' };
    const wrapped = Object.entries(channels).map(([kind, channel]) => [channel, (_event, value) => listener({ kind, value })]);
    for (const [channel, run] of wrapped) ipcRenderer.on(channel, run);
    return () => { for (const [channel, run] of wrapped) ipcRenderer.removeListener(channel, run); };
  },
  dex: request => ipcRenderer.invoke('launcher:dex', request),
  guide: request => ipcRenderer.invoke('launcher:guide', request),
  importSave: request => ipcRenderer.invoke('launcher:import-save', request),
  library: paths => ipcRenderer.invoke('launcher:library', paths),
  installEngine: engineId => ipcRenderer.invoke('launcher:install-engine', engineId),
  launchGame: request => ipcRenderer.invoke('launcher:launch-game', request),
  resumable: paths => ipcRenderer.invoke('launcher:resumable', paths),
  listMusic: () => ipcRenderer.invoke('launcher:list-music'),
  readMusic: name => ipcRenderer.invoke('launcher:read-music', name),
  openMusicFolder: () => ipcRenderer.invoke('launcher:open-music-folder'),
  prepareGame: request => ipcRenderer.invoke('launcher:prepare-game', request),
  onPrepareProgress: listener => {
    const wrapped = (_event, info) => listener(info);
    ipcRenderer.on('launcher:prepare-progress', wrapped);
    return () => ipcRenderer.removeListener('launcher:prepare-progress', wrapped);
  },
  onAskLeave: listener => {
    const wrapped = () => listener();
    ipcRenderer.on('launcher:ask-leave', wrapped);
    return () => ipcRenderer.removeListener('launcher:ask-leave', wrapped);
  },
  onGameClosed: listener => {
    const wrapped = (_event, info) => listener(info);
    ipcRenderer.on('launcher:game-closed', wrapped);
    return () => ipcRenderer.removeListener('launcher:game-closed', wrapped);
  },
});
