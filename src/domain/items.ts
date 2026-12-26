/** Nomes que mudaram de um jogo para outro, ou que o pacote de ícones guarda de outro jeito. */
const ALIASES: Record<string, string> = {
  'x-defend': 'x-defense', 'x-special': 'x-sp-atk', 'parlyz-heal': 'paralyze-heal', itemfinder: 'dowsing-machine', 'dowsing-mchn': 'dowsing-machine',
  's-s-ticket': 'ss-ticket', 'exp-all': 'exp-share', thunderstone: 'thunder-stone', nevermeltice: 'never-melt-ice', upgrade: 'up-grade', 'old-amber': 'old-amber-fossil',
  'secret-key': 'secret-key-kanto', bike: 'bicycle', 'silver-feather': 'silver-wing', 'rainbow-feather': 'rainbow-wing', 'lunar-feather': 'lunar-wing',
  leek: 'stick', 'mystic-ticket': 'mysticticket', 'aurora-ticket': 'auroraticket', 'max-elixer': 'max-elixir', elixer: 'elixir', 'left-poke-ball': 'poke-ball',
  berry: 'oran', gold: 'sitrus', miracle: 'lum', mystery: 'leppa', psncure: 'pecha', przcure: 'cheri', burnt: 'aspear', bitter: 'persim', mint: 'chesto', ice: 'rawst',
  'pink-bow': 'pink-scarf', 'polkadot-bow': 'pink-scarf', 'contest-costume': 'contest-costume--jacket', 'legendary-clue-1': 'legendary-clue', 'legendary-clue-2': 'legendary-clue',
  'legendary-clue-3': 'legendary-clue', 'fossilized-bird': 'bird-fossil', 'fossilized-fish': 'fish-fossil', 'fossilized-drake': 'drake-fossil', 'fossilized-dino': 'dino-fossil',
  'blu-apricorn': 'blue-apricorn', 'ylw-apricorn': 'yellow-apricorn', 'grn-apricorn': 'green-apricorn', 'wht-apricorn': 'white-apricorn', 'blk-apricorn': 'black-apricorn', 'pnk-apricorn': 'pink-apricorn',
};
/** Menta de cada natureza: a cor vem do atributo que ela aumenta. */
const MINTS: [string, RegExp][] = [
  ['attack', /^(lonely|adamant|naughty|brave)-mint$/], ['defense', /^(bold|impish|lax|relaxed)-mint$/], ['special-attack', /^(modest|mild|rash|quiet)-mint$/],
  ['special-defense', /^(calm|gentle|careful|sassy)-mint$/], ['speed', /^(timid|hasty|jolly|naive)-mint$/], ['neutral', /^serious-mint$/],
];
const STAT_FEATHER = /^(health|muscle|resist|genius|clever|swift|pretty)-feather$/;
const STAT_CANDY = /^(health|mighty|tough|smart|courage|quick)-candy/;
/** Cartas da 2ª geração, sem figura própria. */
const GEN2_MAIL = /^(flower|surf|litebluemail|portraitmail|lovely|eon|morph|bluesky|music|mirage)(-mail)?$/;
/** Figura dos itens que nenhum pacote tem. */
export const NO_ICON = 'loot-sack';

/** Nome do arquivo em public/items para um item do jogo (os nomes vêm sempre em inglês). */
export function itemIcon(name: string): string {
  // Cristais das tocas de Galar: "★And458".
  if (name.startsWith('★')) return 'dynamax-crystal';
  const plain = name.replace(/ [([].*[)\]]$/, '').replace(/\*$/, '');
  if (/^(TM|TR)\d/.test(plain)) return 'tm';
  if (/^HM\d/.test(plain)) return 'hm';
  if (plain === 'Rotom Bike') return `rotom-bike-${name.match(/\d/)?.[0] ?? 1}`;
  const slug = plain.replace(/^Ilima’s /, '').replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase().normalize('NFD').replace(/[^a-z0-9 .-]/g, '')
    .replace(/s\.s\./, 'ss').replace(/\./g, '').trim().replace(/ +/g, '-');
  const mint = MINTS.find(([, natures]) => natures.test(slug));
  if (mint) return `mint-${mint[0]}`;
  if (GEN2_MAIL.test(slug)) return 'air-mail';
  if (slug === 'leaf-letter') return name.includes('GE') ? 'leaf-letter-eevee' : 'leaf-letter-pikachu';
  if (STAT_FEATHER.test(slug)) return slug.replace('feather', 'wing');
  if (slug.endsWith('-candy') && !STAT_CANDY.test(slug) && !/^(rare|dynamax|popping)-/.test(slug)) return 'poke-candy';
  if (/^exp-candy-/.test(slug) || slug.startsWith('roto-')) return slug;
  const short = slug.replace(/-?berry$/, '') || slug;
  return ALIASES[slug] ?? (short === slug ? slug : ALIASES[short] ?? short);
}
