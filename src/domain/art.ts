import { catalog } from './catalog';

/** Artes fornecidas pelo autor (pasta Assets/) aplicadas por jogo. */
export interface GameArt {
  logo?: string;
  mascot?: string;
  background?: string;
}

/** Logos oficiais por id de jogo. Jogos ausentes caem no título estilizado. */
const logoByGame: Record<string, string> = {
  red: 'assets/red-version-logo.webp',
  green: 'assets/green-version-logo.webp',
  blue: 'assets/blue-version-logo.webp',
  yellow: 'assets/yellow-version-logo.webp',
  gold: 'assets/gold-logo.webp',
  silver: 'assets/silver-logo.webp',
  crystal: 'assets/crystal-logo.webp',
  ruby: 'assets/ruby-logo.webp',
  sapphire: 'assets/sapphire-logo.webp',
  firered: 'assets/firered-logo.webp',
  leafgreen: 'assets/leafgreen-logo.webp',
  emerald: 'assets/emerald-logo.webp',
  diamond: 'assets/diamond-logo.webp',
  pearl: 'assets/pearl-logo.webp',
  platinum: 'assets/platinum-logo.webp',
  heartgold: 'assets/heartgold-logo.webp',
  soulsilver: 'assets/soulsilver-logo.webp',
  'brilliant-diamond': 'assets/brilliant-diamond-logo.webp',
  'shining-pearl': 'assets/shining-pearl-logo.webp',
  black: 'assets/black-logo.webp',
  white: 'assets/white-logo.webp',
  black2: 'assets/black2-logo.webp',
  white2: 'assets/white2-logo.webp',
  x: 'assets/x-logo.webp',
  y: 'assets/y-logo.webp',
  'omega-ruby': 'assets/omega-ruby-logo.webp',
  'alpha-sapphire': 'assets/alpha-sapphire-logo.webp',
  sword: 'assets/sword-logo.webp',
  shield: 'assets/shield-logo.webp',
  sun: 'assets/sun-logo.webp',
  moon: 'assets/moon-logo.webp',
  'ultra-sun': 'assets/ultra-sun-logo.webp',
  'ultra-moon': 'assets/ultra-moon-logo.webp',
  'lets-go-pikachu': 'assets/lets-go-pikachu-logo.webp',
  'lets-go-eevee': 'assets/lets-go-eevee-logo.webp',
  'legends-arceus': 'assets/legends-arceus-logo.webp',
  scarlet: 'assets/scarlet-logo.webp',
  violet: 'assets/violet-logo.webp',
  'legends-za': 'assets/legends-za-logo.webp',
};

/** Pokémon de capa por jogo (artes disponíveis; reuso canônico em remakes/derivações). */
const mascotByGame: Record<string, string> = {
  red: 'assets/charizard.webp',
  green: 'assets/venusaur.webp',
  blue: 'assets/blastoise.webp',
  yellow: 'assets/pikachu.webp',
  gold: 'assets/ho-oh.webp',
  silver: 'assets/lugia.webp',
  crystal: 'assets/suicune.webp',
  ruby: 'assets/groudon.webp',
  sapphire: 'assets/kyogre.webp',
  firered: 'assets/charizard-firered.webp',
  leafgreen: 'assets/venusaur-leafgreen.webp',
  emerald: 'assets/rayquaza.webp',
  diamond: 'assets/dialga.webp',
  pearl: 'assets/palkia.webp',
  platinum: 'assets/giratina.webp',
  heartgold: 'assets/ho-oh-hg.webp',
  soulsilver: 'assets/lugia-ss.webp',
  'brilliant-diamond': 'assets/dialga-bd.webp',
  'shining-pearl': 'assets/palkia-sp.webp',
  black: 'assets/reshiram.webp',
  white: 'assets/zekrom.webp',
  black2: 'assets/kyurem-black.webp',
  white2: 'assets/kyurem-white.webp',
  x: 'assets/xerneas.webp',
  y: 'assets/yveltal.webp',
  'omega-ruby': 'assets/groudon-primal.webp',
  'alpha-sapphire': 'assets/kyogre-primal.webp',
  sword: 'assets/zacian.webp',
  shield: 'assets/zamazenta.webp',
  sun: 'assets/solgaleo.webp',
  moon: 'assets/lunala.webp',
  'ultra-sun': 'assets/necrozma-sun.webp',
  'ultra-moon': 'assets/necrozma-moon.webp',
  'lets-go-pikachu': 'assets/pikachu-letsgo.webp',
  'lets-go-eevee': 'assets/eevee.webp',
  'legends-arceus': 'assets/arceus.webp',
  scarlet: 'assets/koraidon.webp',
  violet: 'assets/miraidon.webp',
  'legends-za': 'assets/zygarde.webp',
};

/** Fundo de tela por grupo de lançamento (todos os 22 grupos do catálogo). */
const backgroundByGroup: Record<string, string> = {
  'rel-red-green-blue': 'assets/bg-kanto-rgb-frlg.webp',
  'rel-yellow': 'assets/bg-kanto-rgb-frlg.webp',
  'rel-firered-leafgreen': 'assets/bg-kanto-rgb-frlg.webp',
  'rel-lets-go': 'assets/bg-kanto-lgpe.webp',
  'rel-gold-silver': 'assets/bg-johto.webp',
  'rel-crystal': 'assets/bg-johto.webp',
  'rel-heartgold-soulsilver': 'assets/bg-johto.webp',
  'rel-ruby-sapphire': 'assets/bg-hoenn.webp',
  'rel-emerald': 'assets/bg-hoenn.webp',
  'rel-omega-alpha': 'assets/bg-hoenn.webp',
  'rel-diamond-pearl': 'assets/bg-sinnoh.webp',
  'rel-platinum': 'assets/bg-sinnoh.webp',
  'rel-brilliant-shining': 'assets/bg-sinnoh.webp',
  'rel-black-white': 'assets/bg-unova.webp',
  'rel-black2-white2': 'assets/bg-unova.webp',
  'rel-x-y': 'assets/bg-kalos.webp',
  'rel-legends-za': 'assets/bg-kalos-za.webp',
  'rel-sun-moon': 'assets/bg-alola.webp',
  'rel-ultra-sun-moon': 'assets/bg-alola.webp',
  'rel-sword-shield': 'assets/bg-galar.webp',
  'rel-legends-arceus': 'assets/bg-hisui.webp',
  'rel-scarlet-violet': 'assets/bg-paldea.webp',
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
