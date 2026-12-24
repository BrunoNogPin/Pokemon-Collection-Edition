// O menu de pausa do launcher por cima dos jogos do FullDex. A ponte (shim.c) para o jogo e avisa; esta janela
// aparece sobre ele, com a mesma tela dos jogos de Game Boy, e devolve as ordens.
const { BrowserWindow, ipcMain, screen } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { createLink } = require('./shim.cjs');
const { readOptions, writeOptions, readCheats, writeCheats, readVolume, writeVolume } = require('./fulldex-options.cjs');
const { manualStates } = require('./states.cjs');
const { readCompanion, readGuide } = require('./trainers.cjs');

const KEY = { a: 27, b: 29, q: 20, w: 26, enter: 40, escape: 41, backspace: 42, f5: 62, f8: 65, f11: 68, right: 79, leftShift: 225, rightShift: 229 };
/** Código de reinício dos jogos: A+B+START+SELECT no GBA; L+R+START+SELECT no DS e no 3DS. */
const RESET = { gba: [KEY.a, KEY.b, KEY.enter, KEY.backspace], ds: [KEY.q, KEY.w, KEY.enter, KEY.rightShift], '3ds': [KEY.q, KEY.w, KEY.enter, KEY.backspace] };
const RESET_MS = 600;
const GBA_MENU_MS = 1300; // tempo em que o menu do FullDex aparece por trás ao guardar ou carregar um estado
const ERROR_TIMEOUT_MS = 20_000;

let current = null;

/**
 * Prepara o menu de um jogo. game: { gameId, engine ('ds' | 'gba' | '3ds'), rom, save, saves, folder }.
 * onReady: a janela do jogo surgiu.
 */
async function openOverlay(root, game, { language, title, onReady }) {
  const memory = path.join(os.tmpdir(), `launcher-ram-${process.pid}.bin`);
  const pending = { options: {}, cheats: null };
  const state = { fast: false, volume: readVolume(game), reopening: false, guide: null, closed: false };
  const window = new BrowserWindow({
    show: false, frame: false, skipTaskbar: true, resizable: false, backgroundColor: '#000000', title,
    webPreferences: { preload: path.join(__dirname, 'overlay-preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  window.removeMenu();
  window.setAlwaysOnTop(true, 'screen-saver');
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  const tell = (channel, value) => { if (!window.isDestroyed()) window.webContents.send(channel, value); };
  const hide = () => { if (!window.isDestroyed() && window.isVisible()) window.hide(); };
  const changed = () => Object.keys(pending.options).length > 0 || pending.cheats !== null;
  const states = () => manualStates({ ...game });

  const link = createLink({
    onMenu: ({ x, y, width, height, colors }) => {
      if (window.isDestroyed()) { link.send('resume'); return; }
      window.setBounds(screen.screenToDipRect(null, { x, y, width, height }));
      tell('overlay:open', { colors, fast: state.fast, volume: state.volume, hasState: states().length > 0, options: readOptions(game), cheats: readCheats(game) });
      window.show();
      window.focus();
    },
    onReady: () => { hide(); onReady(); }, // depois de reabrir, a tela de espera só sai quando o jogo aparece
    onLost: () => { if (!state.reopening) hide(); },
  });
  await link.ready;

  /** Volta ao jogo e manda as ordens; o menu some antes, para o jogo já estar na frente. */
  const resume = (...lines) => { hide(); link.send('resume'); lines.forEach(link.send); };
  const reset = () => [...RESET[game.engine].map(key => `hold ${key} 1 0`), ...RESET[game.engine].map((key, index) => `hold ${key} 0 ${index ? 0 : RESET_MS}`)];
  /** O GBA não tem tecla para estados: passa pelo menu do FullDex, com o nosso ainda por cima. */
  const throughMenu = steps => {
    link.send('resume');
    [KEY.escape, ...Array(steps).fill(KEY.right), KEY.a, KEY.a].forEach((key, index) => link.send(`tap ${key} ${index ? 90 : 150}`));
    setTimeout(hide, GBA_MENU_MS);
  };
  const actions = {
    resume: () => {
      if (!changed()) { resume(); return; }
      state.reopening = true;
      tell('overlay:busy', true);
      link.send('quit');
      setTimeout(() => { if (state.reopening) { state.reopening = false; hide(); } }, ERROR_TIMEOUT_MS);
    },
    saveState: () => {
      if (game.engine === 'gba') throughMenu(1);
      else if (game.engine === 'ds') resume(`tap ${KEY.f5} 60`);
      else { hide(); link.send(`state ${path.join(game.folder, 'launcher-manual.state')}`); }
    },
    loadState: () => {
      if (states().length === 0) return;
      if (game.engine === 'gba') throughMenu(2);
      else if (game.engine === 'ds') resume(`tap ${KEY.f8} 60`);
      else { hide(); link.send(`load ${path.join(game.folder, 'launcher-manual.state')}`); }
    },
    fast: () => { state.fast = !state.fast; link.send(`hold ${KEY.leftShift} ${Number(state.fast)} 0`); },
    restart: () => resume(...reset()),
    fullscreen: () => resume(`tap ${KEY.f11} 60`),
    advanced: () => resume(`tap ${KEY.escape} 150`),
    quit: () => { hide(); link.send('quit'); },
    volume: value => { state.volume = Math.min(100, Math.max(0, Math.round(value))); writeVolume(game.saves, state.volume); link.send(`volume ${state.volume}`); },
    option: ({ id, value }) => {
      const now = readOptions(game).find(option => option.id === id);
      if (!now) return;
      if (now.value === value) delete pending.options[id];
      else pending.options[id] = value;
    },
    cheats: active => { pending.cheats = Array.isArray(active) ? active.filter(id => typeof id === 'string') : null; },
  };

  const session = {
    window,
    env: { LAUNCHER_PIPE: link.name, LAUNCHER_ENGINE: game.engine, LAUNCHER_VOLUME: String(state.volume) },
    act: (name, value) => { if (Object.hasOwn(actions, name)) actions[name](value); },
    companion: async () => {
      // O 3DS guarda tudo de outro jeito na memória: lá vale o último save.
      const read = game.engine !== '3ds' && Number((await link.ask(`ram ${memory}`, 'ram'))?.[0]) > 0;
      try { return await readCompanion(root, { gameId: game.gameId, language, file: game.save, rom: game.rom, memory: read ? memory : null }); }
      finally { fs.rmSync(memory, { force: true }); }
    },
    guide: () => (state.guide ??= readGuide(root, { language, gameIds: [game.gameId] })),
    info: { title, gameId: game.gameId, engine: game.engine, language },
    /** O jogo fechou. Devolve true se é para reabri-lo com as mudanças já gravadas. */
    ended: code => {
      const reopen = state.reopening && code === 0;
      state.reopening = false;
      if (code !== 0 || !changed()) { hide(); return false; }
      writeOptions(game, pending.options);
      if (pending.cheats) writeCheats(game, pending.cheats);
      pending.options = {};
      pending.cheats = null;
      if (reopen) state.fast = false;
      else hide();
      return reopen;
    },
    volume: () => state.volume,
    close: () => {
      if (state.closed) return;
      state.closed = true;
      if (current === session) current = null;
      link.close();
      if (!window.isDestroyed()) window.destroy();
      fs.rmSync(memory, { force: true });
    },
  };
  current = session;
  await window.loadURL('player://app/player.html#overlay');
  return session;
}

/** Registra um canal que só o menu do jogo aberto pode usar. */
function handle(channel, listener) {
  ipcMain.handle(channel, (event, payload) => {
    if (!current || event.sender !== current.window.webContents || event.senderFrame !== event.sender.mainFrame) return null;
    return listener(current, payload);
  });
}

function registerOverlayChannels() {
  handle('overlay:info', session => session.info);
  handle('overlay:act', (session, payload) => { session.act(payload?.name, payload?.value); });
  handle('overlay:companion', session => session.companion());
  handle('overlay:guide', session => session.guide());
}

module.exports = { openOverlay, registerOverlayChannels };
