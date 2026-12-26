import { useEffect, useRef } from 'react';
import type { Command } from '../domain/input';
import { Icon, type IconName } from './Icon';
import { Panel } from './ui';

export interface MenuItem {
  id: string;
  icon?: IconName;
  image?: string;
  disabled?: boolean;
  /** Apagado, mas ainda responde (para explicar por quê). */
  dim?: boolean;
  /** Começa um grupo: fica um pouco afastado do de cima. */
  group?: boolean;
  label: string;
  value?: string;
  confirm?: () => void;
  /** Esquerda/direita mudam o valor. */
  change?: (step: number) => void;
}

/** Próximo item escolhido, ou undefined se o comando não move a seleção. */
export function moveIndex(command: Command, index: number, count: number): number | undefined {
  const step = command === 'up' ? -1 : command === 'down' ? 1 : 0;
  return step && count ? (index + step + count) % count : undefined;
}

/** O mouse parado também recebe um movimento quando a tela muda embaixo dele: só vale quando a posição muda. */
function usePointerMoved() {
  const pointer = useRef<string | null>(null);
  return (x: number, y: number) => { const before = pointer.current; pointer.current = `${x},${y}`; return before !== null && before !== pointer.current; };
}

interface MenuListProps {
  title: string;
  aside?: string;
  note?: string;
  status?: string;
  items: MenuItem[];
  /** null: a seleção está em outra parte da tela. */
  index: number | null;
  onIndex: (index: number) => void;
  onActivate: (item: MenuItem) => void;
}

/** Painel com uma lista de opções. */
export function MenuList({ title, aside, note, status, items, index, onIndex, onActivate }: MenuListProps) {
  const list = useRef<HTMLUListElement>(null);
  const moved = usePointerMoved();
  useEffect(() => { list.current?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' }); }, [index, title]);
  return (
    <>
      <Panel title={title} aside={aside}>
        <ul ref={list} className="rows">
          {items.map((item, position) => (
            <li key={item.id}>
              <button
                type="button"
                tabIndex={-1}
                className={`row ${position === index ? 'is-active' : ''}`}
                aria-current={position === index}
                aria-disabled={item.disabled}
                data-dim={item.dim}
                data-group={item.group}
                data-item={item.id}
                onMouseMove={event => { if (moved(event.screenX, event.screenY) && index !== null && position !== index) onIndex(position); }}
                onClick={() => { onIndex(position); onActivate(item); }}
              >
                {item.icon && <Icon name={item.icon} />}
                {item.image && <img src={item.image} alt="" loading="lazy" />}
                <span>{item.label}</span>
                {item.value !== undefined && (
                  <strong title={item.change ? undefined : item.value} data-change={item.change ? true : undefined}>
                    {item.change && <span onClick={event => { event.stopPropagation(); onIndex(position); if (!item.disabled) item.change?.(-1); }}>◀</span>}
                    <b>{item.value}</b>
                    {item.change && <span onClick={event => { event.stopPropagation(); onIndex(position); if (!item.disabled) item.change?.(1); }}>▶</span>}
                  </strong>
                )}
              </button>
            </li>
          ))}
        </ul>
      </Panel>
      {note && <p className="notice">{note}</p>}
      {status && <p className="notice" role="status">{status}</p>}
    </>
  );
}

export interface Section<T extends string> { id: T; icon: IconName; label: string; hint?: string }

/** Páginas das configurações, em cartões. open: a página já aberta; focused: a seleção está aqui. */
export function SectionCards<T extends string>({ sections, open, focused, onOpen }: { sections: Section<T>[]; open: T; focused: boolean; onOpen: (id: T) => void }) {
  return (
    <ul className="cards">
      {sections.map(({ id, icon, label, hint }) => (
        <li key={id}>
          <button type="button" tabIndex={-1} data-item={id} aria-current={id === open} className={`card card-section ${id !== open ? '' : focused ? 'is-active' : 'is-open'}`} onClick={() => onOpen(id)}>
            <Icon name={icon} />
            <span><strong>{label}</strong>{hint && <span className="card-note">{hint}</span>}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
