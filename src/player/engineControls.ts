import { buttonName, swapFace, type Device } from '../domain/input';
import type { TextKey } from '../domain/i18n';

/** Botões do 3DS, que o programa dele não deixa trocar: [nome, tecla, botão]. As quatro primeiras teclas estão na ordem dos botões. */
const N3DS: [label: string, keyboard: string, pad: number | null][] = [
  ['A', 'Z', 0], ['B', 'X', 1], ['X', 'A', 2], ['Y', 'S', 3], ['L', 'Q', 4], ['R', 'W', 5], ['START', 'Enter', null], ['SELECT', 'Backspace', null],
];
/** O que o controle faz com a tela de baixo. */
const BOTTOM_SCREEN: [text: TextKey, pads: number[]][] = [['n3BottomShow', [6]], ['n3Touch', [11]], ['n3Swap', [10, 4]], ['n3Layout', [10, 5]]];

/** Os que existem no aparelho em uso. */
export const n3dsControls = (device: Device): { label: string; value: string }[] => N3DS
  .filter(([, , pad]) => device === 'keyboard' || pad !== null)
  // O estilo do controle troca também as teclas.
  .map(([label, key, pad]) => ({ label, value: device !== 'keyboard' ? buttonName(device, pad!) : pad === null ? key : N3DS[swapFace(pad)]![1] }));

export const n3dsScreenControls = (device: Device): { text: TextKey; value: string }[] => (device === 'keyboard' ? [] : BOTTOM_SCREEN.map(([text, pads]) => ({ text, value: pads.map(pad => buttonName(device, pad)).join(' + ') })));
