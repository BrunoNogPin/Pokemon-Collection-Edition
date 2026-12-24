const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { ROM_EXTENSIONS } = require('./roms.cjs');
const { listEngines, installEngine } = require('./engines.cjs');
const { availableRoms, planLaunch } = require('./launch.cjs');
const { applyPlugAndPlay, applyGbaSettings, adoptGbaSave } = require('./fulldex-config.cjs');
const { musicDirectory, listMusic, readMusic } = require('./music.cjs');

const root = path.join(__dirname, '..');
const isSmoke = process.env.ELECTRON_SMOKE === '1';
let smokeFinished = false;
let running = null;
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
        const ready = await window.webContents.executeJavaScript(
          'document.querySelector(".app") !== null && typeof window.launcher?.launchGame === "function"',
        );
        smokeFinished = true;
        console.log(ready ? '[smoke] Renderer e ponte carregados.' : '[smoke] App ou ponte (preload) não carregou.');
        app.exit(ready ? 0 : 1);
      } catch (error) {
        smokeFinished = true;
        console.error('[smoke] Renderer carregou mas não responde:', error);
        app.exit(1);
      }
    });
  }
  window.loadFile(path.join(root, 'dist', 'index.html'));
}

/** Registra um canal IPC aceitando apenas o quadro principal da janela. */
function handle(channel, listener) {
  ipcMain.handle(channel, (event, payload) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window || event.senderFrame !== event.sender.mainFrame) return null;
    return listener(window, payload);
  });
}

handle('window:toggle-fullscreen', window => {
  window.setFullScreen(!window.isFullScreen());
  return window.isFullScreen();
});

handle('window:apply', (window, graphics) => {
  const fullscreen = graphics?.screenMode === 'fullscreen' || graphics?.screenMode === 'borderless';
  window.setFullScreen(fullscreen);
  const size = /^(\d{3,4})x(\d{3,4})$/.exec(graphics?.resolution ?? '');
  if (!fullscreen && size) window.setContentSize(Number(size[1]), Number(size[2]));
  return true;
});

handle('dialog:choose-rom', async window => {
  const result = await dialog.showOpenDialog(window, {
    properties: ['openFile'],
    filters: [{ name: 'ROMs', extensions: ROM_EXTENSIONS.map(extension => extension.slice(1)) }],
  });
  return result.filePaths[0] ?? null;
});

handle('launcher:library', (_window, paths) => ({ engines: listEngines(root), roms: availableRoms(root, paths) }));

handle('launcher:list-music', () => listMusic(root));
handle('launcher:read-music', (_window, name) => readMusic(root, name));
handle('launcher:open-music-folder', async () => {
  fs.mkdirSync(musicDirectory(root), { recursive: true });
  return (await shell.openPath(musicDirectory(root))) === '';
});

handle('launcher:install-engine', async (_window, engineId) => {
  if (isSmoke) return { ok: false, error: { message: 'Indisponível no modo de teste.' } };
  try {
    await installEngine(root, engineId);
    return { ok: true };
  } catch (error) {
    console.error('[engines]', error);
    return { ok: false, error: { message: error instanceof Error ? error.message : 'Falha na instalação.' } };
  }
});

handle('launcher:launch-game', async (window, request) => {
  if (running) return { ok: false, error: { code: 'ALREADY_RUNNING', message: 'Já existe um jogo aberto.' } };
  const plan = planLaunch(root, request);
  if (!plan.ok) return plan;
  const failed = { ok: false, error: { code: 'LAUNCH_FAILED', message: `Não foi possível abrir o ${plan.engine}.` } };
  try {
    fs.mkdirSync(plan.saves, { recursive: true });
    if (plan.engineId === 'fulldex' && plan.gba) {
      adoptGbaSave(plan.saves, plan.rom, request.gameId);
      applyGbaSettings(path.dirname(plan.executable), plan.saves, request.fullscreen);
    } else if (plan.engineId === 'fulldex') {
      applyPlugAndPlay(plan.saves);
    }
    // Argumentos em array, sem shell: caminhos com espaços e acentos chegam inteiros.
    const child = spawn(plan.executable, plan.args, { cwd: path.dirname(plan.executable), stdio: 'ignore' });
    running = child;
    await new Promise((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject); });
    child.once('exit', code => {
      running = null;
      if (window.isDestroyed()) return;
      window.restore();
      window.focus();
      window.webContents.send('launcher:game-closed', { engine: plan.engine, code });
    });
    // Espera a janela do jogo surgir antes de minimizar, para a tela de carregamento aparecer.
    setTimeout(() => { if (running === child && !window.isDestroyed()) window.minimize(); }, 3000);
    return { ok: true, engine: plan.engine };
  } catch (error) {
    running = null;
    console.error('[launch]', error);
    return failed;
  }
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
