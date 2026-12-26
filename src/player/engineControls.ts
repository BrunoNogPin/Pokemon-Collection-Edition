import { buttonName, type Device } from '../domain/input';
import type { EngineId } from './bridge';

type Row = [label: string, keyboard: string, pad: number | null];

const FACE: Row[] = [['A', 'X', 0], ['B', 'Z', 1]];
const ROWS: Record<EngineId, Row[]> = {
  gba: [...FACE, ['START', 'Enter', 2], ['SELECT', 'Backspace', 8], ['L', 'Q', 4], ['R', 'W', 5]],
  ds: [...FACE, ['X', 'S', 2], ['Y', 'A', 3], ['L', 'Q', 4], ['R', 'W', 5], ['START', 'Enter', null], ['SELECT', 'Shift →', 8]],
  '3ds': [...FACE, ['X', 'S', 2], ['Y', 'A', 3], ['L', 'Q', 4], ['R', 'W', 5]],
  switch: [], // cada programa tem os seus, e o menu dele os mostra e troca
};

/** Botões do jogo no aparelho em uso. */
export function engineControls(engine: EngineId, device: Device): { label: string; value: string }[] {
  return ROWS[engine].map(([label, key, pad]) => ({
    label,
    value: device === 'keyboard' ? key : pad === null ? '—' : buttonName(device, pad),
  }));
}
