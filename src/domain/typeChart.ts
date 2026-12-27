/** Efeito de cada tipo atacante (linha) sobre cada tipo defensor (coluna), na ordem de TypeBadge: 0, 5 (metade), 1 e 2. */
const NOW = [
  '111115105111111111', '215512502111152125', '121115215112511111', '111555150112111112', '110212512215211111', '152151215211112111',
  '155511155512121125', '011111121111121151', '111112115551512112', '111115212552112511', '111122111255111511', '115522515525111511',
  '112101111125511511', '121211115111151101', '112121115552115211', '111111115111111210', '151111121111121155', '121511115511111221',
].map(row => [...row].map(value => (value === '5' ? 0.5 : Number(value))));
const [POISON, BUG, GHOST, STEEL, FIRE, PSYCHIC, ICE, DARK, FAIRY] = [3, 6, 7, 8, 9, 13, 14, 16, 17];

function effect(attack: number, defense: number, generation: number): number {
  if (generation < 6 && defense === STEEL && (attack === GHOST || attack === DARK)) return 0.5;
  if (generation === 1) {
    if (attack === GHOST && defense === PSYCHIC) return 0;
    if ((attack === BUG && defense === POISON) || (attack === POISON && defense === BUG)) return 2;
    if (attack === ICE && defense === FIRE) return 1;
  }
  return NOW[attack][defense];
}

/** Tipos que já existiam naquela geração. */
const existed = (type: number, generation: number) => (type === FAIRY ? generation >= 6 : type === STEEL || type === DARK ? generation >= 2 : true);

export interface Matchups { weak: { type: number; times: number }[]; resists: { type: number; times: number }[]; immune: number[] }

/** Contra o que um Pokémon destes tipos é fraco, resistente e imune, pelas regras da geração. */
export function matchups(types: readonly number[], generation = 9): Matchups {
  const result: Matchups = { weak: [], resists: [], immune: [] };
  for (let type = 0; type < NOW.length; type += 1) {
    if (!existed(type, generation)) continue;
    const times = types.reduce((total, defense) => total * effect(type, defense, generation), 1);
    if (times === 0) result.immune.push(type);
    else if (times > 1) result.weak.push({ type, times });
    else if (times < 1) result.resists.push({ type, times });
  }
  result.weak.sort((a, b) => b.times - a.times);
  result.resists.sort((a, b) => a.times - b.times);
  return result;
}
