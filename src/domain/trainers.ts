/** Protagonistas do Start em ordem de geração (carrossel de 5s, sai pela esquerda e entra pela direita). */
export interface StarterTrainer {
  id: string;
  name: string;
  generation: number;
  games: string;
  art: string;
}

export const STARTER_ROTATION_MS = 5000;

export const starterTrainers: StarterTrainer[] = [
  { id: 'red', name: 'Red', generation: 1, games: 'Red / Green / Blue / Yellow', art: 'assets/start-red.png' },
  { id: 'gold', name: 'Gold', generation: 2, games: 'Gold / Silver / Crystal', art: 'assets/trainer-gold.png' },
  { id: 'brendan', name: 'Brendan', generation: 3, games: 'Ruby / Sapphire / Emerald', art: 'assets/trainer-brendan.png' },
  { id: 'lucas', name: 'Lucas', generation: 4, games: 'Diamond / Pearl / Platinum', art: 'assets/trainer-lucas.png' },
  { id: 'hilbert', name: 'Hilbert', generation: 5, games: 'Black / White / Black 2 / White 2', art: 'assets/trainer-hilbert.png' },
  { id: 'calem', name: 'Calem', generation: 6, games: 'X / Y', art: 'assets/trainer-calem.png' },
  { id: 'elio', name: 'Elio', generation: 7, games: 'Sun / Moon / Ultra Sun / Ultra Moon', art: 'assets/trainer-elio.png' },
  { id: 'victor', name: 'Victor', generation: 8, games: 'Sword / Shield', art: 'assets/trainer-victor.png' },
  { id: 'florian', name: 'Florian', generation: 9, games: 'Scarlet / Violet', art: 'assets/trainer-florian.png' },
];

/** Próximo índice do carrossel (circular, respeita a ordem de gerações). */
export function nextStarterIndex(current: number): number {
  return (current + 1) % starterTrainers.length;
}
