const { contextBridge, ipcRenderer } = require('electron');

const listen = channel => listener => {
  const wrapped = (_event, value) => listener(value);
  ipcRenderer.on(channel, wrapped);
  return () => ipcRenderer.removeListener(channel, wrapped);
};

// Ponte do menu que aparece sobre os jogos do FullDex.
contextBridge.exposeInMainWorld('overlay', {
  info: () => ipcRenderer.invoke('overlay:info'),
  act: (name, value) => ipcRenderer.invoke('overlay:act', { name, value }),
  companion: () => ipcRenderer.invoke('overlay:companion'),
  give: items => ipcRenderer.invoke('overlay:give', items),
  guide: () => ipcRenderer.invoke('overlay:guide'),
  onOpen: listen('overlay:open'),
  onBusy: listen('overlay:busy'),
  onControls: listen('overlay:controls'),
  onFullscreen: listen('overlay:fullscreen'),
});
