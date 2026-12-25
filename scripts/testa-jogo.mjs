// Abre um jogo de verdade pelo launcher e confere abertura, tela cheia, menu de pausa e controle.
//   node scripts/testa-jogo.mjs <id do jogo> <pasta de trabalho> [configuração de vídeo a mudar]
// Trabalha numa cópia do launcher, do FullDex e dos saves: nada da pessoa é tocado. A pasta pode ser reaproveitada.
// O jogo ocupa a tela por cerca de 1 minuto. O controle é simulado só nas telas do launcher; dentro do jogo, só o teclado.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire(import.meta.url);
const { TITLES, dumpState } = require('../electron/n3ds.cjs');
const { scanRoms } = require('../electron/roms.cjs');
const [gameId, folder] = process.argv.slice(2);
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
const titles = path.join(root, engine, 'pokemon-ds-wide', '3ds');
if (!fs.existsSync(path.join(app, engine))) fs.cpSync(path.join(root, engine), path.join(app, engine), { recursive: true, filter: file => (path.dirname(file) !== titles || path.basename(file) === 'program') && path.basename(file) !== 'ffmusic' });
const title = TITLES[gameId];
if (title && fs.existsSync(path.join(titles, title)) && !fs.existsSync(path.join(app, engine, 'pokemon-ds-wide', '3ds', title))) fs.cpSync(path.join(titles, title), path.join(app, engine, 'pokemon-ds-wide', '3ds', title), { recursive: true });
fs.rmSync(saves, { recursive: true, force: true });
fs.mkdirSync(saves);
for (const name of fs.readdirSync(path.join(root, 'saves'))) if (/\.sav$|^ssrecomp\.cfg$|^firmware\.bin$|^launcher-resume\.json$/.test(name) || name.startsWith(`${gameId}.sav.state.auto-`)) fs.copyFileSync(path.join(root, 'saves', name), path.join(saves, name));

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
/** Aperta teclas, só se o jogo desta cópia estiver na frente. */
const tap = (keys, pause = 0) => powershell(`${IN_FRONT}if(${inApp}){foreach($k in ${keys.join()}){[void][K]::GetWindowThreadProcessId([K]::GetForegroundWindow(),[ref]$i);$p=Get-Process -Id $i;if(${inApp}){[K]::keybd_event($k,[K]::MapVirtualKey($k,0),0,0);Start-Sleep -Milliseconds 110;[K]::keybd_event($k,[K]::MapVirtualKey($k,0),2,0);Start-Sleep -Milliseconds ${pause}}};'ok'}else{'sem foco: '+$p.ProcessName}`);
const escape = () => tap([27]);
/** Foto da tela inteira, só se o jogo desta cópia (ou o menu por cima dele) estiver na frente. */
const photo = (name, menu = false) => { const file = path.join(work, `${gameId}-${name}.png`); console.log(`foto  ${powershell(`${IN_FRONT}if(${menu ? `$p.Id -eq ${mainPid}` : inApp}){Add-Type -A System.Windows.Forms,System.Drawing;$b=[Windows.Forms.Screen]::PrimaryScreen.Bounds;$m=New-Object Drawing.Bitmap $b.Width,$b.Height;[Drawing.Graphics]::FromImage($m).CopyFromScreen(0,0,0,0,$m.Size);$m.Save('${file.replaceAll("'", "''")}');'${file.replaceAll("'", "''")}'}else{'sem foco: '+$p.ProcessName+' '+$i}`)}`); };
const running = () => Number(powershell(`@(Get-Process|?{${inApp.replaceAll('$p.', '$_.')}}).Count`));

const { _electron } = require('playwright');
const electron = await _electron.launch({ executablePath: require('electron'), args: [app, `--user-data-dir=${path.join(work, `perfil-${Date.now()}`)}`], cwd: app });
const mainPid = await electron.evaluate(() => process.pid);
const page = await electron.firstWindow();
page.setDefaultTimeout(6000);
const errors = [];
const watch = target => target.on('pageerror', error => errors.push(error.message));
watch(page);
electron.process().stderr.on('data', data => { const text = String(data); if (/^\[(launch|menu|3ds|savetool)\]/m.test(text)) errors.push(text.trim().slice(0, 300)); });
/** Controle de Xbox simulado. */
const withPad = target => target.evaluate(() => {
  let pressed = -1;
  Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => [{ index: 0, id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, index) => ({ pressed: index === pressed })) }] });
  document.hasFocus = () => true;
  window.pressPad = button => { pressed = button; };
});
const press = async (target, button) => { await target.evaluate(value => window.pressPad(value), button); await target.waitForTimeout(110); await target.evaluate(() => window.pressPad(-1)); await target.waitForTimeout(140); };
const until = async (test, timeout) => { for (const end = Date.now() + timeout; Date.now() < end; await page.waitForTimeout(150)) if (await test()) return true; return false; };

try {
  await page.waitForLoadState();
  await page.evaluate(([savesDir, groupId, id]) => {
    localStorage.setItem('pokemon-collection.visual.v1', JSON.stringify({ schemaVersion: 1, selection: { groupId, versions: { [groupId]: id } }, preferences: { reducedMotion: true, skipIntro: true } }));
    localStorage.setItem('pokemon-collection.settings.v1', JSON.stringify({ schemaVersion: 1, language: 'pt-BR', graphics: { screenMode: 'fullscreen' }, audio: { effects: false, music: false, volume: 0 }, paths: { romsDir: '', savesDir, emulators: {}, roms: {}, biosDir: '' } }));
    Storage.prototype.setItem = () => {}; // o fechamento da página não pode desfazer o que foi gravado acima
  }, [saves, group.id, gameId]);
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
  await page.waitForTimeout(overlay ? 3000 : 4000);
  const menuShown = () => electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some(item => item.isVisible() && item.webContents.getURL().endsWith('#overlay')));
  if (overlay) {
    check('jogo aberto e na frente', await until(gameInFront, 15_000));
    await page.waitForTimeout(5000);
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
  const escapeToMenu = async () => { escape(); const shown = await until(menuShown, 5000); await page.waitForTimeout(1200); return shown; };
  let here = await area();
  check('RB mostra os Pokémon da área', await team.getAttribute('data-tab') === 'here');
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
    if (!title) { // no 3DS não há configurações que peçam para reabrir
      const option = process.argv[4] ?? ((await menu.evaluate(() => window.overlay.info())).engine === 'gba' ? 'lcd' : 'smooth');
      await click('settings');
      await menu.locator(`[data-item="${option}"]`).click();
      await view('mudanca');
      await press(menu, 1);
      await click('resume');
      check('jogo reabre com a mudança', await until(async () => !await menuShown(), 22_000) && await until(gameInFront, 5000) && running() === 1);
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
  check('jogo fecha e o launcher volta', await until(() => electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length === 1 && !BrowserWindow.getAllWindows()[0].isMinimized()), 15_000));
  if (overlay) check('nenhum jogo ficou aberto', await until(() => running() === 0, 5000));
  await page.waitForTimeout(700);
  check('Quick Resume oferecido', /continuar/i.test(await page.locator('.play-button').innerText()));
} catch (error) {
  check('teste completo', false, error.message.split('\n')[0]);
}
check('sem erros internos', errors.length === 0, errors.join(' | '));
await electron.evaluate(({ app: instance }) => instance.exit(0)).catch(() => {});
process.exit(failed ? 1 : 0);
