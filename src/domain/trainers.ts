/** Protagonistas da abertura, por geração. */
export interface StarterTrainer {
  id: string;
  name: string;
  generation: number;
  games: string;
  art: string;
  /** Região dele, atrás de toda a abertura. */
  scene: string;
  /** Altura na tela, em centésimos dela: ajustada para todos parecerem do mesmo tamanho. */
  height: number;
  /** Sprite em pixel art (ampliado sem suavização). */
  pixelArt?: boolean;
}

export const STARTER_ROTATION_MS = 5000;

export const starterTrainers: StarterTrainer[] = [
  { id: 'red', name: 'Red', generation: 1, games: 'Red / Green / Blue / Yellow', art: 'assets/start-red.webp', scene: 'assets/bg-kanto-rgb-frlg.webp', height: 42, pixelArt: true },
  { id: 'gold', name: 'Gold', generation: 2, games: 'Gold / Silver / Crystal', art: 'assets/trainer-gold.webp', scene: 'assets/bg-johto.webp', height: 40, pixelArt: true },
  { id: 'brendan', name: 'Brendan', generation: 3, games: 'Ruby / Sapphire / Emerald', art: 'assets/trainer-brendan.webp', scene: 'assets/bg-hoenn.webp', height: 41, pixelArt: true },
  { id: 'lucas', name: 'Lucas', generation: 4, games: 'Diamond / Pearl / Platinum', art: 'assets/trainer-lucas.webp', scene: 'assets/bg-sinnoh.webp', height: 41.5, pixelArt: true },
  { id: 'hilbert', name: 'Hilbert', generation: 5, games: 'Black / White / Black 2 / White 2', art: 'assets/trainer-hilbert.webp', scene: 'assets/bg-unova.webp', height: 42, pixelArt: true },
  { id: 'calem', name: 'Calem', generation: 6, games: 'X / Y', art: 'assets/trainer-calem.webp', scene: 'assets/bg-kalos.webp', height: 45 },
  { id: 'elio', name: 'Elio', generation: 7, games: 'Sun / Moon / Ultra Sun / Ultra Moon', art: 'assets/trainer-elio.webp', scene: 'assets/bg-alola.webp', height: 44 },
  { id: 'victor', name: 'Victor', generation: 8, games: 'Sword / Shield', art: 'assets/trainer-victor.webp', scene: 'assets/bg-galar.webp', height: 45 },
  { id: 'florian', name: 'Florian', generation: 9, games: 'Scarlet / Violet', art: 'assets/trainer-florian.webp', scene: 'assets/bg-paldea.webp', height: 44 },
];

/** Os treinadores embaralhados: todos aparecem antes de algum repetir, e o primeiro nunca é o que apareceu por último (last). */
export function shuffleStarters(last?: string, random = Math.random): StarterTrainer[] {
  const order = [...starterTrainers];
  for (let index = order.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [order[index], order[other]] = [order[other], order[index]];
  }
  if (order[0].id === last) order.push(order.shift()!);
  return order;
}
