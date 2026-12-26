import { buttonName, type Device } from '../domain/input';

/** Botões do 3DS, que o programa dele não deixa trocar: [nome, tecla, botão]. */
const N3DS: [label: string, keyboard: string, pad: number | null][] = [
  ['A', 'X', 0], ['B', 'Z', 1], ['X', 'S', 2], ['Y', 'A', 3], ['L', 'Q', 4], ['R', 'W', 5], ['START', 'Enter', null], ['SELECT', 'Backspace', null],
];

/** Os que existem no aparelho em uso. */
export const n3dsControls = (device: Device): { label: string; value: string }[] => N3DS
  .filter(([, , pad]) => device === 'keyboard' || pad !== null)
  .map(([label, key, pad]) => ({ label, value: device === 'keyboard' ? key : buttonName(device, pad!) }));
