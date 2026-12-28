// Jogos de GB, GBC e GBA rodam numa janela do próprio launcher (núcleo mGBA em WebAssembly).
// A página usa um protocolo próprio porque o núcleo exige isolamento de origem (COOP/COEP).
const { BrowserWindow, ipcMain, net, protocol } = require('electron');
const path = require('node:path');
const { programFolder } = require('./folders.cjs');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const os = require('node:os');
const { giveItems, readCompanion, readGuide, wantedItems } = require('./trainers.cjs');
const { backupSave, readSave, writeSave } = require('./saves.cjs');

const SCHEME = 'player';
const statePath = plan => plan.save.replace(/\.sav$/, '.state');
const resumePath = plan => plan.save.replace(/\.sav$/, '.resume');
const FLUSH_TIMEOUT_MS = 3000;
let session = null;

// Precisa ser chamado antes de app.whenReady().
function registerPlayerScheme() {
  protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
}

function inside(directory, relative) {
  const file = path.resolve(directory, relative);
  return file.startsWith(directory + path.sep) ? file : null;
}

function servePlayer() {
  const dist = path.join(programFolder, 'dist');
  const core = path.join(programFolder, 'node_modules', '@thenick775', 'mgba-wasm', 'dist');
  protocol.handle(SCHEME, async request => {
    const pathname = decodeURIComponent(new URL(request.url).pathname).slice(1);
    const file = pathname.startsWith('mgba/') ? inside(core, pathname.slice(5)) : inside(dist, pathname);
    if (!file || !fs.existsSync(file)) return new Response('', { status: 404 });
    const response = await net.fetch(pathToFileURL(file).toString());
    const headers = new Headers(response.headers);
    headers.set('Cross-Origin-Opener-Policy', 'same-origin');
    headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
    return new Response(response.body, { status: response.status, headers });
  });
}

/** Abre o jogo e resolve quando a janela aparece. onClosed recebe o código de saída. */
async function openPlayer(plan, { gameId, title, language, padLayout, uiSize, look, tone, fullscreen, keep, resume, cheats, onFullscreen }, onClosed) {
  backupSave(plan.save);
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 480,
    minHeight: 432,
    show: false,
    fullscreen: Boolean(fullscreen),
    backgroundColor: '#000000',
    title,
    icon: path.join(__dirname, 'icon.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'player-preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  // Sem menu: Alt e os atalhos do Electron não atrapalham o jogo.
  window.removeMenu();
  const current = { window, plan, gameId, language, padLayout, uiSize, look, tone, keep, resume, cheats: cheats === true, code: 0, stateKept: false };
  session = current;
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  window.webContents.on('render-process-gone', () => { current.code = 1; window.destroy(); });

  for (const [name, value] of [['enter-full-screen', true], ['leave-full-screen', false]]) window.on(name, () => { onFullscreen(value); window.webContents.send('player:fullscreen', value); });

  // Fechar pela janela (X, Alt+F4) também grava o save antes.
  let closing = false;
  window.on('close', event => {
    event.preventDefault();
    if (closing) return;
    closing = true;
    window.webContents.send('player:flush');
    setTimeout(() => { if (!window.isDestroyed()) window.destroy(); }, FLUSH_TIMEOUT_MS);
  });
  window.once('closed', () => {
    if (session === current) session = null;
    onClosed(current.code, current.stateKept);
  });
  try {
    await window.loadURL(`${SCHEME}://app/player.html`);
  } catch (error) {
    if (!window.isDestroyed()) window.destroy();
    throw error;
  }
  window.show();
  window.focus();
}

/** Trechos escritos pelo leitor de saves: [área][posição][tamanho][bytes]; no Game Boy a área é uma só. */
function readPatch(file) {
  const data = fs.readFileSync(file);
  const changes = [];
  for (let at = 0; at < data.length;) {
    const size = data.readInt32LE(at + 8);
    changes.push({ offset: data.readInt32LE(at + 4), bytes: new Uint8Array(data.subarray(at + 12, at + 12 + size)) });
    at += 12 + size;
  }
  return changes;
}

/** Registra um canal que só a janela do jogo aberto pode usar. */
function handle(channel, listener) {
  ipcMain.handle(channel, (event, payload) => {
    if (!session || event.sender !== session.window.webContents || event.senderFrame !== event.sender.mainFrame) return null;
    return listener(session, payload);
  });
}

function registerPlayerChannels(root) {
  handle('player:game', ({ plan, gameId, language, padLayout, uiSize, look, tone, window, keep, resume, cheats }) => ({
    cheats,
    gameId,
    language,
    padLayout,
    uiSize,
    look, tone,
    fullscreen: window.isFullScreen(),
    extension: path.extname(plan.rom).toLowerCase(),
    rom: fs.readFileSync(plan.rom),
    save: readSave(plan.save),
    state: readSave(statePath(plan)),
    quickResume: keep,
    resume: resume ? readSave(resumePath(plan)) : null,
  }));
  handle('player:write-save', ({ plan }, data) => writeSave(plan.save, data));
  handle('player:write-state', ({ plan }, data) => writeSave(statePath(plan), data));
  handle('player:write-resume', (current, data) => (current.stateKept = writeSave(resumePath(current.plan), data)));
  handle('player:guide', ({ gameId, language }) => readGuide(root, { language, gameIds: [gameId] }));
  // A memória (WRAM) vem da janela do jogo; sem ela, vale o último save.
  handle('player:companion', async ({ gameId, language, plan, cheats }, wram) => {
    const memory = wram instanceof Uint8Array ? path.join(os.tmpdir(), `launcher-ram-${process.pid}.bin`) : null;
    if (memory) fs.writeFileSync(memory, wram);
    try { return await readCompanion(root, { gameId, language, file: plan.save, rom: plan.rom, memory, all: cheats }); }
    finally { if (memory) fs.rmSync(memory, { force: true }); }
  });
  // Cheat: muda quantidades da mochila. Devolve o que a janela do jogo deve gravar na memória dele.
  handle('player:give', async ({ gameId, plan, cheats }, { wram, items } = {}) => {
    const wanted = wantedItems(items);
    if (!cheats || !wanted || !(wram instanceof Uint8Array)) return { ok: false, error: 'BAD_REQUEST' };
    const memory = path.join(os.tmpdir(), `launcher-ram-${process.pid}.bin`);
    const patch = `${memory}.patch`;
    fs.writeFileSync(memory, wram);
    try {
      const result = await giveItems({ gameId, file: plan.save, rom: plan.rom, memory, patch, items: wanted });
      return result.ok ? { ...result, changes: readPatch(patch) } : result;
    } finally { for (const file of [memory, patch]) fs.rmSync(file, { force: true }); }
  });
  handle('player:fullscreen', ({ window }, value) => { window.setFullScreen(Boolean(value)); });
  handle('player:close', ({ window }) => { window.destroy(); });
}

module.exports = { registerPlayerScheme, servePlayer, registerPlayerChannels, openPlayer };
