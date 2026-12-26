/** Protagonistas do Start em ordem de geração (carrossel de 5s, sai pela esquerda e entra pela direita). */
export interface StarterTrainer {
  id: string;
  name: string;
  generation: number;
  games: string;
  art: string;
  /** Sprite em pixel art (ampliado sem suavização). */
  pixelArt?: boolean;
}

export const STARTER_ROTATION_MS = 5000;

export const starterTrainers: StarterTrainer[] = [
  { id: 'red', name: 'Red', generation: 1, games: 'Red / Green / Blue / Yellow', art: 'assets/start-red.webp', pixelArt: true },
  { id: 'gold', name: 'Gold', generation: 2, games: 'Gold / Silver / Crystal', art: 'assets/trainer-gold.webp', pixelArt: true },
  { id: 'brendan', name: 'Brendan', generation: 3, games: 'Ruby / Sapphire / Emerald', art: 'assets/trainer-brendan.webp', pixelArt: true },
  { id: 'lucas', name: 'Lucas', generation: 4, games: 'Diamond / Pearl / Platinum', art: 'assets/trainer-lucas.webp', pixelArt: true },
  { id: 'hilbert', name: 'Hilbert', generation: 5, games: 'Black / White / Black 2 / White 2', art: 'assets/trainer-hilbert.webp', pixelArt: true },
  { id: 'calem', name: 'Calem', generation: 6, games: 'X / Y', art: 'assets/trainer-calem.webp' },
  { id: 'elio', name: 'Elio', generation: 7, games: 'Sun / Moon / Ultra Sun / Ultra Moon', art: 'assets/trainer-elio.webp' },
  { id: 'victor', name: 'Victor', generation: 8, games: 'Sword / Shield', art: 'assets/trainer-victor.webp' },
  { id: 'florian', name: 'Florian', generation: 9, games: 'Scarlet / Violet', art: 'assets/trainer-florian.webp' },
];

/** Próximo índice do carrossel (circular, respeita a ordem de gerações). */
export function nextStarterIndex(current: number): number {
  return (current + 1) % starterTrainers.length;
}
