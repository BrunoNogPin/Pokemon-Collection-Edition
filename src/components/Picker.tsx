import { useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { useI18n } from '../domain/i18n';
import { tabStep, type Command, type Device } from '../domain/input';
import { jumpInitial, matching } from '../domain/picker';
import { keyNames, type Hint } from './ui';
import { useList } from './useList';

export interface PickItem { id: number; label: string; icon?: ReactNode; note?: ReactNode; /** Para o filtro: os tipos, por exemplo. */ kinds?: readonly number[]; dim?: boolean }
export interface PickKind { id: number; label: ReactNode }
export interface PickerHandle { command: (command: Command) => void }

interface PickerProps {
  ref: Ref<PickerHandle>;
  device: Device;
  items: readonly PickItem[];
  /** Com eles a lista tem uma coluna só, e os lados trocam o filtro. */
  kinds?: readonly PickKind[];
  /** Sem ele: uma com filtro, duas sem. */
  columns?: 1 | 2;
  /** Onde a seleção começa. */
  start?: number;
  /** Há uma pergunta aberta por cima: as letras não são daqui. */
  paused?: boolean;
  onPick: (id: number) => void;
  onBack: () => void;
}

export const pickerHints = (t: ReturnType<typeof useI18n>['t'], device: Device, kinds: boolean): Hint[] => [
  { keys: keyNames(device, [0], ['Enter']), label: t('navSelect') },
  device === 'keyboard' ? { keys: ['A–Z'], label: t('pickType') } : { keys: keyNames(device, [4, 5], []), label: t('pickLetter') },
  ...(kinds ? [{ keys: ['←', '→'], label: t('pickFilter') }] : []),
];

/** Lista longa com procura: no teclado, digitar filtra; no controle, LB e RB pulam de letra em letra. */
export function Picker({ ref, device, items, kinds, start, paused = false, columns = kinds ? 1 : 2, onPick, onBack }: PickerProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState(0);
  const [index, setIndex] = useState(() => Math.max(0, items.findIndex(item => item.id === start)));
  const shown = useMemo(() => matching(items, query, kind ? kinds?.[kind - 1]?.id : undefined), [items, query, kind, kinds]);
  const at = Math.min(index, Math.max(0, shown.length - 1));
  const list = useList<HTMLUListElement>(`${at} ${query} ${kind}`, setIndex);
  const search = (update: (now: string) => string) => { setQuery(update); setIndex(0); };

  // Antes dos atalhos do launcher: aqui uma letra é para procurar.
  useEffect(() => {
    if (paused) return;
    const type = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const erase = event.key === 'Backspace';
      if (!erase && (event.key.length !== 1 || (event.key === ' ' && !query))) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      search(now => (erase ? now.slice(0, -1) : `${now}${event.key}`));
    };
    window.addEventListener('keydown', type, true);
    return () => window.removeEventListener('keydown', type, true);
  }, [query, paused]);

  useImperativeHandle(ref, () => ({
    command(command) {
      const step = ({ left: -1, right: 1, up: -columns, down: columns } as Partial<Record<Command, number>>)[command];
      if (command === 'back') { if (query) search(() => ''); else onBack(); }
      else if (command === 'confirm') { if (shown[at]) onPick(shown[at].id); }
      else if (kinds && (command === 'left' || command === 'right')) { setKind(now => (now + step! + kinds.length + 1) % (kinds.length + 1)); setIndex(0); }
      else if (tabStep(command)) setIndex(jumpInitial(shown, at, tabStep(command)));
      else if (step) setIndex(Math.min(shown.length - 1, Math.max(0, at + step)));
    },
  }));

  return (
    <div className="picker" data-testid="picker">
      <p className="picker-search">
        <span>{query || (device === 'keyboard' ? t('pickType') : t('pickCount', { count: shown.length }))}</span>
        {kinds && <b><i>◀</i>{kind ? kinds[kind - 1].label : t('pickAll')}<i>▶</i></b>}
      </p>
      {shown.length === 0 ? <p className="card-empty">{t('pickNone')}</p> : (
        <ul ref={list} className="rows" data-columns={columns}>
          {shown.map((item, position) => (
            <li key={item.id}>
              <button type="button" tabIndex={-1} className={`row ${position === at ? 'is-active' : ''}`} data-dim={item.dim} onClick={() => (position === at ? onPick(item.id) : setIndex(position))}>
                {item.icon}<span>{item.label}</span>{item.note && <strong>{item.note}</strong>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
