import { useEffect, useRef, type ReactNode } from 'react';
import { useI18n } from '../domain/i18n';
import { buttonName, type Command, type Device } from '../domain/input';
import { Icon, type IconName } from './Icon';

export interface MenuItem {
  id: string;
  icon?: IconName;
  disabled?: boolean;
  /** Apagado, mas ainda responde (para explicar por quê). */
  dim?: boolean;
  label: string;
  value?: string;
  confirm?: () => void;
  /** Esquerda/direita mudam o valor. */
  change?: (step: number) => void;
}

/** Blocos por linha: até 9, em três; com 10, em duas linhas de cinco. */
const columnsFor = (count: number) => (count > 9 ? 5 : 3);

/** Próximo item escolhido, ou undefined se o comando não move a seleção. */
export function moveIndex(command: Command, index: number, count: number, grid: boolean): number | undefined {
  const columns = columnsFor(count);
  const step = { up: grid ? -columns : -1, down: grid ? columns : 1, left: grid ? -1 : 0, right: grid ? 1 : 0 }[command as string];
  return step ? (index + step + count) % count : undefined;
}

interface MenuViewProps {
  testId: string;
  page: string;
  title: string;
  aside?: string;
  note?: string;
  status?: string;
  items: MenuItem[];
  index: number;
  grid: boolean;
  device: Device;
  backLabel: string;
  onIndex: (index: number) => void;
  onActivate: (item: MenuItem) => void;
  onBack?: () => void;
  children?: ReactNode;
}

/** Aparência comum das Configurações e do menu de pausa: blocos na página principal, lista nas demais. */
export function MenuView({ testId, page, title, aside, note, status, items, index, grid, device, backLabel, onIndex, onActivate, onBack, children }: MenuViewProps) {
  const { t } = useI18n();
  const selected = useRef<HTMLButtonElement>(null);
  // A tela que surge embaixo de um mouse parado também recebe um movimento: só vale quando a posição muda.
  const pointer = useRef<string | null>(null);
  const moved = (x: number, y: number) => { const before = pointer.current; pointer.current = `${x},${y}`; return before !== null && before !== pointer.current; };
  useEffect(() => { selected.current?.scrollIntoView({ block: 'nearest' }); }, [index, page]);
  const [confirmName, backName] = device === 'keyboard' ? ['Enter', 'Esc'] : [buttonName(device, 0), buttonName(device, 1)];
  const canChange = items[index]?.change !== undefined;
  return (
    <section className="menu" data-testid={testId} data-page={page} aria-label={title}>
      {children}
      <div className={grid ? 'menu-main' : 'menu-page'} data-columns={grid ? columnsFor(items.length) : undefined}>
        <header><h2>{title}</h2><span>{aside}</span></header>
        {note && <p className="menu-note">{note}</p>}
        <ul className={grid ? 'menu-tiles' : 'menu-list'}>
          {items.map((item, position) => (
            <li key={item.id}>
              <button
                type="button"
                tabIndex={-1}
                ref={position === index ? selected : undefined}
                className={position === index ? 'is-active' : ''}
                aria-current={position === index}
                aria-disabled={item.disabled}
                data-dim={item.dim}
                data-item={item.id}
                onMouseMove={event => { if (moved(event.screenX, event.screenY) && position !== index) onIndex(position); }}
                onClick={() => { onIndex(position); onActivate(item); }}
              >
                {item.icon && <Icon name={item.icon} />}
                <span>{item.label}</span>
                {item.value !== undefined && (
                  <strong title={item.value}>
                    {item.change && <span className="menu-step" onClick={event => { event.stopPropagation(); item.change?.(-1); }}>‹</span>}
                    {item.value}
                    {item.change && <span className="menu-step" onClick={event => { event.stopPropagation(); item.change?.(1); }}>›</span>}
                  </strong>
                )}
              </button>
            </li>
          ))}
        </ul>
        {status !== undefined && <p className="menu-status" role="status">{status}</p>}
        <p className="menu-hints">
          {canChange ? `← →: ${t('navChange')}` : `${confirmName}: ${t('navSelect')}`} &nbsp;{' '}
          <span onClick={onBack}>{backName}: {backLabel}</span>
        </p>
      </div>
    </section>
  );
}
