/** Teclado na tela, para escrever com o controle. */
export type KeyPage = 'lower' | 'upper' | 'symbols' | 'digits';
const LETTER_ROWS = ['qwertyuiop', "asdfghjkl'", 'zxcvbnm.-!'];
const DIGITS = '1234567890';
const ROWS: Record<KeyPage, string[]> = {
  lower: [DIGITS, ...LETTER_ROWS],
  upper: [DIGITS, ...LETTER_ROWS.map(row => row.toUpperCase())],
  symbols: ['áàâãäçéêëí', 'ïñóôõöúüùè', 'ÁÂÃÇÉÊÍÓÔÕ', '?,:;&/()♂♀'],
  digits: [DIGITS],
};
/** Teclas largas da última linha. */
export type KeyAction = 'case' | 'symbols' | 'space' | 'erase' | 'done';
export const WIDTH = 10;

export const keyRows = (page: KeyPage): string[][] => ROWS[page].map(row => [...row]);
export const keyActions = (page: KeyPage): KeyAction[] => (page === 'digits' ? ['erase', 'done'] : ['case', 'symbols', 'space', 'erase', 'done']);

export interface KeyPlace { row: number; column: number }
/** Anda pelas teclas, dando a volta nas pontas. Da última linha, mais curta, volta para a tecla de cima dela. */
export function moveKey({ row, column }: KeyPlace, command: 'left' | 'right' | 'up' | 'down', page: KeyPage): KeyPlace {
  const rows = keyRows(page).length;
  const wide = keyActions(page).length;
  const count = row < rows ? WIDTH : wide;
  if (command === 'left' || command === 'right') return { row, column: (column + (command === 'left' ? -1 : 1) + count) % count };
  const next = (row + (command === 'up' ? -1 : 1) + rows + 1) % (rows + 1);
  if (next === rows) return { row: next, column: Math.floor(column * wide / WIDTH) };
  return { row: next, column: row === rows ? Math.floor((column + 0.5) * WIDTH / wide) : column };
}

/** Próxima página com LB e RB: minúsculas, maiúsculas e símbolos. */
export function turnKeys(page: KeyPage, step: number): KeyPage {
  const pages: KeyPage[] = page === 'digits' ? ['digits'] : ['lower', 'upper', 'symbols'];
  return pages[(pages.indexOf(page) + step + pages.length) % pages.length];
}
