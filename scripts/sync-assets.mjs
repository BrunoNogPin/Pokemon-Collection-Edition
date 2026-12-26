import { existsSync } from 'node:fs';
import { copyFile, mkdir, readdir, stat, unlink, utimes } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Prepara as artes de Assets/_standard/ em public/assets/, com o nome que o código usa, em WebP e no tamanho que a tela aproveita.
// Os originais ficam como estão.
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const assetsDir = path.join(root, 'public', 'assets');
await mkdir(assetsDir, { recursive: true });

/** [origem em Assets/_standard, destino em public/assets] */
const assets = [
  // Itens de menu — abertura e Start
  ['itens-menu/developer-logo.png', 'developer.webp'],
  ['itens-menu/pokemon-logo.png', 'pokemon-logo.webp'],
  ['itens-menu/anniversary.png', 'anniversary.webp'],
  ['trainers/red.png', 'start-red.webp'],

  // Logos de versão — Kanto
  ['logo/red-version.png', 'red-version-logo.webp'],
  ['logo/green-version-logo.png', 'green-version-logo.webp'],
  ['logo/blue-version.png', 'blue-version-logo.webp'],
  ['logo/yellow-version.png', 'yellow-version-logo.webp'],

  // Mascotes — Kanto
  ['mascote/charizard.png', 'charizard.webp'],
  ['mascote/venusaur.png', 'venusaur.webp'],
  ['mascote/blastoise.png', 'blastoise.webp'],
  ['mascote/pikachu.png', 'pikachu.webp'],

  // Logos — demais regiões
  ['logo/diamond-logo.png', 'diamond-logo.webp'],
  ['logo/pearl-logo.png', 'pearl-logo.webp'],
  ['logo/brilliant-diamond-logo.png', 'brilliant-diamond-logo.webp'],
  ['logo/shining-pearl-logo.png', 'shining-pearl-logo.webp'],
  ['logo/black-logo.webp', 'black-logo.webp'],
  ['logo/white-logo.webp', 'white-logo.webp'],
  ['logo/black2-logo.png', 'black2-logo.webp'],
  ['logo/white2-logo.png', 'white2-logo.webp'],
  ['logo/x-logo.png', 'x-logo.webp'],
  ['logo/y-logo.png', 'y-logo.webp'],
  ['logo/sword-logo.png', 'sword-logo.webp'],
  ['logo/shield-logo.png', 'shield-logo.webp'],
  ['logo/sun-logo.webp', 'sun-logo.webp'],
  ['logo/moon-logo.webp', 'moon-logo.webp'],
  ['logo/pokemon-ultra-sun-logo.png', 'ultra-sun-logo.webp'],
  ['logo/pokemon-ultra-moon-logo.png', 'ultra-moon-logo.webp'],
  ['logo/lets-go-pikachu-logo.webp', 'lets-go-pikachu-logo.webp'],
  ['logo/lets-go-eevee-logo.webp', 'lets-go-eevee-logo.webp'],
  ['logo/legends-arceus-logo.webp', 'legends-arceus-logo.webp'],
  ['logo/scarlet-logo.png', 'scarlet-logo.webp'],
  ['logo/violet-logo.png', 'violet-logo.webp'],

  // Logos — segunda leva
  ['logo/pokemongoldlogo-logo.png', 'gold-logo.webp'],
  ['logo/silverlogo-logo.png', 'silver-logo.webp'],
  ['logo/pokemon-crystal-version-logo-logo.png', 'crystal-logo.webp'],
  ['logo/pokemon-ruby-logo.png', 'ruby-logo.webp'],
  ['logo/pokemon-sapphire-version-logo-logo.png', 'sapphire-logo.webp'],
  ['logo/pokemon-firered-logo.png', 'firered-logo.webp'],
  ['logo/pokemon-leafgreen-logo.png', 'leafgreen-logo.webp'],
  ['logo/pokemon-emerald-logo.png', 'emerald-logo.webp'],
  ['logo/pokemon-platinum-logo.png', 'platinum-logo.webp'],
  ['logo/pokemon-heart-gold-logo-logo.png', 'heartgold-logo.webp'],
  ['logo/hgss-logo-ss-us-logo.png', 'soulsilver-logo.webp'],
  ['logo/pokemon-omega-ruby-logo.png', 'omega-ruby-logo.webp'],
  ['logo/pokemon-alpha-sapphire-logo.png', 'alpha-sapphire-logo.webp'],

  // Mascotes — demais regiões
  ['mascote/ho-oh.png', 'ho-oh.webp'],
  ['mascote/lugia.png', 'lugia.webp'],
  ['mascote/suicune.png', 'suicune.webp'],
  ['mascote/groudon.png', 'groudon.webp'],
  ['mascote/kyogre.png', 'kyogre.webp'],
  ['mascote/groudon-primal.png', 'groudon-primal.webp'],
  ['mascote/kyogre-primal.png', 'kyogre-primal.webp'],
  ['mascote/rayquaza.png', 'rayquaza.webp'],
  ['mascote/dialga.png', 'dialga.webp'],
  ['mascote/dialga-bd.png', 'dialga-bd.webp'],
  ['mascote/palkia.png', 'palkia.webp'],
  ['mascote/palkia-sp.png', 'palkia-sp.webp'],
  ['mascote/giratina.png', 'giratina.webp'],
  ['mascote/reshiram.png', 'reshiram.webp'],
  ['mascote/zekrom.png', 'zekrom.webp'],
  ['mascote/kyurem-black.png', 'kyurem-black.webp'],
  ['mascote/kyurem-white.png', 'kyurem-white.webp'],
  ['mascote/xerneas.png', 'xerneas.webp'],
  ['mascote/yveltal.png', 'yveltal.webp'],
  ['mascote/solgaleo.png', 'solgaleo.webp'],
  ['mascote/lunala.png', 'lunala.webp'],
  ['mascote/necrozma-sun.png', 'necrozma-sun.webp'],
  ['mascote/necrozma-moon.png', 'necrozma-moon.webp'],
  ['mascote/eevee.png', 'eevee.webp'],
  ['mascote/pikachu-letsgo.png', 'pikachu-letsgo.webp'],
  ['mascote/zacian.png', 'zacian.webp'],
  ['mascote/zamazenta.png', 'zamazenta.webp'],
  // Apesar do nome, é o mascote Arceus (o standardize dá "-logo" a tudo que tem "pokemon" no nome).
  ['mascote/pokemon-arceus-logo.png', 'arceus.webp'],
  ['mascote/koraidon.png', 'koraidon.webp'],
  ['mascote/miraidon.png', 'miraidon.webp'],
  ['mascote/zygarde.png', 'zygarde.webp'],
  ['logo/pokemon-legends-za-logo.png', 'legends-za-logo.webp'],
  // FireRed e LeafGreen
  ['mascote/charizard-firered.png', 'charizard-firered.webp'],
  ['mascote/venusaur-leafgreen.png', 'venusaur-leafgreen.webp'],
  // HeartGold e SoulSilver
  ['mascote/ho-oh-hg.png', 'ho-oh-hg.webp'],
  ['mascote/lugia-ss.png', 'lugia-ss.webp'],

  // Protagonistas do Start (carrossel por geração)
  ['trainers/gold-trainer.png', 'trainer-gold.webp'],
  ['trainers/brendan-trainer.png', 'trainer-brendan.webp'],
  ['trainers/lucas-trainer.png', 'trainer-lucas.webp'],
  ['trainers/hilbert-trainer.png', 'trainer-hilbert.webp'],
  ['trainers/x-trainer-trainer.png', 'trainer-calem.webp'],
  ['trainers/elio-trainer.png', 'trainer-elio.webp'],
  ['trainers/sword-trainer.png', 'trainer-victor.webp'],
  ['trainers/florian-scarlet-trainer.png', 'trainer-florian.webp'],

  // Fundos por região
  ['background/bg-kanto-rgb-frlg.jpg', 'bg-kanto-rgb-frlg.webp'],
  ['background/bg-kanto-lgpe.jpg', 'bg-kanto-lgpe.webp'],
  ['background/bg-johto.jpg', 'bg-johto.webp'],
  ['background/bg-hoenn.jpg', 'bg-hoenn.webp'],
  ['background/bg-sinnoh.jpg', 'bg-sinnoh.webp'],
  ['background/bg-unova.jpg', 'bg-unova.webp'],
  ['background/bg-kalos.jpg', 'bg-kalos.webp'],
  ['background/bg-kalos-za.jpg', 'bg-kalos-za.webp'],
  ['background/bg-alola.jpg', 'bg-alola.webp'],
  ['background/bg-galar.jpg', 'bg-galar.webp'],
  ['background/bg-hisui.jpg', 'bg-hisui.webp'],
  ['background/bg-paldea.jpg', 'bg-paldea.webp'],

  // Mapa-múndi: a pintura e a sombra de cada região ainda não visitada (scripts/build-map-shades.mjs)
  ['mapa/mundo.webp', 'mapa-mundo.webp'],
  ...['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos', 'alola', 'galar', 'paldea'].map(id => [`mapa/sombra-${id}.webp`, `mapa-sombra-${id}.webp`]),
];

/** Maior lado de um Pokémon ou logo: enche uma tela 4K na altura em que aparecem. Os fundos ficam inteiros. */
const MAX_SIDE = 1600;
/** As menores (pixel art, logos simples) não perdem nada; nas outras a diferença não se vê. */
const LOSSLESS_BYTES = 300 * 1024;

async function prepare([source, destination]) {
  // Nos logos, a versão padronizada (scripts/refine-assets.mjs) vale mais que o original.
  const refined = path.join(root, 'Assets', '_standard', 'refinado', source.replace(/\.\w+$/, '.webp'));
  const from = existsSync(refined) ? refined : path.join(root, 'Assets', '_standard', source);
  const to = path.join(assetsDir, destination);
  // A cópia fica com a data da origem: datas iguais, nada a refazer.
  const { atime, mtime, mtimeMs, size } = await stat(from);
  const done = await stat(to).catch(() => null);
  if (done && Math.abs(done.mtimeMs - mtimeMs) < 2) return;
  // Pokémon e treinadores: corta a sobra transparente para todos centralizarem e terem a mesma escala.
  const isArt = /^(mascote|trainers)\//.test(source);
  if (from === refined || (!isArt && from.endsWith('.webp'))) {
    await copyFile(from, to);
    await utimes(to, atime, mtime);
    return;
  }
  const image = isArt ? await trimTransparency(from) : sharp(from);
  const isBackground = source.startsWith('background/');
  if (!isBackground) image.resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true });
  await image.webp(size < LOSSLESS_BYTES && !isBackground ? { lossless: true } : { quality: 90, alphaQuality: 100, smartSubsample: true }).toFile(to);
  await utimes(to, atime, mtime);
}
const queue = [...assets];
await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length > 0) await prepare(queue.shift()); }));

async function trimTransparency(from) {
  const { data, info } = await sharp(from).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let left = info.width, top = info.height, right = -1, bottom = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[(y * info.width + x) * 4 + 3] <= 24) continue; // ignora resíduos quase invisíveis
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
  }
  return right < 0 ? sharp(from) : sharp(from).extract({ left, top, width: right - left + 1, height: bottom - top + 1 });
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

// 9ª geração: o pokesprite não tem; folhas em pixel art cortadas por scripts/cut-icon-sheet.mjs. Sem arte brilhante, vale a comum.
const newest = path.join(root, 'Assets', '_standard', 'icones-gen9');
for (let species = 906; species <= 1025; species++) {
  const regular = path.join(newest, `${species}.png`);
  const shiny = path.join(newest, 'shiny', `${species}.png`);
  await copyFile(regular, path.join(spritesDir, `${species}.png`));
  await copyFile(await stat(shiny).then(() => shiny, () => regular), path.join(spritesDir, 'shiny', `${species}.png`));
}

// Ícones dos itens (mochila), com o nome que domain/items.ts calcula: items/potion.png, items/poke-ball.png.
// Nestas pastas do pacote o arquivo só tem parte do nome ("master", "red"); a pasta completa, no fim ou no começo.
const SUFFIX = new Set(['ball', 'gem', 'plate', 'flute', 'incense', 'shard', 'fossil', 'scarf', 'apricorn', 'memory', 'petal', 'mulch']);
const PREFIX = new Set(['mint', 'exp-candy', 'roto']);
const itemsDir = path.join(root, 'public', 'items');
await mkdir(itemsDir, { recursive: true });
const pack = path.join(root, 'node_modules', 'pokesprite-images', 'items');
const items = new Map(['tm', 'hm'].map(kind => [`${kind}.png`, path.join(pack, kind, 'normal.png')]));
items.set('poke-candy.png', path.join(pack, 'poke-candy', 'yellow.png'));
for (const folder of await readdir(pack, { withFileTypes: true })) {
  if (!folder.isDirectory() || ['tm', 'hm', 'tr', 'poke-candy'].includes(folder.name)) continue;
  for (const file of await readdir(path.join(pack, folder.name))) {
    let name = file;
    if (SUFFIX.has(folder.name) && !file.includes(folder.name)) name = file.replace('.png', `-${folder.name}.png`);
    if (PREFIX.has(folder.name)) name = `${folder.name}-${file}`;
    if (folder.name === 'av-candy') name = file.replace(/^([a-z]+)/, '$1-candy');
    if (folder.name === 'z-crystals') name = file.replace('--bag', '');
    items.set(name, path.join(pack, folder.name, file));
  }
}
// O que o pacote não tem (Scarlet, Violet e Legends: Z-A): figuras da PKHeX em pixel art, por scripts/pixel-icons.mjs.
const extra = path.join(root, 'Assets', '_standard', 'icones-itens');
for (const file of await readdir(extra)) items.set(file, path.join(extra, file));
const present = new Set(await readdir(itemsDir));
await Promise.all([...present].filter(file => !items.has(file)).map(file => unlink(path.join(itemsDir, file))));
await Promise.all([...items].filter(([file, source]) => !present.has(file) || source.startsWith(extra)).map(([file, source]) => copyFile(source, path.join(itemsDir, file))));
