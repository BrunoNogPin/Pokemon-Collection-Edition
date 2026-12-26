const { contextBridge, ipcRenderer } = require('electron');

// Ponte da janela do jogo: só o necessário para jogar, salvar e fechar.
contextBridge.exposeInMainWorld('player', {
  game: () => ipcRenderer.invoke('player:game'),
  writeSave: data => ipcRenderer.invoke('player:write-save', data),
  writeState: data => ipcRenderer.invoke('player:write-state', data),
  writeResume: data => ipcRenderer.invoke('player:write-resume', data),
  companion: wram => ipcRenderer.invoke('player:companion', wram),
  give: (wram, items) => ipcRenderer.invoke('player:give', { wram, items }),
  guide: () => ipcRenderer.invoke('player:guide'),
  setFullscreen: value => ipcRenderer.invoke('player:fullscreen', value),
  onFullscreen: listener => {
    const wrapped = (_event, value) => listener(value);
    ipcRenderer.on('player:fullscreen', wrapped);
    return () => ipcRenderer.removeListener('player:fullscreen', wrapped);
  },
  close: () => ipcRenderer.invoke('player:close'),
  onFlush: listener => {
    const wrapped = () => listener();
    ipcRenderer.on('player:flush', wrapped);
    return () => ipcRenderer.removeListener('player:flush', wrapped);
  },
});
