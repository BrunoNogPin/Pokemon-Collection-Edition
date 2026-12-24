const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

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
    title: 'Pokémon Collection Launcher',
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
        console.error('[smoke] Renderer carregou mas a raiz do aplicativo não responde:', error);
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

// Valida caminhos absolutos e existência.
function resolveOrNull(raw, label, maxLen = 1024) {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > maxLen) return null;
  const resolved = path.resolve(raw);
  if (!fs.existsSync(resolved)) return null;
  return resolved;
}

function resolveOrCreateDir(raw) {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 1024) return null;
  const resolved = path.resolve(raw);
  try { fs.mkdirSync(resolved, { recursive: true }); return resolved; } catch { return null; }
}

ipcMain.handle('launcher:launch-game', async (event, params) => {
  if (!params || typeof params !== 'object') {
    return { ok: false, error: { code: 'ROM_MISSING', message: 'ROM não encontrada. Verifique o caminho no Configurações.' } };
  }
  const { gameId, platform, emulatorName, executable, romPath, args = [], savesDir } = params;

  if (!gameId || typeof gameId !== 'string' || gameId.length > 64) {
    return { ok: false, error: { code: 'ROM_MISSING', message: 'ROM não encontrada. Verifique o caminho no Configurações.' } };
  }
  const resolvedRom = resolveOrNull(romPath, 'ROM');
  if (!resolvedRom) {
    return { ok: false, error: { code: 'ROM_MISSING', message: 'ROM não encontrada. Verifique o caminho no Configurações.' } };
  }

  if (!executable || typeof executable !== 'string' || executable.length > 1024) {
    return { ok: false, error: { code: 'EMULATOR_MISSING', message: 'Emulador não configurado para esta plataforma.' } };
  }
  const resolvedEmulator = resolveOrNull(executable, 'Emulador');
  if (!resolvedEmulator) {
    return { ok: false, error: { code: 'EMULATOR_PATH_INVALID', message: 'O executável do emulador não foi encontrado. Verifique o caminho.' } };
  }

  const safeArgs = Array.isArray(args)
    ? args.filter(a => typeof a === 'string' && a.length <= 512).slice(0, 32)
    : [];
  if (safeArgs.length !== args.length) {
    return { ok: false, error: { code: 'INVALID_ARGS', message: 'Argumentos inválidos no campo de emulador.' } };
  }

  // Substitui placeholder {ROM} ou anexa o caminho da ROM ao final dos argumentos.
  const launchArgs = safeArgs.map(a => (a === '{ROM}' ? resolvedRom : a));
  if (!launchArgs.includes(resolvedRom) && !safeArgs.some(a => a.includes('{ROM}'))) {
    launchArgs.push(resolvedRom);
  }

  const resolvedSaves = resolveOrCreateDir(savesDir) ?? path.join(process.cwd(), 'saves');

  const child = spawn(resolvedEmulator, launchArgs, {
    cwd: path.dirname(resolvedRom),
    windowsVerbatimArguments: true,
  });

  child.stdin?.close();

  child.on('error', (err) => {
    console.error('[launch] Erro no emulador:', err.message);
  });

  child.on('close', (code) => {
    console.log(`[launch] Emulador finalizado com código ${code ?? 'signal'}`);
  });

  return {
    ok: true,
    gameId,
    platform,
    emulator: emulatorName ?? executable,
    romPath: resolvedRom,
    savesDir: resolvedSaves,
    pid: child.pid,
  };
// Handler do diálogo de arquivo aberto (somente para seleção de caminhos).
ipcMain.handle('dialog:show-open', async (event, options) => {
  const window = BrowserWindow.fromWebContents(event.sender);
  const result = await window?.showOpenDialog({ properties: ['openFile'], ...options });
  return result?.filePaths ?? [];
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
});
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
