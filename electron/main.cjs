const { app, BrowserWindow, dialog, ipcMain, Notification, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { ROM_EXTENSIONS, SWITCH_EXTENSIONS, NUP_EXTENSION } = require('./roms.cjs');
const { engineExecutable, listEngines, installEngine } = require('./engines.cjs');
const { availableRoms, fileProblem, planLaunch, savesDirectory, unprepared, gameIds } = require('./launch.cjs');
const { applyPlugAndPlay, applyGbaSettings, adoptGbaSave, adoptDsSave, lendFollowers } = require('./fulldex-config.cjs');
const { registerPlayerScheme, servePlayer, registerPlayerChannels, openPlayer } = require('./player.cjs');
const { readCards, readBoxes, warmBoxes, readDex, readGuide, keepGuideIn, warmGuide, movePokemon, editPokemon, pokemonChoices, keepPokemon, editBoxes, importSave, tradeVault } = require('./trainers.cjs');
const n3ds = require('./n3ds.cjs');
const { improveLater, stopImproving } = require('./sharp-textures.cjs');
const { isPreparing } = require('./prepare.cjs');
const recomp = require('./recomp.cjs');
const { installShim } = require('./shim.cjs');
const { programFolder, collectionFolder } = require('./folders.cjs');
const { APP_ID, ICON, openOverlay, registerOverlayChannels } = require('./overlay.cjs');
const { groups: catalog } = require('../src/data/catalog.json');
const { leftState, recordOpen, recordClose, canResume, listResumable } = require('./resume.cjs');
const { backupSave, syncSave } = require('./saves.cjs');
const { WIDE_GAMES, isGameBoySave, wideProgram } = require('./forks.cjs');
const { sharePoints } = require('./gb-points.cjs');
const { createService } = require('./trade/service.cjs');
const { createPresence, isId } = require('./discord.cjs');
const { musicDirectory, listMusic, readMusic } = require('./music.cjs');

const root = app.isPackaged ? collectionFolder(path.dirname(process.execPath)) : programFolder;
const isSmoke = process.env.ELECTRON_SMOKE === '1';
let smokeFinished = false;
let running = null;
let leaving = false; // fecharam o launcher com um jogo aberto: ele sai quando o jogo terminar
let quitting = false;
let launcherWindow = null;
/** Tela cheia é uma só: a do launcher e a dos jogos. Quem muda uma muda a outra, e a escolha fica nas configurações. */
let fullscreen = false;
function setFullscreen(value) {
  if (fullscreen === value) return;
  fullscreen = value;
  if (launcherWindow && !launcherWindow.isDestroyed()) launcherWindow.webContents.send('window:fullscreen', value);
}
if (isSmoke) {
  // Modo smoke: encerra sozinho para validar que o renderer carrega (usado por npm run test:desktop).
  setTimeout(() => { if (!smokeFinished) app.exit(1); }, 20_000);
}

registerPlayerScheme();

app.setAppUserModelId(APP_ID);

// Um launcher por vez: abrir de novo mostra o que ficou esperando o jogo, em vez de criar outro que não sabe dele.
if (!isSmoke && !app.requestSingleInstanceLock()) app.exit(0);
app.on('second-instance', () => {
  leaving = false;
  const window = launcherWindow;
  if (!window || window.isDestroyed()) return;
  window.show();
  if (window.isMinimized()) window.restore();
  window.focus();
});
app.on('before-quit', () => { quitting = true; });
app.on('will-quit', () => stopImproving());

function createWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    backgroundColor: '#172928',
    title: 'Pokémon Collection Launcher',
    icon: ICON,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      autoplayPolicy: 'no-user-gesture-required', // a música da abertura toca antes do primeiro botão
    },
  });
  launcherWindow = window;
  for (const [name, value] of [['enter-full-screen', true], ['leave-full-screen', false]]) window.on(name, () => { if (!running) setFullscreen(value); });
  // Com um jogo aberto, o launcher só se esconde: ele ainda precisa sincronizar o save e anotar o Quick Resume.
  window.on('close', event => {
    if (quitting) return;
    if (!running) {
      // Fechar no meio do preparo o interrompe: a tela pergunta antes.
      if (isPreparing()) { event.preventDefault(); window.webContents.send('launcher:ask-leave'); }
      return;
    }
    event.preventDefault();
    leaving = true;
    window.hide();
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
  window.loadFile(path.join(programFolder, 'dist', 'index.html'));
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

// O que aparece no Discord. A tela manda o texto; aqui só se confere e se fala com o programa.
const presence = createPresence();
handle('launcher:presence', (_window, next) => {
  if (isSmoke) return;
  presence.set(isId(next?.id) ? { id: next.id, details: next.details, state: next.state, since: Number.isFinite(next.since) ? next.since : null } : null);
});

handle('window:quit', () => { app.quit(); });

handle('window:apply', (window, graphics) => {
  fullscreen = graphics?.screenMode === 'fullscreen' || graphics?.screenMode === 'borderless';
  const wasFull = window.isFullScreen(); // ao sair da tela cheia, a janela volta ao tamanho que tinha
  window.setFullScreen(fullscreen);
  const size = /^(\d{3,4})x(\d{3,4})$/.exec(graphics?.resolution ?? '');
  if (!fullscreen && !wasFull && size) window.setContentSize(Number(size[1]), Number(size[2]));
  return true;
});

// Um arquivo que não serve é recusado já na escolha, com o motivo.
handle('dialog:choose-rom', async (window, request) => {
  if (!gameIds.includes(request?.gameId)) return null;
  const result = await dialog.showOpenDialog(window, {
    properties: ['openFile'],
    filters: [{ name: 'ROMs', extensions: [...ROM_EXTENSIONS, ...SWITCH_EXTENSIONS, NUP_EXTENSION].map(extension => extension.slice(1)) }],
  });
  const file = result.filePaths[0];
  if (!file) return null;
  const error = fileProblem(request.gameId, file, request.paths);
  return error ? { error, version: recomp.GAMES[request.gameId]?.version } : { file };
});

handle('launcher:library', (_window, paths) => {
  const roms = availableRoms(root, paths);
  return { engines: listEngines(root), roms, wideGameBoy: Object.keys(roms).some(id => wideProgram(root, id, roms[id]) !== null), unprepared: unprepared(root, roms, paths), folders: { roms: path.join(root, 'Roms'), saves: savesDirectory(root, paths) } };
});

handle('dialog:choose-folder', async window => {
  const result = await dialog.showOpenDialog(window, { properties: ['openDirectory'] });
  return result.filePaths[0] ?? null;
});
handle('dialog:choose-program', async window => {
  const result = await dialog.showOpenDialog(window, { properties: ['openFile'], filters: [{ name: 'Emulador', extensions: ['exe'] }] });
  return result.filePaths[0] ?? null;
});
const openFolder = async directory => {
  fs.mkdirSync(directory, { recursive: true });
  return (await shell.openPath(directory)) === '';
};
handle('launcher:open-roms-folder', () => openFolder(path.join(root, 'Roms')));
handle('launcher:open-saves-folder', (_window, paths) => openFolder(savesDirectory(root, paths)));

// Card do treinador e Bank. Com um jogo aberto os saves não são alterados: o jogo gravaria por cima.
keepGuideIn(path.join(app.getPath('userData'), 'pokedex'));
handle('launcher:trainers', async (_window, request) => {
  const cards = await readCards(root, request);
  void warmGuide(request?.language, Object.keys(cards));
  if (!running) void warmBoxes(root, request, Object.keys(cards));
  return cards;
});
handle('launcher:boxes', (_window, request) => readBoxes(root, request));
handle('launcher:edit-pokemon', (_window, request) => editPokemon(root, request));
handle('launcher:pokemon-choices', (_window, request) => pokemonChoices(root, request));
handle('launcher:keep-pokemon', (_window, request) => (running ? { ok: false, error: 'GAME_RUNNING' } : keepPokemon(root, request)));
handle('launcher:edit-boxes', (_window, request) => (running ? { ok: false, error: 'GAME_RUNNING' } : editBoxes(root, request)));
handle('launcher:move-pokemon', (_window, request) => (running ? { ok: false, error: 'GAME_RUNNING' } : movePokemon(root, request)));
// Trocas: uma só ligação, para a pasta de saves em uso. A tela manda as pastas e o idioma no primeiro pedido.
let trading = null;
function openTrades(window, { paths, language }) {
  const vault = tradeVault(root, { paths, language });
  if (trading?.file === vault.file && trading.language === language) return trading.service;
  trading?.service.stop();
  const send = (channel, value) => { if (!window.isDestroyed()) window.webContents.send(channel, value); };
  const service = createService({
    file: vault.file, vault, onChange: view => send('launcher:trade-view', view), onBoxes: () => send('launcher:trade-boxes', undefined),
    onNotice: notice => send('launcher:trade-notice', notice),
  });
  trading = { file: vault.file, language, service };
  return service;
}
handle('launcher:trade', async (window, request) => {
  try { return await openTrades(window, request ?? {}).ask(String(request?.action), request?.options ?? {}); }
  catch (error) { console.error('[trocas]', error); return { ok: false, error: 'UNEXPECTED', view: null }; }
});
handle('launcher:dex', (_window, request) => readDex(root, request));
handle('launcher:guide', (_window, request) => readGuide(root, request));
handle('launcher:import-save', async (window, request) => {
  if (running) return { ok: false, error: 'GAME_RUNNING' };
  const result = await dialog.showOpenDialog(window, { properties: ['openFile'] });
  return result.filePaths[0] ? importSave(root, request, result.filePaths[0]) : null;
});

handle('launcher:resumable', (_window, paths) => listResumable(root, paths));
handle('launcher:list-music', () => listMusic(root));
handle('launcher:read-music', (_window, name) => readMusic(root, name));
handle('launcher:open-music-folder', () => openFolder(musicDirectory(root)));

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

// Montagem única dos jogos de 3DS e de Switch: demora minutos, então segue em segundo plano e avisa o andamento.
handle('launcher:prepare-game', async (window, request) => {
  const gameId = request?.gameId;
  const notice = kind => String(request?.notice?.[kind] ?? '').slice(0, 200);
  const report = progress => {
    if (window.isDestroyed()) return;
    window.webContents.send('launcher:prepare-progress', progress);
    window.setProgressBar(progress.done ? -1 : (progress.percent ?? 0) / 100); // no botão da barra de tarefas
    if (!progress.done || window.isFocused()) return;
    // Em outro programa ou jogando: o Windows avisa, e o pop-up espera a pessoa voltar.
    const text = notice(progress.error ? 'failed' : 'done');
    if (!text || !Notification.isSupported()) return;
    const notification = new Notification({ title: text, icon: ICON });
    notification.on('click', () => { if (!running && !window.isDestroyed()) { window.show(); if (window.isMinimized()) window.restore(); window.focus(); } });
    notification.show();
  };
  const isSwitch = Object.hasOwn(recomp.GAMES, gameId);
  if (!isSwitch && !Object.hasOwn(n3ds.TITLES, gameId)) return false;
  const rom = availableRoms(root, request.paths)[gameId];
  const executable = engineExecutable(root, isSwitch ? recomp.GAMES[gameId].engine : 'fulldex');
  if (!rom || !executable) return false;
  if (isSwitch && !recomp.GAMES[gameId].converted && !isPreparing()) await recomp.startFast(root, gameId, switchCache());
  return isSwitch ? recomp.prepare(root, executable, gameId, rom, request.padLayout, report) : n3ds.prepare(executable, gameId, rom, report);
});

/** O cache dos jogos de Switch, quando o launcher está num HD. Fica na pasta do launcher no disco do Windows. */
const switchCache = () => path.join(app.getPath('userData'), 'cache-switch');

handle('launcher:launch-game', async (window, request) => {
  if (running) return { ok: false, error: { code: 'ALREADY_RUNNING', message: 'Já existe um jogo aberto.' } };
  const plan = planLaunch(root, request);
  if (!plan.ok) return plan;
  const failed = { ok: false, error: { code: 'LAUNCH_FAILED', message: `Não foi possível abrir o ${plan.engine}.` } };
  // Quick Resume: só nos motores que guardam um estado ao fechar (o do launcher e o FullDex).
  const keep = request.quickResume !== false && Boolean(plan.save) && (plan.n3ds || plan.builtin || plan.engineId === 'fulldex');
  const resume = keep && !request.fresh && canResume(plan.saves, request.gameId, plan.save, root);
  let overlay = null;
  const title = catalog.flatMap(group => group.games).find(game => game.id === request.gameId)?.title ?? '';
  // Só uma janela por vez: o launcher sai quando o jogo já tem imagem e volta antes de ele sumir.
  let showGame;
  const shown = new Promise(resolve => { showGame = resolve; });
  fullscreen = Boolean(request.fullscreen);
  const isFullscreen = () => fullscreen;
  const matchScreen = () => { if (window.isFullScreen() !== fullscreen) window.setFullScreen(fullscreen); };
  const leave = () => { showGame(); if (running && !window.isDestroyed()) window.hide(); };
  const comeBack = () => { if (!leaving && !window.isDestroyed() && !window.isVisible()) { window.showInactive(); matchScreen(); } };
  const finished = (code, stateKept = true) => {
    running = null;
    void overlay?.ended(code);
    overlay?.close();
    if (plan.n3ds) improveLater(n3ds.gameFolder(plan.executable, request.gameId));
    if (plan.save) recordClose(plan.saves, request.gameId, plan.save, keep && code === 0 && stateKept);
    showGame();
    if (leaving) { app.quit(); return; }
    if (window.isDestroyed()) return;
    window.show();
    if (window.isMinimized()) window.restore();
    matchScreen();
    window.focus();
    window.webContents.send('launcher:game-closed', { engine: plan.engine, code });
  };
  /**
   * Mantém a tela de carregamento até o jogo aparecer. Com a ponte, ele mesmo avisa (leave). Um programa sem ela, ou em que
   * ela não respondeu, não diz quando está pronto: o launcher se minimiza depois de um prazo.
   */
  const waitGame = async () => {
    const timer = setInterval(() => {
      if (!running || overlay?.connected()) return;
      showGame();
      if (!window.isDestroyed() && window.isVisible()) window.minimize();
    }, overlay ? 20_000 : 3000);
    await shown;
    clearInterval(timer);
  };
  /** Menu do launcher nos jogos do FullDex e de Switch. Se algo falhar, o jogo abre com o menu dele. */
  stopImproving(); // o processador é do jogo
  const openMenu = async (engine, extra) => {
    if (!plan.save) return;
    try { overlay = await openOverlay(root, { gameId: request.gameId, engine, rom: plan.rom, save: plan.live ?? plan.save, saves: plan.saves, ...extra }, { language: request.language, title, keep, cheats: request.cheats === true, padLayout: request.padLayout, uiSize: request.uiSize, look: request.look, tone: request.tone, onReady: leave, onLeaving: comeBack, isFullscreen, onFullscreen: setFullscreen }); }
    catch (error) { console.error('[menu]', error); }
  };
  try {
    fs.mkdirSync(plan.saves, { recursive: true });
    if (keep) recordOpen(plan.saves, request.gameId);
    // Game Boy: o que foi guardado na tela larga vale no modo normal, e o contrário.
    let point = null;
    const wideFolder = WIDE_GAMES.includes(request.gameId) && engineExecutable(root, 'fulldex');
    if (wideFolder) try { point = sharePoints({ gameId: request.gameId, rom: plan.rom, save: plan.save, folder: path.dirname(wideFolder), wide: Boolean(plan.live), resume }); } catch (error) { console.error('[launch]', error); }
    if (plan.builtin) {
      running = plan;
      await openPlayer(plan, { ...request, title, keep, resume, onFullscreen: setFullscreen }, finished);
      leave();
      return { ok: true, engine: plan.engine, resumed: resume };
    }
    if (plan.recomp) {
      const { converted } = recomp.GAMES[request.gameId]; // feito em Unity, com uma ponte só dele
      const options = { engine: plan.engineId, settings: recomp.settingsFile(root, request.gameId) };
      if (installShim(converted ? 'unity' : 'sdl3', path.dirname(plan.executable))) await openMenu('switch', { live: recomp.liveSave(root, request.gameId), options });
      const open = () => recomp.play(root, plan.executable, { gameId: request.gameId, save: plan.save, fullscreen, padLayout: request.padLayout, env: overlay?.env() }, child => { running = child; }, async code => {
        if (!await overlay?.ended(code)) { finished(code); if (!converted) void recomp.speedUp(root, request.gameId, switchCache()); return; }
        open().catch(error => { console.error('[launch]', error); finished(1); });
      });
      await open();
      await waitGame();
      return { ok: true, engine: plan.engine, resumed: false };
    }
    if (plan.n3ds) {
      await openMenu('3ds', { folder: n3ds.gameFolder(plan.executable, request.gameId) });
      const resumed = await n3ds.play(plan.executable, { ...request, isFullscreen, rom: plan.rom, save: plan.save, resume, env: () => overlay?.env() ?? {}, ended: async code => overlay?.ended(code) }, child => { running = child; }, finished);
      await waitGame();
      return { ok: true, engine: plan.engine, resumed };
    }
    const folder = path.dirname(plan.executable);
    const fulldex = plan.engineId === 'fulldex';
    const openedAt = Date.now();
    // back: volta ao ponto guardado. Fechar só para aplicar mudanças do menu volta de qualquer jeito.
    const configure = back => {
      const quick = { keep: keep || overlay !== null, resume: back };
      const choices = { fullscreen, padLayout: request.padLayout };
      if (plan.gba) applyGbaSettings(folder, plan.live ? path.dirname(plan.live) : plan.saves, choices, quick);
      else if (fulldex) applyPlugAndPlay(plan.saves, request.language, choices, quick);
    };
    const shareSave = () => { if (plan.live) try { syncSave(plan.save, plan.live, isGameBoySave); } catch (error) { console.error('[launch]', error); } };
    if (plan.live) { backupSave(plan.save); fs.mkdirSync(path.dirname(plan.live), { recursive: true }); shareSave(); }
    else if (plan.gba) adoptGbaSave(plan.saves, plan.rom, request.gameId);
    else if (fulldex) adoptDsSave(plan.save, plan.rom);
    if (plan.gba && !plan.live) lendFollowers(folder, availableRoms(root, request.paths));
    if (fulldex && installShim('sdl2', folder)) await openMenu(plan.gba ? 'gba' : 'ds', { folder });
    // Argumentos em array, sem shell: caminhos com espaços e acentos chegam inteiros.
    const open = async back => {
      configure(back);
      const child = spawn(plan.executable, plan.args, { cwd: folder, stdio: 'ignore', env: { ...process.env, ...overlay?.env(), ...(point ? { FULLDEX_POINT: point } : {}) } });
      point = null; // só na primeira abertura
      running = child;
      await new Promise((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject); });
      child.once('exit', async code => {
        shareSave();
        const next = await overlay?.ended(code);
        if (!next) { finished(code, !fulldex || leftState(root, request.gameId, plan.save, openedAt, resume)); return; }
        open(next === 'same').catch(error => { console.error('[launch]', error); finished(1); });
      });
    };
    await open(resume);
    await waitGame();
    return { ok: true, engine: plan.engine, resumed: resume };
  } catch (error) {
    running = null;
    overlay?.close();
    console.error('[launch]', error);
    return failed;
  }
});

app.whenReady().then(() => {
  servePlayer();
  registerPlayerChannels(root);
  registerOverlayChannels();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
