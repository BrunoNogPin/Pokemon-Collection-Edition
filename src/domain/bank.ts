import type { PokemonBox } from './bridge';

export const PARTY = -1;
export const PARTY_SIZE = 6;
export const COLUMNS = 6;
/** Quanto LB e RB andam na caixa corrida: cinco linhas, o que cabe na tela. */
export const PAGE = 30;
export type Side = 0 | 1;
/** Linha escolhida: jogo, caixa, uma casa da caixa ou da equipe. */
export type Row = 'game' | 'box' | 'grid' | 'party';
export interface Cursor { side: Side; row: Row; index: number }
export const otherSide = (side: Side): Side => (side === 0 ? 1 : 0);

/** Let's Go: uma caixa só, com tudo, que rola como no jogo. */
export const isLong = (box: PokemonBox) => box.size > 2 * PAGE;
/** Casas à mostra. Na caixa corrida, até o último Pokémon e mais uma linha livre para largar outros. */
export const shownSize = (box: PokemonBox) => (isLong(box)
  ? Math.min(box.size, Math.max(PAGE, (Math.floor(Math.max(-1, ...box.mons.map(mon => mon.index)) / COLUMNS) + 2) * COLUMNS)) : box.size);
/** A casa uma página adiante ou atrás, sem passar das pontas. */
export const pageStep = (box: PokemonBox, index: number, step: number) => Math.min(shownSize(box) - 1, Math.max(0, index + step * PAGE));

/**
 * Anda pelas duas caixas e pelas equipes. sizes: casas de cada caixa; parties: se o lado tem equipe;
 * above: se a equipe fica acima da caixa, como na do Let's Go, que é comprida demais para descer até o fim.
 */
export function stepCursor(cursor: Cursor, command: 'left' | 'right' | 'up' | 'down', sizes: readonly [number, number], parties: readonly [boolean, boolean], above: readonly [boolean, boolean] = [false, false]): Cursor {
  const { side, row, index } = cursor;
  const column = index % COLUMNS;
  const lastLine = Math.floor((sizes[side] - 1) / COLUMNS) * COLUMNS;
  if (command === 'up') {
    if (row === 'game') return cursor;
    if (row === 'box') return { side, row: 'game', index: 0 };
    if (row === 'party') return above[side] ? { side, row: 'box', index: 0 } : { side, row: 'grid', index: Math.min(sizes[side] - 1, lastLine + index) };
    if (index < COLUMNS && above[side] && parties[side]) return { side, row: 'party', index };
    return index < COLUMNS ? { side, row: 'box', index: 0 } : { side, row, index: index - COLUMNS };
  }
  if (command === 'down') {
    if (row === 'game') return { side, row: 'box', index: 0 };
    if (row === 'box') return { side, row: above[side] && parties[side] ? 'party' : 'grid', index: 0 };
    if (row === 'party') return above[side] ? { side, row: 'grid', index } : cursor;
    if (index + COLUMNS < sizes[side]) return { side, row, index: index + COLUMNS };
    return parties[side] && !above[side] ? { side, row: 'party', index: column } : cursor;
  }
  if (row === 'game' || row === 'box') return cursor;
  const last = row === 'party' ? PARTY_SIZE - 1 : sizes[side] - 1;
  // Passar da borda leva ao outro lado.
  if (command === 'right' ? side === 0 && (column === COLUMNS - 1 || index === last) : side === 1 && column === 0) {
    const next = otherSide(side);
    const edge = command === 'right' ? 0 : COLUMNS - 1;
    if (row === 'party' && parties[next]) return { side: next, row, index: edge };
    const line = row === 'party' ? above[side] ? 0 : Math.floor((sizes[next] - 1) / COLUMNS) : Math.floor(index / COLUMNS);
    return { side: next, row: 'grid', index: Math.min(sizes[next] - 1, line * COLUMNS + edge) };
  }
  if (command === 'left') return column > 0 ? { side, row, index: index - 1 } : cursor;
  return column < COLUMNS - 1 && index < last ? { side, row, index: index + 1 } : cursor;
}

/** Casas ocupadas entre duas, para selecionar um trecho com Shift. */
export function occupiedBetween(box: PokemonBox, from: number, to: number): number[] {
  const [first, last] = from < to ? [from, to] : [to, from];
  return box.mons.map(pokemon => pokemon.index).filter(index => index >= first && index <= last);
}
