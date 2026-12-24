const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('node:path');

const isSmoke = process.env.ELECTRON_SMOKE === '1';
let smokeFinished = false;
if (isSmoke) {
  // Modo smoke: encerra sozinho para validar que o renderer carrega (usado por npm run test:desktop).
  setTimeout(() => { if (!smokeFinished) app.exit(1); }, 20_000);
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    backgroundColor: '#172928',
    title: 'PokÃ©mon Collection Launcher',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
    },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  window.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  if (isSmoke) {
    window.webContents.on('did-fail-load', (_event, errorCode, errorDescription) => {
      console.error(`[smoke] Falha ao carregar o renderer: ${errorCode} ${errorDescription}`);
      app.exit(1);
    });
    window.webContents.on('did-finish-load', async () => {
      try {
        await window.webContents.executeJavaScript('document.querySelector(".app") !== null');
        smokeFinished = true;
        console.log('[smoke] Renderer carregado com a raiz do aplicativo.');
        app.exit(0);
      } catch (error) {
        smokeFinished = true;
        console.error('[smoke] Renderer carregou mas a raiz do aplicativo nÃ£o responde:', error);
        app.exit(1);
      }
    });
  }
  window.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

ipcMain.handle('window:toggle-fullscreen', event => {
  const window = BrowserWindow.fromWebContents(event.sender);
  if (!window || event.senderFrame !== event.sender.mainFrame) return false;
  window.setFullScreen(!window.isFullScreen());
  return window.isFullScreen();
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
