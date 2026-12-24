const { contextBridge, ipcRenderer, webFrame } = require('electron');

// Ponte restrita: só estas ações ficam disponíveis para a interface.
contextBridge.exposeInMainWorld('launcher', {
  setScale: percent => { if (Number.isFinite(percent)) webFrame.setZoomFactor(Math.min(2, Math.max(0.5, percent / 100))); },
  toggleFullscreen: () => ipcRenderer.invoke('window:toggle-fullscreen'),
  applyWindow: graphics => ipcRenderer.invoke('window:apply', graphics),
  chooseRom: () => ipcRenderer.invoke('dialog:choose-rom'),
  chooseFolder: () => ipcRenderer.invoke('dialog:choose-folder'),
  chooseProgram: () => ipcRenderer.invoke('dialog:choose-program'),
  openRomsFolder: () => ipcRenderer.invoke('launcher:open-roms-folder'),
  trainers: request => ipcRenderer.invoke('launcher:trainers', request),
  boxes: request => ipcRenderer.invoke('launcher:boxes', request),
  movePokemon: request => ipcRenderer.invoke('launcher:move-pokemon', request),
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
  onGameClosed: listener => {
    const wrapped = (_event, info) => listener(info);
    ipcRenderer.on('launcher:game-closed', wrapped);
    return () => ipcRenderer.removeListener('launcher:game-closed', wrapped);
  },
});
