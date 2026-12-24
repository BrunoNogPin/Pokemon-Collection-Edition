import { catalog } from './catalog';

/** Artes fornecidas pelo autor (pasta Assets/) aplicadas por jogo. */
export interface GameArt {
  logo?: string;
  mascot?: string;
  background?: string;
}

/** Logos oficiais por id de jogo. Jogos ausentes caem no título estilizado. */
const logoByGame: Record<string, string> = {
  red: 'assets/red-version-logo.png',
  green: 'assets/green-version-logo.png',
  blue: 'assets/blue-version-logo.png',
  yellow: 'assets/yellow-version-logo.png',
  gold: 'assets/gold-logo.png',
  silver: 'assets/silver-logo.png',
  crystal: 'assets/crystal-logo.png',
  ruby: 'assets/ruby-logo.png',
  sapphire: 'assets/sapphire-logo.png',
  firered: 'assets/firered-logo.png',
  leafgreen: 'assets/leafgreen-logo.png',
  emerald: 'assets/emerald-logo.png',
  diamond: 'assets/diamond-logo.png',
  pearl: 'assets/pearl-logo.png',
  platinum: 'assets/platinum-logo.png',
  heartgold: 'assets/heartgold-logo.png',
  soulsilver: 'assets/soulsilver-logo.png',
  'brilliant-diamond': 'assets/brilliant-diamond-logo.png',
  'shining-pearl': 'assets/shining-pearl-logo.png',
  black: 'assets/black-logo.webp',
  white: 'assets/white-logo.webp',
  black2: 'assets/black2-logo.png',
  white2: 'assets/white2-logo.png',
  x: 'assets/x-logo.png',
  y: 'assets/y-logo.png',
  'omega-ruby': 'assets/omega-ruby-logo.png',
  'alpha-sapphire': 'assets/alpha-sapphire-logo.png',
  sword: 'assets/sword-logo.png',
  shield: 'assets/shield-logo.png',
  sun: 'assets/sun-logo.webp',
  moon: 'assets/moon-logo.webp',
  'ultra-sun': 'assets/ultra-sun-logo.png',
  'ultra-moon': 'assets/ultra-moon-logo.png',
  'lets-go-pikachu': 'assets/lets-go-pikachu-logo.webp',
  'lets-go-eevee': 'assets/lets-go-eevee-logo.webp',
  'legends-arceus': 'assets/legends-arceus-logo.webp',
  scarlet: 'assets/scarlet-logo.png',
  violet: 'assets/violet-logo.png',
  'legends-za': 'assets/legends-za-logo.png',
};

/** Pokémon de capa por jogo (artes disponíveis; reuso canônico em remakes/derivações). */
const mascotByGame: Record<string, string> = {
  red: 'assets/charizard.png',
  green: 'assets/venusaur.png',
  blue: 'assets/blastoise.png',
  yellow: 'assets/pikachu.png',
  gold: 'assets/ho-oh.png',
  silver: 'assets/lugia.png',
  crystal: 'assets/suicune.png',
  ruby: 'assets/groudon.png',
  sapphire: 'assets/kyogre.png',
  firered: 'assets/charizard-firered.png',
  leafgreen: 'assets/venusaur-leafgreen.png',
  emerald: 'assets/rayquaza.png',
  diamond: 'assets/dialga.png',
  pearl: 'assets/palkia.png',
  platinum: 'assets/giratina.png',
  heartgold: 'assets/ho-oh-hg.png',
  soulsilver: 'assets/lugia-ss.png',
  'brilliant-diamond': 'assets/dialga-bd.png',
  'shining-pearl': 'assets/palkia-sp.png',
  black: 'assets/reshiram.png',
  white: 'assets/zekrom.png',
  black2: 'assets/kyurem-black.png',
  white2: 'assets/kyurem-white.png',
  x: 'assets/xerneas.png',
  y: 'assets/yveltal.png',
  'omega-ruby': 'assets/groudon-primal.png',
  'alpha-sapphire': 'assets/kyogre-primal.png',
  sword: 'assets/zacian.png',
  shield: 'assets/zamazenta.png',
  sun: 'assets/solgaleo.png',
  moon: 'assets/lunala.png',
  'ultra-sun': 'assets/necrozma-sun.png',
  'ultra-moon': 'assets/necrozma-moon.png',
  'lets-go-pikachu': 'assets/pikachu-letsgo.png',
  'lets-go-eevee': 'assets/eevee.png',
  'legends-arceus': 'assets/arceus.png',
  scarlet: 'assets/koraidon.png',
  violet: 'assets/miraidon.png',
  'legends-za': 'assets/zygarde.png',
};

/** Fundo de tela por grupo de lançamento (todos os 22 grupos do catálogo). */
const backgroundByGroup: Record<string, string> = {
  'rel-red-green-blue': 'assets/bg-kanto-rgb-frlg.jpg',
  'rel-yellow': 'assets/bg-kanto-rgb-frlg.jpg',
  'rel-firered-leafgreen': 'assets/bg-kanto-rgb-frlg.jpg',
  'rel-lets-go': 'assets/bg-kanto-lgpe.jpg',
  'rel-gold-silver': 'assets/bg-johto.jpg',
  'rel-crystal': 'assets/bg-johto.jpg',
  'rel-heartgold-soulsilver': 'assets/bg-johto.jpg',
  'rel-ruby-sapphire': 'assets/bg-hoenn.jpg',
  'rel-emerald': 'assets/bg-hoenn.jpg',
  'rel-omega-alpha': 'assets/bg-hoenn.jpg',
  'rel-diamond-pearl': 'assets/bg-sinnoh.jpg',
  'rel-platinum': 'assets/bg-sinnoh.jpg',
  'rel-brilliant-shining': 'assets/bg-sinnoh.jpg',
  'rel-black-white': 'assets/bg-unova.jpg',
  'rel-black2-white2': 'assets/bg-unova.jpg',
  'rel-x-y': 'assets/bg-kalos.jpg',
  'rel-legends-za': 'assets/bg-kalos-za.jpg',
  'rel-sun-moon': 'assets/bg-alola.jpg',
  'rel-ultra-sun-moon': 'assets/bg-alola.jpg',
  'rel-sword-shield': 'assets/bg-galar.jpg',
  'rel-legends-arceus': 'assets/bg-hisui.jpg',
  'rel-scarlet-violet': 'assets/bg-paldea.jpg',
};

// Gera o mapa de fundos por jogo a partir do catálogo (fonte da verdade dos grupos).
const backgroundByGame: Record<string, string> = {};
for (const group of catalog) {
  const background = backgroundByGroup[group.id];
  if (!background) continue;
  for (const game of group.games) backgroundByGame[game.id] = background;
}

/** Retorna as artes disponíveis para um jogo; jogos sem arte usam fallbacks visuais. */
export function gameArt(gameId: string): GameArt {
  const logo = logoByGame[gameId];
  const mascot = mascotByGame[gameId];
  const background = backgroundByGame[gameId];
  return {
    ...(logo ? { logo } : {}),
    ...(mascot ? { mascot } : {}),
    ...(background ? { background } : {}),
  };
}
