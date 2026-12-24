/** Nomes que mudaram de um jogo para outro, ou que o pacote de ícones guarda de outro jeito. */
const ALIASES: Record<string, string> = {
  'x-defend': 'x-defense', 'x-special': 'x-sp-atk', 'parlyz-heal': 'paralyze-heal', itemfinder: 'dowsing-machine', 'dowsing-mchn': 'dowsing-machine',
  's-s-ticket': 'ss-ticket', 'exp-all': 'exp-share', thunderstone: 'thunder-stone', nevermeltice: 'never-melt-ice', upgrade: 'up-grade', 'old-amber': 'old-amber-fossil',
  'secret-key': 'secret-key-kanto', bike: 'bicycle', 'silver-feather': 'silver-wing', 'rainbow-feather': 'rainbow-wing',
};

/** Nome do arquivo em public/items para um item do jogo (os nomes vêm sempre em inglês). */
export function itemIcon(name: string): string {
  const plain = name.replace(/ \(.*\)$/, '');
  if (/^(TM|TR)\d/.test(plain)) return 'tm';
  if (/^HM\d/.test(plain)) return 'hm';
  const slug = plain.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase().normalize('NFD').replace(/[^a-z0-9 .-]/g, '')
    .replace(/s\.s\./, 'ss').replace(/\./g, '').trim().replace(/ +/g, '-');
  return ALIASES[slug] ?? slug.replace(/-berry$/, '');
}
