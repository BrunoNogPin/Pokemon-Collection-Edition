const { contextBridge, ipcRenderer } = require('electron');

// Ponte restrita: só estas ações ficam disponíveis para a interface.
contextBridge.exposeInMainWorld('launcher', {
  toggleFullscreen: () => ipcRenderer.invoke('window:toggle-fullscreen'),
  applyWindow: graphics => ipcRenderer.invoke('window:apply', graphics),
  chooseRom: () => ipcRenderer.invoke('dialog:choose-rom'),
  library: paths => ipcRenderer.invoke('launcher:library', paths),
  installEngine: engineId => ipcRenderer.invoke('launcher:install-engine', engineId),
  launchGame: request => ipcRenderer.invoke('launcher:launch-game', request),
  listMusic: () => ipcRenderer.invoke('launcher:list-music'),
  readMusic: name => ipcRenderer.invoke('launcher:read-music', name),
  openMusicFolder: () => ipcRenderer.invoke('launcher:open-music-folder'),
  onGameClosed: listener => {
    const wrapped = (_event, info) => listener(info);
    ipcRenderer.on('launcher:game-closed', wrapped);
    return () => ipcRenderer.removeListener('launcher:game-closed', wrapped);
  },
});
