// O menu de pausa do launcher por cima dos jogos do FullDex e de Switch. A ponte (electron/shim) para o jogo e avisa;
// esta janela aparece sobre ele, com a mesma tela dos jogos de Game Boy, e devolve as ordens.
const { BrowserWindow, ipcMain, screen } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { createLink } = require('./shim.cjs');
const fulldexOptions = require('./fulldex-options.cjs');
const recompOptions = require('./recomp-options.cjs');
const engineControls = require('./engine-controls.cjs');
const { manualStates } = require('./states.cjs');
const { WIDE_GAMES } = require('./forks.cjs');
const { applyPermission } = require('./cheats.cjs');
const { giveItems, readCompanion, readGuide, wantedItems } = require('./trainers.cjs');

const ICON = path.join(__dirname, 'icon.ico');
/** Identidade do launcher no Windows; os jogos usam a mesma e ficam no mesmo botão da barra de tarefas. */
const APP_ID = 'PokemonCollectionLauncher';
const KEY = { a: 27, b: 29, q: 20, w: 26, enter: 40, escape: 41, backspace: 42, f1: 58, f5: 62, f8: 65, f11: 68, right: 79, leftShift: 225, rightShift: 229 };
/** Código de reinício dos jogos: A+B+START+SELECT no GBA; L+R+START+SELECT no DS e no 3DS. */
const RESET = {
  gba: [['a', KEY.a], ['b', KEY.b], ['start', KEY.enter], ['select', KEY.backspace]], ds: [['l', KEY.q], ['r', KEY.w], ['start', KEY.enter], ['select', KEY.rightShift]],
  '3ds': [['l', KEY.q], ['r', KEY.w], ['start', KEY.enter], ['select', KEY.backspace]],
};
const RESET_MS = 600;
const GBA_MENU_MS = 1300; // tempo em que o menu do FullDex aparece por trás ao guardar ou carregar um estado
const ERROR_TIMEOUT_MS = 20_000;
const SAVE_TIMEOUT_MS = 7000;
const FULLSCREEN_TIMEOUT_MS = 2000;
/** O FullDex toma um ponto de GBA numa tela estreita (abertura, caixas) por um sem widescreen e deixa de guardar o Quick Resume. */
const NARROW_POINT = 'not kept as the automatic state';
const NARROW_POINT_MS = 5000;
const wait = time => new Promise(resolve => { setTimeout(resolve, time); });
async function until(done, timeout) {
  for (const end = Date.now() + timeout; Date.now() < end; await wait(50)) if (done()) return true;
  return done();
}

let current = null;

/** Nome do estado automático do FullDex para este jogo de GBA (depende da ROM) e o formato de imagem anotado com ele. */
function readAutomatic(slot) {
  const folder = path.dirname(slot);
  const names = fs.existsSync(folder) ? fs.readdirSync(folder) : [];
  const name = names.map(item => item.match(/^(.+\.ss\.auto-[0-9a-f]+-\d+)(\.|$)/)?.[1]).find(item => item?.startsWith(`${path.basename(slot)}.auto-`));
  if (!name) return null;
  const file = path.join(folder, name);
  return { file, format: fs.existsSync(`${file}.rom`) ? fs.readFileSync(`${file}.rom`) : null };
}
function writeAutomatic({ file, format }, data) {
  fs.writeFileSync(file, data);
  if (format) fs.writeFileSync(`${file}.rom`, format);
  fs.rmSync(`${file}.save`, { force: true }); // a marca do save é a do início; quem confere se ele mudou é o resume.cjs
}

/**
 * Prepara o menu de um jogo. game: { gameId, engine ('ds' | 'gba' | '3ds'), rom, save, saves, folder }; nos de Switch,
 * engine é 'switch', live é o save que o jogo está usando e options é { engine, settings } do recomp-options.cjs.
 * keep: o Quick Resume está ligado. cheats: a pessoa permitiu cheats neste jogo.
 * onReady: o jogo já aparece. onLeaving: ele vai fechar.
 * isFullscreen e onFullscreen: a tela cheia, que é uma só para o launcher e os jogos.
 */
async function openOverlay(root, game, { language, title, keep, cheats, padLayout, uiSize, look, tone, onReady, onLeaving, isFullscreen, onFullscreen }) {
  const isSwitch = game.engine === 'switch';
  // Switch: as mudanças valem na hora, e não há estados do launcher.
  const { readOptions, writeOptions, readVolume, writeVolume } = isSwitch ? recompOptions : fulldexOptions;
  const { readCheats, writeCheats } = isSwitch ? recompOptions : fulldexOptions;
  try { applyPermission(game, { readCheats, writeCheats }, cheats); } catch (error) { console.error('[menu] cheats', error); }
  /** GBA e DS: a mochila muda na memória do jogo aberto. No 3DS e no Switch, no save, com o jogo fechado. */
  const inMemory = game.engine === 'gba' || game.engine === 'ds';
  const controlled = { ...game, padLayout };
  const source = isSwitch ? game.options : game;
  const memory = path.join(os.tmpdir(), `launcher-ram-${process.pid}.bin`);
  const pending = { options: {}, cheats: null, controls: null, items: null };
  let giving = Promise.resolve(); // o jogo não anda enquanto os itens não chegam
  const state = { fast: false, volume: readVolume(source), reopening: false, guide: null, closed: false, saving: false, stopped: false, fresh: false, unkept: false, warned: false, point: null, shown: false, toggling: false };
  const bagFile = game.live ?? game.save;
  const slot = isSwitch ? '' : path.join(game.folder, 'states', `${game.gameId}.ss`);
  let automatic = null; // o arquivo do Quick Resume no GBA e o formato de imagem em que ele vale
  let timer = null; // o prazo em andamento: esconder o menu ou desistir de esperar o jogo fechar
  const window = new BrowserWindow({
    show: false, frame: false, skipTaskbar: true, type: 'toolbar', // fora do Alt+Tab: só o jogo aparece lá
    resizable: false, transparent: true, title, icon: ICON, // o jogo parado aparece atrás do menu
    webPreferences: { preload: path.join(__dirname, 'overlay-preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  window.removeMenu();
  window.setAlwaysOnTop(true, 'screen-saver');
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  const tell = (channel, value) => { if (!window.isDestroyed()) window.webContents.send(channel, value); };
  const hide = () => { state.shown = false; if (!window.isDestroyed() && window.isVisible()) window.hide(); };
  const show = () => { state.shown = true; window.show(); window.focus(); };
  // Foi a outro programa com o menu aberto: ele sai da frente e volta junto com a janela do jogo (onFront).
  window.on('blur', () => { if (state.shown && !state.saving && !state.reopening) window.hide(); });
  const changed = () => Object.keys(pending.options).length > 0 || pending.cheats !== null || pending.controls !== null;
  const states = () => (isSwitch ? [] : manualStates(game));
  // O motor troca o arquivo ao salvar: por um instante ele pode não estar lá.
  const newestState = () => Math.max(0, ...states().map(file => fs.statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? 0));
  // O que já foi escolhido e ainda não foi gravado aparece como escolhido.
  const optionsNow = () => readOptions(source).map(option => ({ ...option, saved: option.value, value: pending.options[option.id] ?? option.value }));
  const cheatsNow = () => (cheats ? readCheats(game) : []).map(cheat => ({ ...cheat, on: pending.cheats ? pending.cheats.includes(cheat.id) : cheat.on }));

  const controlsNow = () => pending.controls ?? engineControls.readControls(controlled);
  /** Tecla que faz a ação agora, no jogo aberto. */
  const keyOf = (action, fallback) => engineControls.scancode(engineControls.readControls(controlled)?.[action]?.key) ?? fallback;
  const setControls = (next, action = null) => {
    if (!next) { tell('overlay:controls', { controls: controlsNow(), changed: changed(), refused: action }); return; }
    if (isSwitch) { engineControls.writeControls(controlled, next); link.send('reload'); }
    else pending.controls = JSON.stringify(next) === JSON.stringify(engineControls.readControls(controlled)) ? null : next;
    tell('overlay:controls', { controls: controlsNow(), changed: changed(), refused: null });
  };

  const link = createLink({
    onMenu: ({ x, y, width, height }) => {
      if (window.isDestroyed()) { link.send('resume'); return; }
      clearTimeout(timer);
      state.stopped = true;
      if (state.saving) { window.focus(); return; } // só parou para mostrar se o estado foi salvo
      state.reopening = false;
      window.setBounds(screen.screenToDipRect(null, { x, y, width, height }));
      if (state.toggling) { state.toggling = false; show(); return; } // só soltou o jogo para trocar a tela cheia
      tell('overlay:open', { fast: state.fast, volume: state.volume, hasState: states().length > 0, options: optionsNow(), cheats: cheatsNow(), controls: controlsNow(), changed: changed(), keep, fullscreen: isFullscreen() });
      show();
    },
    onFront: () => { if (state.shown && !window.isDestroyed()) show(); },
    onFullscreen: value => { onFullscreen(value); tell('overlay:fullscreen', value); },
    onReady: () => { state.fast = false; state.unkept = false; hide(); onReady(); void watchPoint(true); },
    onClosing: () => { if (isSwitch) onLeaving(); else if (!state.saving) void quit(); }, // depois de reabrir, a tela de espera só sai quando o jogo aparece
    onLost: () => { if (!state.reopening) hide(); },
  });
  await link.ready;
  // Sem esta janela ninguém soltaria o jogo: ao tentar fechá-la, ele continua; se ela cair, fica o menu do FullDex.
  window.on('close', event => { if (!state.closed) { event.preventDefault(); actions.resume(); } });
  window.webContents.on('render-process-gone', (_event, details) => {
    console.error('[menu]', details.reason);
    link.send('resume');
    link.close();
    hide();
  });

  /** Depois de abrir ou carregar um ponto no GBA: se o FullDex deixar de guardar o Quick Resume, o launcher assume. */
  async function watchPoint(opening) {
    if (game.engine !== 'gba') return;
    const log = path.join(game.folder, 'game.log');
    const narrow = await until(() => state.closed || (fs.existsSync(log) && fs.readFileSync(log, 'latin1').includes(NARROW_POINT)), NARROW_POINT_MS);
    if (!narrow || state.closed || state.reopening) return;
    state.unkept = true;
    state.warned = false;
    link.send('guard 1');
    // Na abertura não há progresso: o jogo recomeça e o próprio FullDex volta a guardar.
    if (!opening || (await session.companion())?.playing !== false || state.closed || state.reopening) return;
    state.fresh = true;
    link.send('quit');
  }

  /** Volta ao jogo e manda as ordens; o menu some antes, para o jogo já estar na frente. */
  const resume = (...lines) => { hide(); link.send('resume'); lines.forEach(link.send); };
  const resetKeys = () => RESET[game.engine].map(([action, key]) => keyOf(action, key));
  const reset = () => [...resetKeys().map(key => `hold ${key} 1 0`), ...resetKeys().map((key, index) => `hold ${key} 0 ${index ? 0 : RESET_MS}`)];
  /** O GBA não tem tecla para estados: passa pelo menu do FullDex, com o nosso ainda por cima. */
  const throughMenu = steps => {
    state.shown = false;
    link.send('resume');
    [KEY.escape, ...Array(steps).fill(KEY.right), KEY.a, KEY.a].forEach((key, index) => link.send(`tap ${key} ${index ? 90 : 150}`));
  };
  /** Guarda o ponto usando a vaga manual, que volta ao que era; ele só vira o Quick Resume depois que o jogo fecha. */
  const keepPoint = async () => {
    const files = [slot, `${slot}.bmp`, `${slot}.previous`];
    const before = files.map(file => (fs.existsSync(file) ? { data: fs.readFileSync(file), time: fs.statSync(file).mtime } : null));
    throughMenu(1);
    if (!await until(() => fs.existsSync(slot) && fs.statSync(slot).mtimeMs > (before[0]?.time.getTime() ?? 0), SAVE_TIMEOUT_MS / 2)) return false;
    await wait(150); // a imagem da vaga é gravada logo depois
    state.point = fs.readFileSync(slot);
    files.forEach((file, index) => {
      if (!before[index]) { fs.rmSync(file, { force: true }); return; }
      fs.writeFileSync(file, before[index].data);
      fs.utimesSync(file, before[index].time, before[index].time);
    });
    return true;
  };
  /** Fecha o jogo, com o ponto guardado se for preciso. */
  const quit = async () => {
    if (state.unkept && automatic && !state.warned && (keep || state.reopening)) {
      state.saving = true;
      state.stopped = false;
      tell('overlay:busy', state.reopening ? 'optApplying' : 'stateSaving');
      const kept = await keepPoint().catch(error => { console.error('[menu]', error); return false; });
      state.saving = false;
      if (state.closed) return;
      if (!kept) {
        // Fica no jogo para a pessoa salvar nele; na próxima vez, fecha mesmo assim.
        state.warned = true;
        state.reopening = false;
        tell('overlay:busy', 'pointNotKept');
        await wait(4000);
        hide();
        return;
      }
    }
    if (!state.reopening) { onLeaving(); hide(); }
    state.shown = false;
    link.send('guard 0');
    link.send('quit');
    clearTimeout(timer);
    timer = setTimeout(hide, ERROR_TIMEOUT_MS); // demorou: deixa ver o jogo, que ainda reabre quando fechar
  };
  /** Salva um estado, para o jogo de novo para dizer se deu certo e só então volta a ele. */
  const saveState = async () => {
    state.saving = true;
    state.shown = false;
    state.stopped = false;
    tell('overlay:busy', 'stateSaving');
    let saved;
    if (game.engine === '3ds') saved = (await link.ask(`state ${path.join(game.folder, 'launcher-manual.state')}`, 'saved', SAVE_TIMEOUT_MS))?.[0] === '1';
    else {
      const before = newestState();
      if (game.engine === 'gba') throughMenu(1);
      else { link.send('resume'); link.send(`tap ${KEY.f5} 60`); }
      saved = await until(() => newestState() > before, SAVE_TIMEOUT_MS / 2);
    }
    if (!state.stopped) link.send('menu');
    await until(() => state.stopped || state.closed, SAVE_TIMEOUT_MS / 2);
    tell('overlay:busy', saved ? 'stateSaved' : 'stateNotSaved');
    await wait(saved ? 900 : 3000);
    state.saving = false;
    if (state.closed) return;
    resume();
    tell('overlay:busy', null);
  };
  const actions = {
    resume: () => {
      if (!changed()) { resume(); return; }
      state.reopening = true;
      tell('overlay:busy', 'optApplying');
      return quit();
    },
    saveState,
    loadState: () => {
      if (states().length === 0) return;
      if (game.engine === 'gba') { void watchPoint(false); tell('overlay:busy', 'stateLoading'); throughMenu(2); clearTimeout(timer); timer = setTimeout(hide, GBA_MENU_MS); }
      else if (game.engine === 'ds') resume(`tap ${KEY.f8} 60`);
      else { hide(); link.send(`load ${path.join(game.folder, 'launcher-manual.state')}`); }
    },
    fast: () => { state.fast = !state.fast; link.send(`hold ${keyOf('fast', KEY.leftShift)} ${Number(state.fast)} 0`); },
    // O de Switch não tem código de reinício: fecha e abre de novo, com o aviso por cima.
    restart: () => {
      if (!isSwitch) { resume(...reset()); return; }
      state.fresh = true;
      state.reopening = true;
      tell('overlay:busy', 'restarting');
      return quit();
    },
    // O jogo só troca a tela cheia andando: ele segue por um instante, aperta F11 e para de novo, com o menu na mesma página.
    fullscreen: async () => {
      const before = isFullscreen();
      state.toggling = true;
      resume(`tap ${KEY.f11} 60`);
      if (await until(() => state.closed || isFullscreen() !== before, FULLSCREEN_TIMEOUT_MS)) await wait(game.engine === '3ds' ? 400 : 150); // no 3DS, até a imagem sair no tamanho novo
      if (!state.closed) link.send('menu');
    },
    quit,
    volume: value => { state.volume = Math.min(100, Math.max(0, Math.round(value))); writeVolume(source, state.volume); if (isSwitch) link.send('reload'); if (!isSwitch || game.options.engine === 'udpre') link.send(`volume ${state.volume}`); },
    option: ({ id, value }) => {
      const now = readOptions(source).find(option => option.id === id);
      if (!now) return;
      if (isSwitch) { writeOptions(source, { [id]: value }); link.send('reload'); return; }
      if (now.value === value) delete pending.options[id];
      else pending.options[id] = value;
    },
    cheats: active => {
      if (!cheats) return;
      const list = Array.isArray(active) ? active.filter(id => typeof id === 'string') : [];
      if (isSwitch) { writeCheats(game, list); link.send('reload'); } else pending.cheats = list;
    },
    control: change => setControls(engineControls.rebindControl(controlled, controlsNow(), change), change.action),
    resetControls: kind => { if (kind === 'key' || kind === 'pad') setControls(engineControls.resetControls(controlled, controlsNow(), kind)); },
  };

  const session = {
    window,
    env: () => {
      automatic = game.engine === 'gba' ? readAutomatic(slot) ?? automatic : null;
      return { LAUNCHER_PIPE: link.name, LAUNCHER_ENGINE: WIDE_GAMES.includes(game.gameId) ? 'gb' : game.engine, LAUNCHER_VOLUME: String(state.volume), LAUNCHER_TITLE: title, LAUNCHER_ICON: ICON, LAUNCHER_APP_ID: APP_ID, LAUNCHER_FULLSCREEN: isFullscreen() ? '1' : '0',
        // Botões contados pela posição em qualquer controle, como no launcher.
        SDL_GAMECONTROLLER_USE_BUTTON_LABELS: '0', ...engineControls.controlsEnv(controlled), LAUNCHER_ZOOM: game.engine === 'gba' && readOptions(source).find(option => option.id === 'zoom')?.value === '0' ? '0' : '1' };
    },
    act: async (name, value) => {
      await giving;
      if (state.saving || !Object.hasOwn(actions, name)) return;
      try { await actions[name](value); } catch (error) {
        // Nenhuma falha pode deixar a pessoa presa no menu, com o jogo parado.
        console.error('[menu]', name, error);
        state.saving = false;
        state.reopening = false;
        tell('overlay:busy', null);
        resume();
      }
    },
    companion: async () => {
      // O 3DS e o Switch guardam tudo de outro jeito na memória: lá vale o último save.
      const read = inMemory && Number((await link.ask(`ram ${memory}`, 'ram'))?.[0]) > 0;
      try { return await readCompanion(root, { gameId: game.gameId, language, file: bagFile, rom: isSwitch ? undefined : game.rom, memory: read ? memory : null, all: cheats }); }
      finally { fs.rmSync(memory, { force: true }); }
    },
    /** Cheat: muda quantidades da mochila. No 3DS e no Switch, fecha o jogo e o reabre do último save, já com elas. */
    give: list => {
      const items = wantedItems(list);
      if (!cheats || !items || state.saving || state.reopening || state.closed) return { ok: false, error: 'BAD_REQUEST' };
      if (!inMemory) {
        pending.items = items;
        state.fresh = true;
        state.reopening = true;
        tell('overlay:busy', 'optApplying');
        void quit();
        return { ok: true, changed: items.length, full: 0 };
      }
      const change = async () => {
        const patch = `${memory}.patch`;
        try {
          if (!(Number((await link.ask(`ram ${memory}`, 'ram'))?.[0]) > 0)) return { ok: false, error: 'NOT_LIVE' };
          const result = await giveItems({ gameId: game.gameId, file: game.save, rom: game.rom, memory, patch, items });
          if (!result.ok || !fs.statSync(patch).size) return result;
          return (await link.ask(`patch ${patch}`, 'patched'))?.[0] === '1' ? result : { ok: false, error: 'UNEXPECTED' };
        } catch (error) { console.error('[menu] itens', error); return { ok: false, error: 'UNEXPECTED' }; }
        finally { for (const file of [memory, patch]) fs.rmSync(file, { force: true }); }
      };
      const result = giving.then(change);
      giving = result;
      return result;
    },
    guide: () => (state.guide ??= readGuide(root, { language, gameIds: [game.gameId] })),
    connected: link.connected,
    info: { title, cheats: cheats === true, gameId: game.gameId, engine: game.engine, language, padLayout, uiSize, look, tone },
    /** O jogo fechou. Se é para reabri-lo, com as mudanças já gravadas, devolve 'same' (no mesmo ponto) ou 'fresh' (do início). */
    ended: async code => {
      const next = code !== 0 ? null : state.fresh ? 'fresh' : state.reopening ? 'same' : null;
      state.reopening = false;
      state.fresh = false;
      clearTimeout(timer);
      if (state.point && code === 0) writeAutomatic(automatic, state.point);
      state.point = null;
      if (!next) hide(); // reabrindo, a tela de espera cobre a área de trabalho até o jogo voltar
      const items = pending.items;
      pending.items = null;
      if (items && code === 0) {
        const result = await giveItems({ gameId: game.gameId, file: bagFile, items });
        if (!result.ok) console.error('[menu] itens', result.error);
      }
      if (code !== 0 || !changed()) return next;
      try {
        writeOptions(source, pending.options);
        if (pending.cheats) writeCheats(game, pending.cheats);
        if (pending.controls) engineControls.writeControls(controlled, pending.controls);
      } catch (error) { console.error('[menu] configurações não gravadas', error); } // o jogo reabre ou fecha do mesmo jeito
      pending.options = {};
      pending.cheats = null;
      pending.controls = null;
      return next;
    },
    close: () => {
      if (state.closed) return;
      state.closed = true;
      clearTimeout(timer);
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
  handle('overlay:give', (session, items) => session.give(items));
}

module.exports = { APP_ID, ICON, openOverlay, registerOverlayChannels };
