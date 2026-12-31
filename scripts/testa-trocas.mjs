// Teste real das trocas: dois launchers com pastas limpas trocam Pokémon criados na hora, pela internet.
//   node scripts/testa-trocas.mjs <pasta vazia ou inexistente>     (precisa de npm run build antes)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const place = path.resolve(process.argv[2] ?? '');
if (!process.argv[2] || (fs.existsSync(place) && fs.readdirSync(place).length > 0)) { console.error('Informe uma pasta vazia ou inexistente.'); process.exit(1); }
const require = createRequire(import.meta.url);
const { _electron } = require('playwright');
const { editPokemon, keepPokemon } = require('../electron/trainers.cjs');

async function open(name, mons) {
  const app = path.join(place, name);
  for (const item of ['dist', 'electron', 'src/data', 'package.json', 'tools/savetool']) fs.cpSync(path.join(root, item), path.join(app, item), { recursive: true });
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(app, 'node_modules'), 'junction');
  fs.mkdirSync(path.join(app, 'saves'));
  for (const [index, [species, level]] of mons.entries()) {
    const at = { paths: { savesDir: path.join(app, 'saves') }, language: 'pt-BR', gameId: 'launcher', box: 0, index, species: 0, madeFor: 'sword' };
    const made = await editPokemon(app, { ...at, changes: [{ op: 'species', value: species }, { op: 'level', value: level }] });
    const kept = await keepPokemon(app, { ...at, draft: made.draft });
    if (!made.ok) console.log(made);
    if (!kept.ok) throw new Error(`não criei o Pokémon: ${kept.error}`);
  }
  const electron = await _electron.launch({ executablePath: require('electron'), args: ['--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion', app, `--user-data-dir=${path.join(place, `perfil-${name}`)}`], cwd: app });
  const page = await electron.firstWindow();
  page.on('console', message => { if (message.type() === 'error') console.log(`[${name}]`, message.text()); });
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.evaluate(() => { localStorage.setItem('pokemon-collection.visual.v1', JSON.stringify({ schemaVersion: 1, selection: { groupId: 'rel-emerald', versions: {} }, preferences: { reducedMotion: true, skipIntro: true } })); });
  await page.reload();
  await page.getByTestId('start-screen').waitFor();
  await page.keyboard.press('Enter');
  await page.getByRole('tab', { name: 'Trocas' }).click();
  await page.getByRole('button', { name: 'Conectar' }).click();
  await page.getByTestId('name-entry').waitFor();
  await page.keyboard.type(name);
  await page.keyboard.press('Enter');
  await page.getByText('Conectado', { exact: true }).waitFor({ timeout: 20_000 });
  return { electron, page, name, shot: file => page.screenshot({ path: path.join(place, `${file}.png`) }), stored: () => page.evaluate(savesDir => window.launcher.boxes({ paths: { savesDir }, language: 'pt-BR', gameId: 'launcher' }).then(({ boxes }) => boxes.flatMap(box => box.mons.map(mon => mon.species)).sort((a, b) => a - b)), path.join(app, 'saves')) };
}
const same = (got, wanted, label) => { const ok = JSON.stringify(got) === JSON.stringify(wanted); console.log(ok ? 'certo ' : 'ERRADO', label, JSON.stringify(got)); if (!ok) process.exitCode = 1; };
const pick = async ({ page }, name) => { await page.getByTestId('trade').getByRole('button', { name }).click(); };

const [ana, beto] = await Promise.all([open('Ana', [[64, 30], [10, 5]]), open('Beto', [[93, 31], [52, 14], [132, 20]])]);
try {
  await Promise.all([ana, beto].map(one => one.page.waitForTimeout(1500)));
  const code = await beto.page.getByTestId('trade-code').innerText();
  await ana.page.getByRole('button', { name: 'Digitar o código de um amigo' }).click();
  await ana.page.keyboard.type(code);
  await ana.shot('1-codigo');
  await ana.page.keyboard.press('Enter');
  await beto.page.getByRole('button', { name: 'Aceitar' }).waitFor({ timeout: 15_000 });
  await beto.shot('2-convite');
  await beto.page.getByRole('button', { name: 'Aceitar' }).click();
  for (const [who, mon] of [[ana, 'Kadabra'], [beto, 'Haunter']]) {
    await who.page.getByRole('button', { name: 'Escolher um Pokémon' }).click();
    if (who === ana) await who.shot('3-escolher');
    await pick(who, new RegExp(mon));
  }
  await ana.page.getByRole('button', { name: 'Confirmar a troca' }).and(ana.page.locator(':enabled')).click();
  await beto.page.getByText('Ana já confirmou').waitFor();
  await beto.shot('4-sala');
  await beto.page.getByRole('button', { name: 'Confirmar a troca' }).click();
  await Promise.all([ana, beto].map(one => one.page.getByText('chegou!').waitFor({ timeout: 20_000 })));
  await ana.shot('5-trocado');
  same(await ana.stored(), [10, 93], 'troca com amigo, Ana'); same(await beto.stored(), [52, 64, 132], 'troca com amigo, Beto');
  await ana.page.getByRole('button', { name: 'Sair da sala' }).click();

  for (const [who, mon] of [[ana, 'Caterpie'], [beto, 'Meowth']]) {
    await who.page.getByRole('button', { name: /^Troca surpresa/ }).click();
    await who.page.getByRole('button', { name: 'Escolher quem enviar' }).click();
    await pick(who, new RegExp(mon));
    await who.page.getByTestId('ask').getByRole('button', { name: 'Enviar' }).click();
    if (who === ana) { await who.page.getByText('Procurando alguém').waitFor(); await who.shot('6-surpresa'); await who.page.getByRole('tab', { name: 'Jogos' }).click(); }
  }
  await ana.page.getByTestId('trade-note').waitFor({ timeout: 25_000 });
  await ana.shot('7-aviso');
  await beto.page.getByText('chegou!').waitFor({ timeout: 20_000 });
  same(await ana.stored(), [52, 93], 'surpresa, Ana'); same(await beto.stored(), [10, 64, 132], 'surpresa, Beto');

  await ana.page.getByRole('tab', { name: 'Trocas' }).click();
  for (const who of [ana, beto]) await who.page.getByRole('button', { name: /^GTS/ }).click();
  await ana.page.getByRole('button', { name: 'Pedir um Pokémon' }).click();
  await ana.page.getByRole('button', { name: /Qual Pokémon/ }).click();
  await ana.page.keyboard.type('ditto');
  await ana.shot('8-especie');
  await ana.page.keyboard.press('Enter');
  await ana.page.getByRole('button', { name: 'Escolher o que oferecer' }).click();
  await pick(ana, /Haunter/);
  await ana.page.getByText('Pedido publicado').waitFor();
  await ana.shot('9-meus-pedidos');
  const offer = beto.page.getByRole('button', { name: /Haunter.*Ditto/ });
  await offer.waitFor({ timeout: 15_000 });
  await beto.shot('10-pedidos');
  await offer.click();
  await pick(beto, /Ditto/);
  await beto.shot('11-atender');
  await beto.page.getByTestId('ask').getByRole('button', { name: 'Trocar' }).click();
  await Promise.all([ana, beto].map(one => one.page.getByText('chegou!').waitFor({ timeout: 20_000 })));
  same(await ana.stored(), [52, 132], 'GTS, Ana'); same(await beto.stored(), [10, 64, 93], 'GTS, Beto');
} catch (error) {
  console.error(error);
  await Promise.all([ana.shot('erro-ana'), beto.shot('erro-beto')]);
  process.exitCode = 1;
} finally { await Promise.all([ana.electron.close(), beto.electron.close()]); }
process.exit();
