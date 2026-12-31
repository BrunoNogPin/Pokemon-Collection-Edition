// Abre um jogo de verdade pelo launcher e confere abertura, tela cheia, menu de pausa e controle.
//   node scripts/testa-jogo.mjs <id do jogo> <pasta de trabalho> [configuração de vídeo a mudar] [--tela-larga]
// --tela-larga abre um jogo de Game Boy pelo nosso FullDex (forks/README.md).
// Trabalha numa cópia do launcher, do motor e dos saves: nada da pessoa é tocado. A pasta pode ser reaproveitada.
// O jogo ocupa a tela por cerca de 1 minuto (os de Switch, 3). O controle é simulado só nas telas do launcher; dentro do jogo, só o teclado.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire(import.meta.url);
const { TITLES, dumpState } = require('../electron/n3ds.cjs');
const { scanRoms } = require('../electron/roms.cjs');
const recomp = require('../electron/recomp.cjs');
const { readOptions } = require('../electron/recomp-options.cjs');
const wide = process.argv.includes('--tela-larga');
const [gameId, folder, changed] = process.argv.slice(2).filter(value => value !== '--tela-larga');
const group = require('../src/data/catalog.json').groups.find(item => item.games.some(game => game.id === gameId));
if (!group || !folder) { console.error('Uso: node scripts/testa-jogo.mjs <id do jogo> <pasta de trabalho> [configuração de vídeo a mudar]'); process.exit(2); }
const work = path.resolve(folder);
if (work === root || work.startsWith(root + path.sep)) { console.error('Use uma pasta fora do projeto.'); process.exit(2); }
// As ROMs são as de verdade. Na primeira abertura de um 3DS, o launcher corrige um byte do cabeçalho: isso cabe à pessoa, não ao teste.
const rom = TITLES[gameId] && scanRoms([path.join(root, 'Roms')])[gameId];
if (rom && dumpState(rom).state === 'plain') { console.error('Este jogo nunca foi aberto pelo launcher: abri-lo aqui alteraria a ROM original. Teste não feito.'); process.exit(2); }

const app = path.join(work, 'app');
const saves = path.join(app, 'saves');
const link = name => { if (!fs.existsSync(path.join(app, name))) fs.symlinkSync(path.join(root, name), path.join(app, name), 'junction'); };
fs.mkdirSync(app, { recursive: true });
for (const item of ['dist', 'electron', 'src/data', 'package.json', 'tools/savetool']) fs.cpSync(path.join(root, item), path.join(app, item), { recursive: true });
link('node_modules');
link('Roms');
const engine = 'engines/fulldex';
const switchGame = recomp.GAMES[gameId];
if (switchGame?.converted) { console.error('Este jogo grava o save no perfil do Windows, fora da pasta de trabalho: abri-lo aqui usaria o da pessoa. Teste não feito.'); process.exit(2); }
const titles = path.join(root, engine, 'pokemon-ds-wide', '3ds');
if (!switchGame && !fs.existsSync(path.join(app, engine))) fs.cpSync(path.join(root, engine), path.join(app, engine), { recursive: true, filter: file => (path.dirname(file) !== titles || path.basename(file) === 'program') && path.basename(file) !== 'ffmusic' });
const title = TITLES[gameId];
if (title && fs.existsSync(path.join(titles, title)) && !fs.existsSync(path.join(app, engine, 'pokemon-ds-wide', '3ds', title))) fs.cpSync(path.join(titles, title), path.join(app, engine, 'pokemon-ds-wide', '3ds', title), { recursive: true });
fs.rmSync(saves, { recursive: true, force: true });
fs.mkdirSync(saves);
for (const name of fs.readdirSync(path.join(root, 'saves'))) if (/\.sav$|^ssrecomp\.cfg$|^firmware\.bin$|^launcher-resume\.json$/.test(name) || name.startsWith(`${gameId}.sav.state.auto-`)) fs.copyFileSync(path.join(root, 'saves', name), path.join(saves, name));

const settings = switchGame && recomp.settingsFile(app, gameId);
if (switchGame) {
  const [from, to] = [recomp.dataFolder(root, gameId), recomp.dataFolder(app, gameId)];
  if (!fs.existsSync(path.join(from, '.launcher-ready'))) { console.error('Este jogo ainda não foi preparado pelo launcher.'); process.exit(2); }
  const program = path.join('engines', switchGame.engine);
  if (!fs.existsSync(path.join(app, program))) fs.cpSync(path.join(root, program), path.join(app, program), { recursive: true });
  fs.mkdirSync(to, { recursive: true });
  // Os arquivos do jogo são só lidos; o resto (saves, configurações, imagens já preparadas) é copiado.
  for (const name of fs.readdirSync(from)) {
    const target = path.join(to, name);
    if (['extracted', 'games', 'textures'].includes(name)) { if (!fs.existsSync(target)) fs.symlinkSync(path.join(from, name), target, 'junction'); continue; }
    if (name === 'cache' && fs.existsSync(target)) continue;
    fs.rmSync(target, { recursive: true, force: true });
    fs.cpSync(fs.realpathSync(path.join(from, name)), target, { recursive: true, preserveTimestamps: true }); // o cache pode ser um atalho para outro disco
  }
}

// Começa do Quick Resume da pessoa, para o teste passar pelo mapa e não só pela abertura.
const states = path.join(engine, 'pokemon-ds-wide', 'states');
fs.mkdirSync(path.join(app, states), { recursive: true });
for (const folder of [app, root]) if (fs.existsSync(path.join(folder, states))) for (const name of fs.readdirSync(path.join(folder, states)).filter(name => name.startsWith(`${gameId}.ss`))) {
  if (folder === app) fs.rmSync(path.join(app, states, name));
  else fs.cpSync(path.join(root, states, name), path.join(app, states, name), { preserveTimestamps: true });
}

let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'OK   ' : 'FALHA'} ${name}${detail ? ` — ${detail}` : ''}`); };
const shot = async (page, name) => { const file = path.join(work, `${gameId}-${name}.png`); await page.screenshot({ path: file }).catch(() => {}); console.log(`foto  ${file}`); };
const powershell = script => spawnSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8' }).stdout.trim();
const IN_FRONT = `Add-Type 'using System;using System.Runtime.InteropServices;public class K{[DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();[DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);[DllImport("user32.dll")]public static extern void keybd_event(byte k,byte s,uint f,IntPtr e);[DllImport("user32.dll")]public static extern uint MapVirtualKey(uint k,uint t);}';$i=0;[void][K]::GetWindowThreadProcessId([K]::GetForegroundWindow(),[ref]$i);$p=Get-Process -Id $i;`;
const inApp = `$p.Path -like '${app.replaceAll("'", "''")}\\*'`;
const gameInFront = () => powershell(`${IN_FRONT}${inApp}`) === 'True';
/** Janelas desenhadas por cima do jogo, embora ele tenha o foco. As que ficam sempre no topo (barra de tarefas, menu do launcher) não contam. */
const covering = () => powershell(`Add-Type 'using System;using System.Text;using System.Runtime.InteropServices;public class Z{public struct R{public int l,t,r,b;}[DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();[DllImport("user32.dll")]public static extern IntPtr GetWindow(IntPtr h,uint c);[DllImport("user32.dll")]public static extern bool IsWindowVisible(IntPtr h);[DllImport("user32.dll")]public static extern bool IsIconic(IntPtr h);[DllImport("user32.dll")]public static extern int GetWindowLong(IntPtr h,int i);[DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out R r);[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetWindowText(IntPtr h,StringBuilder s,int n);[DllImport("dwmapi.dll")]public static extern int DwmGetWindowAttribute(IntPtr h,int a,out int v,int n);public static string Over(){var g=GetForegroundWindow();R a,b;GetWindowRect(g,out a);var o="";for(var h=GetWindow(g,3);h!=IntPtr.Zero;h=GetWindow(h,3)){int c;DwmGetWindowAttribute(h,14,out c,4);if(c!=0||!IsWindowVisible(h)||IsIconic(h)||(GetWindowLong(h,-20)&8)!=0||!GetWindowRect(h,out b)||Math.Min(a.r,b.r)-Math.Max(a.l,b.l)<50||Math.Min(a.b,b.b)-Math.Max(a.t,b.t)<50)continue;var t=new StringBuilder(80);GetWindowText(h,t,80);o+="["+t+"]";}return o;}}';[Z]::Over()`);
/** Aperta teclas, só se o jogo desta cópia estiver na frente. */
const tap = (keys, pause = 0) => powershell(`${IN_FRONT}if(${inApp}){foreach($k in ${keys.join()}){[void][K]::GetWindowThreadProcessId([K]::GetForegroundWindow(),[ref]$i);$p=Get-Process -Id $i;if(${inApp}){[K]::keybd_event($k,[K]::MapVirtualKey($k,0),0,0);Start-Sleep -Milliseconds 110;[K]::keybd_event($k,[K]::MapVirtualKey($k,0),2,0);Start-Sleep -Milliseconds ${pause}}};'ok'}else{'sem foco: '+$p.ProcessName}`);
const escape = () => tap([27]);
/** Foto da tela inteira, só se o jogo desta cópia (ou o menu por cima dele) estiver na frente. */
const photo = (name, menu = false) => { const file = path.join(work, `${gameId}-${name}.png`); console.log(`foto  ${powershell(`${IN_FRONT}if(${menu ? `$p.Id -eq ${mainPid}` : inApp}){Add-Type -A System.Windows.Forms,System.Drawing;$b=[Windows.Forms.Screen]::PrimaryScreen.Bounds;$m=New-Object Drawing.Bitmap $b.Width,$b.Height;[Drawing.Graphics]::FromImage($m).CopyFromScreen(0,0,0,0,$m.Size);$m.Save('${file.replaceAll("'", "''")}');'${file.replaceAll("'", "''")}'}else{'sem foco: '+$p.ProcessName+' '+$i}`)}`); };
/** O leitor de saves fica aberto até o launcher fechar: não é o jogo. */
const running = () => Number(powershell(`@(Get-Process|?{${inApp.replaceAll('$p.', '$_.')} -and $_.ProcessName -ne 'savetool'}).Count`));

const { _electron } = require('playwright');
const electron = await _electron.launch({ executablePath: require('electron'), args: [app, `--user-data-dir=${path.join(work, `perfil-${Date.now()}`)}`], cwd: app });
const mainPid = await electron.evaluate(() => process.pid);
const page = await electron.firstWindow();
page.setDefaultTimeout(6000);
const errors = [];
const watch = target => target.on('pageerror', error => errors.push(error.message));
watch(page);
electron.process().stderr.on('data', data => { const text = String(data); if (/^\[(launch|menu|ponte|switch|3ds|savetool)\]/m.test(text)) errors.push(text.trim().slice(0, 300)); });
/** Controle de Xbox simulado. */
const withPad = target => target.evaluate(() => {
  let pressed = -1;
  Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => [{ index: 0, id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, index) => ({ pressed: index === pressed })) }] });
  document.hasFocus = () => true;
  window.pressPad = button => { pressed = button; };
});
const press = async (target, button) => { await target.evaluate(value => window.pressPad(value), button); await target.waitForTimeout(110); await target.evaluate(() => window.pressPad(-1)); await target.waitForTimeout(140); };
const until = async (test, timeout) => { for (const end = Date.now() + timeout; Date.now() < end; await page.waitForTimeout(150)) if (await test()) return true; return false; };

const launcherShown = () => electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some(item => item.isVisible() && !item.isMinimized() && item.webContents.getURL().includes('index.html')));
const overlayShown = () => electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some(item => item.isVisible() && item.webContents.getURL().endsWith('#overlay')));
/** Segundos de processador que o jogo gastou em 1,5 s: quase nada quando está parado. */
const effort = () => Number(powershell(`${IN_FRONT}$g=Get-Process|?{${inApp.replaceAll('$p.', '$_.')}}|Select -First 1;$a=$g.TotalProcessorTime.TotalSeconds;Start-Sleep -Milliseconds 1500;$g.Refresh();($g.TotalProcessorTime.TotalSeconds-$a).ToString([Globalization.CultureInfo]::InvariantCulture)`));
const optionNow = id => readOptions({ engine: switchGame.engine, settings }).find(option => option.id === id).value;

/** Outra janela passa à frente com o menu aberto (Alt+Tab): ele sai junto com o jogo e volta com ele. */
async function testAway(menu) {
  const front = () => electron.evaluate(({ BrowserWindow }) => BrowserWindow.getFocusedWindow()?.getTitle() ?? '');
  await electron.evaluate(async ({ BrowserWindow }) => { const other = new BrowserWindow({ width: 500, height: 300, title: 'outra janela' }); await other.loadURL('about:blank'); other.setTitle('outra janela'); other.show(); other.focus(); });
  check('Alt+Tab: o menu sai da frente', await until(async () => !await overlayShown(), 3000), await front());
  await electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(item => item.getTitle() === 'outra janela').destroy());
  powershell(`${IN_FRONT}Add-Type 'using System;using System.Runtime.InteropServices;public class W{[DllImport("user32.dll")]public static extern bool SetForegroundWindow(IntPtr h);[DllImport("user32.dll")]public static extern bool ShowWindow(IntPtr h,int c);}';[K]::keybd_event(18,0,0,0);[K]::keybd_event(18,0,2,0);$g=Get-Process|?{${inApp.replaceAll('$p.', '$_.')} -and $_.MainWindowHandle -ne 0}|Select -First 1;[void][W]::ShowWindow($g.MainWindowHandle,9);[void][W]::SetForegroundWindow($g.MainWindowHandle)`);
  check('Alt+Tab: volta com o jogo', await until(overlayShown, 5000));
  await menu.waitForTimeout(500);
}
/** Troca a tela cheia pelo menu, na página de Vídeo, duas vezes. */
async function testFullscreen(menu) {
  const full = () => menu.evaluate(() => window.innerWidth === screen.width && window.innerHeight === screen.height);
  for (const wanted of [false, true]) {
    await menu.keyboard.press('F11');
    check(`F11 ${wanted ? 'volta à tela cheia' : 'vai para a janela'}, com o menu aberto`, await until(async () => await overlayShown() && await full() === wanted, 8000));
    await menu.waitForTimeout(700);
    if (!wanted) photo('janela', true);
  }
}

/** Jogos de Switch: abertura sem janelas intermediárias, pausa, configurações na hora, reinício e fechamento. */
async function testSwitch(menu) {
  const START_MS = 240_000;
  const began = Date.now();
  await page.waitForTimeout(500);
  check('launcher segura a tela de carregamento', await launcherShown() || gameInFront()); // com tudo em cache o jogo chega em 4 s
  check('jogo aparece na frente', await until(gameInFront, START_MS), `${Math.round((Date.now() - began) / 1000)} s`);
  check('launcher sai de cena', await until(async () => !await launcherShown(), 2000));
  await page.waitForTimeout(6000);
  photo('aberto');
  const busy = effort();
  const pressed = escape();
  check('Esc abre o menu do launcher', await until(overlayShown, 5000), pressed);
  await withPad(menu);
  await menu.waitForTimeout(1200);
  const paused = effort();
  check('jogo parado com o menu aberto', paused < Math.max(0.15, busy / 4), `${busy} s de processador jogando, ${paused} s parado`);
  photo('menu', true);
  const click = async (...ids) => { for (const id of ids) { await menu.locator(`[data-item="${id}"]`).click(); await menu.waitForTimeout(400); } };
  for (const id of ['bag', 'boxes', 'dex']) {
    if (await menu.locator(`[data-item="${id}"]`).getAttribute('aria-disabled') === 'true') { console.log(`--    ${id} indisponível (sem jogo salvo?)`); continue; }
    await click(id);
    check(`${id} abre`, await until(() => menu.getByTestId(id).isVisible(), 3000));
    photo(id, true);
    await press(menu, 1);
  }
  await click('settings');
  for (const name of ['graficos', 'video', 'jogo', 'controles', 'avancado']) { photo(name, true); await press(menu, 5); await menu.waitForTimeout(300); }
  await press(menu, 4);
  await press(menu, 4);
  if (await menu.locator('[data-item="editing"] b').innerText() !== 'Teclado') await click('editing');
  await click('l');
  await menu.keyboard.press('KeyT');
  check('tecla trocada', await until(() => /^bind_key_l = T$/m.test(fs.readFileSync(settings, 'utf8')), 2000), await menu.locator('[data-item="l"] b').innerText());
  await click('reset');
  await press(menu, 5);
  await press(menu, 5);
  await testFullscreen(menu);
  await testAway(menu);
  const option = readOptions({ engine: switchGame.engine, settings }).some(({ id }) => id === 'sharpening') ? 'sharpening' : 'shadow_filter'; // o Let's Go não tem nitidez
  const before = optionNow(option);
  await click(option);
  check('mudança gravada', await until(() => optionNow(option) !== before, 2000), `${before} → ${optionNow(option)}`);
  const log = path.join(recomp.dataFolder(app, gameId), 'logs', 'launcher.log');
  const reloads = () => (fs.readFileSync(log, 'latin1').match(/\[settings\] loaded/g) ?? []).length;
  check('jogo releu as configurações', await until(() => reloads() > 1, 2000), `${reloads()} leituras`);
  await press(menu, 1); // das opções às categorias
  await press(menu, 1);
  await click('resume');
  check('volta ao jogo', await until(async () => !await overlayShown(), 3000) && await until(gameInFront, 3000));
  await page.waitForTimeout(1500);
  check('jogo voltou a rodar', effort() > paused);
  photo('voltou');
  escape();
  await until(overlayShown, 5000);
  await page.waitForTimeout(600);
  await click('restart', 'confirm-restart');
  await page.waitForTimeout(5000);
  photo('reiniciando', true);
  check('tela de espera cobre a área de trabalho ao reiniciar', await overlayShown() || gameInFront());
  check('jogo reinicia sem mostrar o launcher', !await launcherShown());
  check('jogo volta à frente depois de reiniciar', await until(async () => !await overlayShown() && gameInFront(), START_MS));
  check('mudança continua depois de reiniciar', optionNow(option) !== before);
  await page.waitForTimeout(3000);
  escape();
  check('menu abre depois de reiniciar', await until(overlayShown, 5000));
  await page.waitForTimeout(600);
  await click('quit');
  const closing = Date.now();
  await click('confirm-quit').catch(() => {});
  check('launcher aparece ao fechar', await until(launcherShown, 3000), `${Date.now() - closing} ms`);
  check('nenhum jogo ficou aberto', await until(() => running() === 0, 15_000));
  await page.waitForTimeout(700);
  await shot(page, 'fechado');
}

try {
  await page.waitForLoadState();
  await page.evaluate(([savesDir, groupId, id, gameBoyMode]) => {
    localStorage.setItem('pokemon-collection.visual.v1', JSON.stringify({ schemaVersion: 1, selection: { groupId, versions: { [groupId]: id } }, preferences: { reducedMotion: true, skipIntro: true } }));
    localStorage.setItem('pokemon-collection.settings.v1', JSON.stringify({ schemaVersion: 1, language: 'pt-BR', gameBoyMode, graphics: { screenMode: 'fullscreen' }, audio: { effects: false, music: false, volume: 0 }, paths: { romsDir: '', savesDir, emulators: {}, roms: {}, biosDir: '' } }));
    Storage.prototype.setItem = () => {}; // o fechamento da página não pode desfazer o que foi gravado acima
  }, [saves, group.id, gameId, wide ? 'wide' : 'classic']);
  await page.reload();
  await withPad(page);
  const library = page.getByTestId('library');
  for (let step = 0; step < 14 && !await library.isVisible(); step++) { await press(page, 9); await page.waitForTimeout(250); }
  check('controle passa a abertura', await library.isVisible());
  await page.waitForTimeout(1200);
  await shot(page, 'biblioteca');
  const opened = electron.waitForEvent('window', { timeout: 30_000 }).catch(() => null);
  await press(page, 0);
  const menu = await opened;
  if (!menu) { check('jogo abre', false, (await page.locator('.play-button').innerText().catch(() => '')).trim()); throw new Error('o jogo não abriu'); }
  watch(menu);
  menu.setDefaultTimeout(5000);
  const overlay = menu.url().endsWith('#overlay');
  if (switchGame) { await testSwitch(menu); throw null; }
  await page.waitForTimeout(overlay ? 3000 : 4000);
  const menuShown = () => electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some(item => item.isVisible() && item.webContents.getURL().endsWith('#overlay')));
  if (overlay) {
    check('jogo aberto e na frente', await until(gameInFront, 15_000));
    await page.waitForTimeout(5000);
    const over = covering();
    check('nenhuma janela cobre o jogo', !over, over);
    photo('aberto');
    const pressed = escape();
    check('Esc abre o menu do launcher', await until(menuShown, 5000), pressed);
  } else {
    await menu.keyboard.press('Escape');
    check('Esc abre o menu do launcher', await until(() => menu.locator('.menu').isVisible(), 3000));
  }
  await withPad(menu);
  await menu.waitForTimeout(1200);
  const fullscreen = await menu.evaluate(() => window.innerWidth === screen.width && window.innerHeight === screen.height);
  check('tela cheia', fullscreen);
  const team = menu.getByTestId('team');
  const area = async () => {
    if (await team.getAttribute('data-tab') !== 'here') await press(menu, 5);
    await menu.waitForTimeout(2500);
    return (await team.innerText()).replaceAll('\n', ' ');
  };
  const escapeToMenu = async () => { const pressed = escape(); const shown = await until(menuShown, 5000); if (!shown) console.log(`--    Esc sem resposta: ${pressed || 'a tecla não foi enviada'}`); await page.waitForTimeout(1200); return shown; };
  let here = title ? 'não existe no 3DS' : await area();
  check(title ? 'sem a aba da área' : 'RB mostra os Pokémon da área', title ? await team.getByRole('tab').count() === 0 : await team.getAttribute('data-tab') === 'here');
  // Na abertura ainda não há lugar nem mapa atrás do menu: entra na partida salva antes de seguir.
  const ENTER = [[13, 'Enter'], [88, 'x'], [13, 'Enter'], [88, 'x'], [88, 'x'], [90, 'z'], [90, 'z']];
  for (let round = 0; !title && round < 3 && /continuar o jogo salvo|Dados do último save/.test(here); round++) {
    await press(menu, 1);
    await page.waitForTimeout(700);
    if (overlay) { tap(ENTER.map(([code]) => code), 1600); await escapeToMenu(); }
    else {
      for (const [, key] of ENTER) { await menu.keyboard.press(key, { delay: 110 }); await menu.waitForTimeout(1300); }
      await menu.keyboard.press('Escape');
      await until(() => menu.locator('.menu').isVisible(), 3000);
      await page.waitForTimeout(1200);
    }
    here = await area();
  }
  console.log(`--    área: ${here.slice(0, 220)}`);
  const view = name => (overlay ? photo(name, true) : shot(menu, name)); // a tela real, com o jogo atrás
  await view('area');
  if (await team.getAttribute('data-tab') === 'here') await press(menu, 4);
  if (overlay) { await testFullscreen(menu); await testAway(menu); }
  check('LB volta para a equipe', await team.getAttribute('data-tab') === 'party');
  await menu.waitForTimeout(300);
  await view('menu');
  /** O maior intervalo entre dois quadros em 1 segundo: acima de 100 ms, um toque rápido no controle se perde. */
  const slowest = () => menu.evaluate(() => new Promise(done => { let last = performance.now(), worst = 0, count = 0; const end = last + 1000; const tick = now => { worst = Math.max(worst, now - last); last = now; count++; if (now < end) requestAnimationFrame(tick); else done([Math.round(worst), count]); }; requestAnimationFrame(tick); }));
  await press(menu, 14);
  if (await team.locator('.card').count() > 0) await press(menu, 0);
  check('ficha de quem está na equipe', await menu.getByTestId('mon-details').isVisible() || await team.locator('.card').count() === 0);
  await press(menu, 15);
  const active = () => menu.evaluate(() => document.querySelector('.menu [data-item].is-active')?.dataset.item);
  const go = async id => { for (let step = 0; step < 12; step++) { if (await active() === id) return true; await press(menu, 13); } return false; };
  const disabled = async id => await menu.locator(`[data-item="${id}"]`).getAttribute('aria-disabled') === 'true';
  for (const [id, screen] of [['bag', 'bag'], ['boxes', 'boxes'], ['dex', 'dex']]) {
    if (await disabled(id)) { console.log(`--    ${id} indisponível (sem jogo salvo?)`); continue; }
    check(`controle chega em ${id}`, await go(id));
    await press(menu, 0);
    check(`${id} abre`, await until(() => menu.getByTestId(screen).isVisible(), 3000));
    await menu.waitForTimeout(900);
    await view(id);
    if (overlay) check(`${id} com o jogo parado`, await menuShown());
    const [worst, frames] = await slowest();
    check(`${id} sem travar`, worst < 100, `${frames} quadros em 1 s, pior intervalo ${worst} ms`);
    await press(menu, 1);
    check(`B volta de ${id} ao mesmo item`, await active() === id);
  }
  if (overlay) {
    const click = async (...ids) => { for (const id of ids) { await menu.locator(`[data-item="${id}"]`).click(); await menu.waitForTimeout(200); } };
    const reopenMenu = async () => { await page.waitForTimeout(900); return escapeToMenu(); };
    await click('save-state');
    check('estado salvo, com aviso', await until(async () => (await menu.locator('.overlay-busy').innerText({ timeout: 100 }).catch(() => '')) === 'Estado salvo.', 9000));
    check('volta ao jogo sozinho', await until(async () => !await menuShown(), 5000) && await until(gameInFront, 3000));
    photo('salvo');
    check('menu abre depois de salvar', await reopenMenu());
    await view('menu2');
    {
      const gba = (await menu.evaluate(() => window.overlay.info())).engine === 'gba';
      const option = changed ?? (gba ? 'lcd' : 'smooth');
      await click('settings');
      for (let step = 0; step < 5 && await menu.locator(`[data-item="${option}"]`).count() === 0; step++) await press(menu, 5);
      await menu.locator(`[data-item="${option}"]`).click();
      await view('mudanca');
      for (const name of ['pagina1', 'pagina2', 'pagina3']) { await press(menu, 5); await menu.waitForTimeout(250); await view(name); }
      if (!title) {
        while (await menu.locator('[data-item="l"]').count() === 0) await press(menu, 5);
        if (await menu.locator('[data-item="editing"] b').innerText() !== 'Teclado') await click('editing');
        await click('l');
        await menu.keyboard.press('KeyT');
        check('tecla trocada', await until(async () => await menu.locator('[data-item="l"] b').innerText() === 'T', 2000));
        await click('l');
        await menu.keyboard.press('F11');
        check('tecla do menu recusada', await until(async () => /já é usado/.test(await menu.locator('.menu').innerText()), 2000) && await menu.locator('[data-item="l"] b').innerText() === 'T');
        await view('botoes');
      }
      await press(menu, 1); // das opções às categorias
      await press(menu, 1);
      await click('resume');
      check('jogo reabre com a mudança', await until(async () => !await menuShown(), 22_000) && await until(gameInFront, 5000) && running() === 1);
      const controls = path.join(...(gba ? [app, engine, 'pokemon-ds-wide', 'settings.cfg'] : [saves, 'ssrecomp.cfg']));
      if (!title) check('tecla trocada continua depois de reabrir', /^map_key_l=23$/m.test(fs.readFileSync(controls, 'utf8')));
      await page.waitForTimeout(6000); // no GBA, um ponto da abertura faz o jogo recomeçar
      photo('reaberto');
      check('menu abre depois de reabrir', await reopenMenu());
    }
  }
  check('controle chega em fechar', await go('quit'));
  await press(menu, 0);
  await press(menu, 13);
  if (await active() !== 'confirm-quit') await menu.locator('[data-item=confirm-quit]').hover();
  await press(menu, 0).catch(() => {}); // a janela do jogo pode fechar antes de o botão ser solto
  check('jogo fecha e o launcher volta', await until(async () => await launcherShown() && await electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length === 1), 15_000));
  if (overlay) check('nenhum jogo ficou aberto', await until(() => running() === 0, 5000));
  await page.waitForTimeout(700);
  check('Quick Resume oferecido', /continuar/i.test(await page.locator('.play-button').innerText()));
} catch (error) {
  if (error) check('teste completo', false, error.message.split('\n')[0]);
}
check('sem erros internos', errors.length === 0, errors.join(' | '));
await electron.evaluate(({ app: instance }) => instance.exit(0)).catch(() => {});
process.exit(failed ? 1 : 0);
