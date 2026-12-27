import { expect, test } from 'vitest';
import { jumpInitial, matching, turnDigit } from './picker';

const items = [{ label: 'Abra', kinds: [14] }, { label: 'Ábaco' }, { label: 'Bulbasaur', kinds: [12, 4] }, { label: 'Kadabra', kinds: [14] }];

test('a procura ignora acentos e põe na frente quem começa pelo texto', () => {
  expect(matching(items, 'abra').map(item => item.label)).toEqual(['Abra', 'Kadabra']);
  expect(matching(items, 'aba').map(item => item.label)).toEqual(['Ábaco']);
  expect(matching(items, '', 12).map(item => item.label)).toEqual(['Bulbasaur']);
});

test('pular de letra dá a volta na lista', () => {
  expect(jumpInitial(items, 1, 1)).toBe(2);
  expect(jumpInitial(items, 3, 1)).toBe(0);
  expect(jumpInitial(items, 1, -1)).toBe(3);
});

test('a quantidade não sai dos limites', () => {
  expect(turnDigit(5, 1, 1, 0, 99)).toBe(15);
  expect(turnDigit(95, 1, 1, 0, 99)).toBe(99);
  expect(turnDigit(5, 1, -1, 1, 99)).toBe(1);
});
