import { copyFile, mkdir, readdir, stat, unlink, utimes } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Copia as artes de Assets/_standard/ para public/assets/, com o nome que o código usa.
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const assetsDir = path.join(root, 'public', 'assets');
await mkdir(assetsDir, { recursive: true });

/** [origem em Assets/_standard, destino em public/assets] */
const assets = [
  // Itens de menu — abertura e Start
  ['itens-menu/developer-logo.png', 'developer.png'],
  ['itens-menu/pokemon-logo.png', 'pokemon-logo.png'],
  ['itens-menu/anniversary.png', 'anniversary.png'],
  ['trainers/red.png', 'start-red.png'],

  // Logos de versão — Kanto
  ['logo/red-version.png', 'red-version-logo.png'],
  ['logo/green-version-logo.png', 'green-version-logo.png'],
  ['logo/blue-version.png', 'blue-version-logo.png'],
  ['logo/yellow-version.png', 'yellow-version-logo.png'],

  // Mascotes — Kanto
  ['mascote/charizard.png', 'charizard.png'],
  ['mascote/venusaur.png', 'venusaur.png'],
  ['mascote/blastoise.png', 'blastoise.png'],
  ['mascote/pikachu.png', 'pikachu.png'],

  // Logos — demais regiões
  ['logo/diamond-logo.png', 'diamond-logo.png'],
  ['logo/pearl-logo.png', 'pearl-logo.png'],
  ['logo/brilliant-diamond-logo.png', 'brilliant-diamond-logo.png'],
  ['logo/shining-pearl-logo.png', 'shining-pearl-logo.png'],
  ['logo/black-logo.webp', 'black-logo.webp'],
  ['logo/white-logo.webp', 'white-logo.webp'],
  ['logo/black2-logo.png', 'black2-logo.png'],
  ['logo/white2-logo.png', 'white2-logo.png'],
  ['logo/x-logo.png', 'x-logo.png'],
  ['logo/y-logo.png', 'y-logo.png'],
  ['logo/sword-logo.png', 'sword-logo.png'],
  ['logo/shield-logo.png', 'shield-logo.png'],
  ['logo/sun-logo.webp', 'sun-logo.webp'],
  ['logo/moon-logo.webp', 'moon-logo.webp'],
  ['logo/pokemon-ultra-sun-logo.png', 'ultra-sun-logo.png'],
  ['logo/pokemon-ultra-moon-logo.png', 'ultra-moon-logo.png'],
  ['logo/lets-go-pikachu-logo.webp', 'lets-go-pikachu-logo.webp'],
  ['logo/lets-go-eevee-logo.webp', 'lets-go-eevee-logo.webp'],
  ['logo/legends-arceus-logo.webp', 'legends-arceus-logo.webp'],
  ['logo/scarlet-logo.png', 'scarlet-logo.png'],
  ['logo/violet-logo.png', 'violet-logo.png'],

  // Logos — segunda leva
  ['logo/pokemongoldlogo-logo.png', 'gold-logo.png'],
  ['logo/silverlogo-logo.png', 'silver-logo.png'],
  ['logo/pokemon-crystal-version-logo-logo.png', 'crystal-logo.png'],
  ['logo/pokemon-ruby-logo.png', 'ruby-logo.png'],
  ['logo/pokemon-sapphire-version-logo-logo.png', 'sapphire-logo.png'],
  ['logo/pokemon-firered-logo.png', 'firered-logo.png'],
  ['logo/pokemon-leafgreen-logo.png', 'leafgreen-logo.png'],
  ['logo/pokemon-emerald-logo.png', 'emerald-logo.png'],
  ['logo/pokemon-platinum-logo.png', 'platinum-logo.png'],
  ['logo/pokemon-heart-gold-logo-logo.png', 'heartgold-logo.png'],
  ['logo/hgss-logo-ss-us-logo.png', 'soulsilver-logo.png'],
  ['logo/pokemon-omega-ruby-logo.png', 'omega-ruby-logo.png'],
  ['logo/pokemon-alpha-sapphire-logo.png', 'alpha-sapphire-logo.png'],

  // Mascotes — demais regiões
  ['mascote/ho-oh.png', 'ho-oh.png'],
  ['mascote/lugia.png', 'lugia.png'],
  ['mascote/suicune.png', 'suicune.png'],
  ['mascote/groudon.png', 'groudon.png'],
  ['mascote/kyogre.png', 'kyogre.png'],
  ['mascote/groudon-primal.png', 'groudon-primal.png'],
  ['mascote/kyogre-primal.png', 'kyogre-primal.png'],
  ['mascote/rayquaza.png', 'rayquaza.png'],
  ['mascote/dialga.png', 'dialga.png'],
  ['mascote/dialga-bd.png', 'dialga-bd.png'],
  ['mascote/palkia.png', 'palkia.png'],
  ['mascote/palkia-sp.png', 'palkia-sp.png'],
  ['mascote/giratina.png', 'giratina.png'],
  ['mascote/reshiram.png', 'reshiram.png'],
  ['mascote/zekrom.png', 'zekrom.png'],
  ['mascote/kyurem-black.png', 'kyurem-black.png'],
  ['mascote/kyurem-white.png', 'kyurem-white.png'],
  ['mascote/xerneas.png', 'xerneas.png'],
  ['mascote/yveltal.png', 'yveltal.png'],
  ['mascote/solgaleo.png', 'solgaleo.png'],
  ['mascote/lunala.png', 'lunala.png'],
  ['mascote/necrozma-sun.png', 'necrozma-sun.png'],
  ['mascote/necrozma-moon.png', 'necrozma-moon.png'],
  ['mascote/eevee.png', 'eevee.png'],
  ['mascote/pikachu-letsgo.png', 'pikachu-letsgo.png'],
  ['mascote/zacian.png', 'zacian.png'],
  ['mascote/zamazenta.png', 'zamazenta.png'],
  // Apesar do nome, é o mascote Arceus (o standardize dá "-logo" a tudo que tem "pokemon" no nome).
  ['mascote/pokemon-arceus-logo.png', 'arceus.png'],
  ['mascote/koraidon.png', 'koraidon.png'],
  ['mascote/miraidon.png', 'miraidon.png'],
  ['mascote/zygarde.png', 'zygarde.png'],
  ['logo/pokemon-legends-za-logo.png', 'legends-za-logo.png'],
  // FireRed e LeafGreen
  ['mascote/charizard-firered.png', 'charizard-firered.png'],
  ['mascote/venusaur-leafgreen.png', 'venusaur-leafgreen.png'],
  // HeartGold e SoulSilver
  ['mascote/ho-oh-hg.png', 'ho-oh-hg.png'],
  ['mascote/lugia-ss.png', 'lugia-ss.png'],

  // Protagonistas do Start (carrossel por geração)
  ['trainers/gold-trainer.png', 'trainer-gold.png'],
  ['trainers/brendan-trainer.png', 'trainer-brendan.png'],
  ['trainers/lucas-trainer.png', 'trainer-lucas.png'],
  ['trainers/hilbert-trainer.png', 'trainer-hilbert.png'],
  ['trainers/x-trainer-trainer.png', 'trainer-calem.png'],
  ['trainers/elio-trainer.png', 'trainer-elio.png'],
  ['trainers/sword-trainer.png', 'trainer-victor.png'],
  ['trainers/florian-scarlet-trainer.png', 'trainer-florian.png'],

  // Fundos por região
  ['background/bg-kanto-rgb-frlg.jpg', 'bg-kanto-rgb-frlg.jpg'],
  ['background/bg-kanto-lgpe.jpg', 'bg-kanto-lgpe.jpg'],
  ['background/bg-johto.jpg', 'bg-johto.jpg'],
  ['background/bg-hoenn.jpg', 'bg-hoenn.jpg'],
  ['background/bg-sinnoh.jpg', 'bg-sinnoh.jpg'],
  ['background/bg-unova.jpg', 'bg-unova.jpg'],
  ['background/bg-kalos.jpg', 'bg-kalos.jpg'],
  ['background/bg-kalos-za.jpg', 'bg-kalos-za.jpg'],
  ['background/bg-alola.jpg', 'bg-alola.jpg'],
  ['background/bg-galar.jpg', 'bg-galar.jpg'],
  ['background/bg-hisui.jpg', 'bg-hisui.jpg'],
  ['background/bg-paldea.jpg', 'bg-paldea.jpg'],
];

for (const [source, destination] of assets) {
  const from = path.join(root, 'Assets', '_standard', source);
  const to = path.join(assetsDir, destination);
  // A cópia fica com a data da origem: datas iguais, nada a refazer.
  const { atime, mtime, mtimeMs } = await stat(from);
  const done = await stat(to).catch(() => null);
  if (done && Math.abs(done.mtimeMs - mtimeMs) < 2) continue;
  // Pokémon e treinadores: corta a sobra transparente para todos centralizarem e terem a mesma escala.
  if (/^(mascote|trainers)\//.test(source)) await trimTransparency(from, to);
  else await copyFile(from, to);
  await utimes(to, atime, mtime);
}

async function trimTransparency(from, to) {
  const { data, info } = await sharp(from).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let left = info.width, top = info.height, right = -1, bottom = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[(y * info.width + x) * 4 + 3] <= 24) continue; // ignora resíduos quase invisíveis
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) return copyFile(from, to);
  await sharp(from).extract({ left, top, width: right - left + 1, height: bottom - top + 1 }).png().toFile(to);
}

// Remove destinos obsoletos de listagens anteriores para não acumular órfãos.
const expected = new Set(assets.map(([, destination]) => destination));
for (const file of await readdir(assetsDir)) {
  if (!expected.has(file)) await unlink(path.join(assetsDir, file));
}

console.log(`Assets locais sincronizados em ${assetsDir} (${assets.length} arquivos).`);

// Ícones dos Pokémon (card do treinador e Bank), pelo número da Pokédex: sprites/25.png, sprites/shiny/25.png.
const spritesDir = path.join(root, 'public', 'sprites');
const icons = path.join(root, 'node_modules', 'pokesprite-images', 'pokemon-gen8');
await mkdir(path.join(spritesDir, 'shiny'), { recursive: true });
if ((await readdir(spritesDir)).length < 800) {
  const species = createRequire(import.meta.url)('pokesprite-images/data/pokemon.json');
  for (const { idx, slug } of Object.values(species)) {
    await copyFile(path.join(icons, 'regular', `${slug.eng}.png`), path.join(spritesDir, `${Number(idx)}.png`));
    await copyFile(path.join(icons, 'shiny', `${slug.eng}.png`), path.join(spritesDir, 'shiny', `${Number(idx)}.png`));
  }
  await copyFile(path.join(icons, 'egg.png'), path.join(spritesDir, 'egg.png'));
  await copyFile(path.join(icons, 'unknown.png'), path.join(spritesDir, 'unknown.png'));
}

// 9ª geração: o pokesprite não tem; feitos das artes da PKHeX. Sem arte brilhante, vale a comum.
const newest = path.join(root, 'Assets', '_standard', 'icones-gen9');
for (let species = 906; species <= 1025; species++) {
  const regular = path.join(newest, `${species}.png`);
  const shiny = path.join(newest, 'shiny', `${species}.png`);
  await copyFile(regular, path.join(spritesDir, `${species}.png`));
  await copyFile(await stat(shiny).then(() => shiny, () => regular), path.join(spritesDir, 'shiny', `${species}.png`));
}

// Ícones dos itens (mochila), com o nome que domain/items.ts calcula: items/potion.png, items/poke-ball.png.
const SHORT_NAMES = new Set(['ball', 'gem', 'plate', 'flute', 'incense', 'shard', 'fossil']);
const itemsDir = path.join(root, 'public', 'items');
await mkdir(itemsDir, { recursive: true });
if ((await readdir(itemsDir)).length < 800) {
  const source = path.join(root, 'node_modules', 'pokesprite-images', 'items');
  for (const folder of await readdir(source, { withFileTypes: true })) {
    if (!folder.isDirectory()) continue;
    for (const file of await readdir(path.join(source, folder.name))) {
      // Nestas pastas o arquivo só tem a primeira parte do nome ("master", "draco").
      const name = SHORT_NAMES.has(folder.name) && !file.includes(folder.name) ? file.replace('.png', `-${folder.name}.png`) : file;
      if (folder.name !== 'tm' && folder.name !== 'hm') await copyFile(path.join(source, folder.name, file), path.join(itemsDir, name));
    }
  }
  for (const kind of ['tm', 'hm']) await copyFile(path.join(source, kind, 'normal.png'), path.join(itemsDir, `${kind}.png`));
}
