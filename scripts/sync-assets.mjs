import { copyFile, mkdir, readdir, unlink } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// path.join (e não new URL) para preservar nomes com %, é e espaços literalmente.
// Origens podem estar em Assets/ (acervo) ou Assets/_standard/ (saída do standardize).
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const assetsDir = path.join(root, 'public', 'assets');
await mkdir(assetsDir, { recursive: true });

const STD = '_standard';

const assets = [
  // Itens de menu — abertura e Start (padronizados em _standard/itens-menu/ e _standard/trainers/)
  [[STD, 'itens-menu/developer-logo.png'], 'developer.png'],
  [[STD, 'itens-menu/pokemon-logo.png'], 'pokemon-logo.png'],
  [[STD, 'itens-menu/anniversary.png'], 'anniversary.png'],
  [[STD, 'trainers/red.png'], 'start-red.png'],

  // Logos de versão — Kanto (Green Version passou pelo enhance → _standard/)
  [[STD, 'logo/red-version.png'], 'red-version-logo.png'],
  [[STD, 'logo/green-version-logo.png'], 'green-version-logo.png'],
  [[STD, 'logo/blue-version.png'], 'blue-version-logo.png'],
  [[STD, 'logo/yellow-version.png'], 'yellow-version-logo.png'],

  // Mascotes — Kanto (enhance/padronização em _standard/; Blastoise já vinha no padrão)
  [[STD, 'mascote/charizard.png'], 'charizard.png'],
  [[STD, 'mascote/venusaur.png'], 'venusaur.png'],
  [[STD, 'mascote/blastoise.png'], 'blastoise.png'],
  [[STD, 'mascote/pikachu.png'], 'pikachu.png'],

  // Logos — demais regiões (brutos na raiz; Ultra Sun/Moon vieram do enhance)
  [[STD, 'logo/diamond-logo.png'], 'diamond-logo.png'],
  [[STD, 'logo/pearl-logo.png'], 'pearl-logo.png'],
  [[STD, 'logo/brilliant-diamond-logo.png'], 'brilliant-diamond-logo.png'],
  [[STD, 'logo/shining-pearl-logo.png'], 'shining-pearl-logo.png'],
  [[STD, 'logo/black-logo.webp'], 'black-logo.webp'],
  [[STD, 'logo/white-logo.webp'], 'white-logo.webp'],
  [[STD, 'logo/black2-logo.png'], 'black2-logo.png'],
  [[STD, 'logo/white2-logo.png'], 'white2-logo.png'],
  [[STD, 'logo/x-logo.png'], 'x-logo.png'],
  [[STD, 'logo/y-logo.png'], 'y-logo.png'],
  [[STD, 'logo/sword-logo.png'], 'sword-logo.png'],
  [[STD, 'logo/shield-logo.png'], 'shield-logo.png'],
  [[STD, 'logo/sun-logo.webp'], 'sun-logo.webp'],
  [[STD, 'logo/moon-logo.webp'], 'moon-logo.webp'],
  [[STD, 'logo/pokemon-ultra-sun-logo.png'], 'ultra-sun-logo.png'],
  [[STD, 'logo/pokemon-ultra-moon-logo.png'], 'ultra-moon-logo.png'],
  [[STD, 'logo/lets-go-pikachu-logo.webp'], 'lets-go-pikachu-logo.webp'],
  [[STD, 'logo/lets-go-eevee-logo.webp'], 'lets-go-eevee-logo.webp'],
  [[STD, 'logo/legends-arceus-logo.webp'], 'legends-arceus-logo.webp'],
  [[STD, 'logo/scarlet-logo.png'], 'scarlet-logo.png'],
  [[STD, 'logo/violet-logo.png'], 'violet-logo.png'],

  // Logos novos (leva de 18/10 — padronizados em _standard/logo/)
  [[STD, 'logo/pokemongoldlogo-logo.png'], 'gold-logo.png'],
  [[STD, 'logo/silverlogo-logo.png'], 'silver-logo.png'],
  [[STD, 'logo/pokemon-crystal-version-logo-logo.png'], 'crystal-logo.png'],
  [[STD, 'logo/pokemon-ruby-logo.png'], 'ruby-logo.png'],
  [[STD, 'logo/pokemon-sapphire-version-logo-logo.png'], 'sapphire-logo.png'],
  [[STD, 'logo/pokemon-firered-logo.png'], 'firered-logo.png'],
  [[STD, 'logo/pokemon-leafgreen-logo.png'], 'leafgreen-logo.png'],
  [[STD, 'logo/pokemon-emerald-logo.png'], 'emerald-logo.png'],
  [[STD, 'logo/pokemon-platinum-logo.png'], 'platinum-logo.png'],
  [[STD, 'logo/pokemon-heart-gold-logo-logo.png'], 'heartgold-logo.png'],
  [[STD, 'logo/hgss-logo-ss-us-logo.png'], 'soulsilver-logo.png'],
  [[STD, 'logo/pokemon-omega-ruby-logo.png'], 'omega-ruby-logo.png'],
  [[STD, 'logo/pokemon-alpha-sapphire-logo.png'], 'alpha-sapphire-logo.png'],

  // Mascotes novos (leva de 18/10 — padronizados em _standard/mascote/)
  [[STD, 'mascote/ho-oh.png'], 'ho-oh.png'],
  [[STD, 'mascote/lugia.png'], 'lugia.png'],
  [[STD, 'mascote/suicune.png'], 'suicune.png'],
  [[STD, 'mascote/groudon.png'], 'groudon.png'],
  [[STD, 'mascote/kyogre.png'], 'kyogre.png'],
  [[STD, 'mascote/groudon-primal.png'], 'groudon-primal.png'],
  [[STD, 'mascote/kyogre-primal.png'], 'kyogre-primal.png'],
  [[STD, 'mascote/rayquaza.png'], 'rayquaza.png'],
  [[STD, 'mascote/dialga.png'], 'dialga.png'],
  [[STD, 'mascote/dialga-bd.png'], 'dialga-bd.png'],
  [[STD, 'mascote/palkia.png'], 'palkia.png'],
  [[STD, 'mascote/palkia-sp.png'], 'palkia-sp.png'],
  [[STD, 'mascote/giratina.png'], 'giratina.png'],
  [[STD, 'mascote/reshiram.png'], 'reshiram.png'],
  [[STD, 'mascote/zekrom.png'], 'zekrom.png'],
  [[STD, 'mascote/kyurem-black.png'], 'kyurem-black.png'],
  [[STD, 'mascote/kyurem-white.png'], 'kyurem-white.png'],
  [[STD, 'mascote/xerneas.png'], 'xerneas.png'],
  [[STD, 'mascote/yveltal.png'], 'yveltal.png'],
  [[STD, 'mascote/solgaleo.png'], 'solgaleo.png'],
  [[STD, 'mascote/lunala.png'], 'lunala.png'],
  [[STD, 'mascote/necrozma-sun.png'], 'necrozma-sun.png'],
  [[STD, 'mascote/necrozma-moon.png'], 'necrozma-moon.png'],
  [[STD, 'mascote/eevee.png'], 'eevee.png'],
  [[STD, 'mascote/pikachu-letsgo.png'], 'pikachu-letsgo.png'],
  [[STD, 'mascote/zacian.png'], 'zacian.png'],
  [[STD, 'mascote/zamazenta.png'], 'zamazenta.png'],
  // Nota: pokemon-arceus-logo-logo.png é o mascote Arceus (nome vem do classify por conter "pokemon_").
  [[STD, 'mascote/pokemon-arceus-logo.png'], 'arceus.png'],
  [[STD, 'mascote/koraidon.png'], 'koraidon.png'],
  [[STD, 'mascote/miraidon.png'], 'miraidon.png'],
  [[STD, 'mascote/zygarde.png'], 'zygarde.png'],
  [[STD, 'logo/pokemon-legends-za-logo.png'], 'legends-za-logo.png'],
  // FRLG com artes dedicadas (leva 18/10b)
  [[STD, 'mascote/charizard-firered.png'], 'charizard-firered.png'],
  [[STD, 'mascote/venusaur-leafgreen.png'], 'venusaur-leafgreen.png'],
  // HGSS com artes próprias (leva 18/10b)
  [[STD, 'mascote/ho-oh-hg.png'], 'ho-oh-hg.png'],
  [[STD, 'mascote/lugia-ss.png'], 'lugia-ss.png'],

  // Protagonistas do Start (carrossel por geração)
  [[STD, 'trainers/gold-trainer.png'], 'trainer-gold.png'],
  [[STD, 'trainers/brendan-trainer.png'], 'trainer-brendan.png'],
  [[STD, 'trainers/lucas-trainer.png'], 'trainer-lucas.png'],
  [[STD, 'trainers/hilbert-trainer.png'], 'trainer-hilbert.png'],
  [[STD, 'trainers/x-trainer-trainer.png'], 'trainer-calem.png'],
  [[STD, 'trainers/elio-trainer.png'], 'trainer-elio.png'],
  [[STD, 'trainers/sword-trainer.png'], 'trainer-victor.png'],
  [[STD, 'trainers/florian-scarlet-trainer.png'], 'trainer-florian.png'],

  // Fundos por região
  [[STD, 'background/bg-kanto-rgb-frlg.jpg'], 'bg-kanto-rgb-frlg.jpg'],
  [[STD, 'background/bg-kanto-lgpe.jpg'], 'bg-kanto-lgpe.jpg'],
  [[STD, 'background/bg-johto.jpg'], 'bg-johto.jpg'],
  [[STD, 'background/bg-hoenn.jpg'], 'bg-hoenn.jpg'],
  [[STD, 'background/bg-sinnoh.jpg'], 'bg-sinnoh.jpg'],
  [[STD, 'background/bg-unova.jpg'], 'bg-unova.jpg'],
  [[STD, 'background/bg-kalos.jpg'], 'bg-kalos.jpg'],
  [[STD, 'background/bg-kalos-za.jpg'], 'bg-kalos-za.jpg'],
  [[STD, 'background/bg-alola.jpg'], 'bg-alola.jpg'],
  [[STD, 'background/bg-galar.jpg'], 'bg-galar.jpg'],
  [[STD, 'background/bg-hisui.jpg'], 'bg-hisui.jpg'],
  [[STD, 'background/bg-paldea.jpg'], 'bg-paldea.jpg'],
];

for (const [source, destination] of assets) {
  const sourcePath = Array.isArray(source)
    ? path.join(root, 'Assets', ...source)
    : path.join(root, 'Assets', source);
  const destinationPath = path.join(assetsDir, destination);
  // Pokémon e treinadores: corta a sobra transparente para todos centralizarem e terem a mesma escala.
  const isCharacter = /^(mascote|trainers)\//.test(Array.isArray(source) ? source[1] : source);
  if (isCharacter) await trimTransparency(sourcePath, destinationPath);
  else await copyFile(sourcePath, destinationPath);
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
