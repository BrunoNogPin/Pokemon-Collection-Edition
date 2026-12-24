const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('launcher', {
  toggleFullscreen: () => ipcRenderer.invoke('window:toggle-fullscreen'),

  launchGame: (params) => ipcRenderer.invoke('launcher:launch-game', params),

  // Acesso à diálogo de arquivo do Electron (Security: pré-carregado, nodeIntegration off).
  showOpenDialog: (options) => ipcRenderer.invoke('dialog:show-open', options),
});

contextBridge.exposeInMainWorld('electron', {
  showOpenDialog: (options) => ipcRenderer.invoke('dialog:show-open', options),
});
});