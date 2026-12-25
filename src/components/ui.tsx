import { useState, type ReactNode } from 'react';
import { itemIcon } from '../domain/items';
import { buttonName, type Device } from '../domain/input';

/** Nome dos botões no aparelho em uso: posições do controle ou teclas. */
export const keyNames = (device: Device, pad: number[], keyboard: string[]) => (device === 'keyboard' ? keyboard : pad.map(index => buttonName(device, index)));

export interface Hint { keys: string[]; label: string; onClick?: () => void }

/** Legenda dos botões; as que têm ação também funcionam com o mouse. */
export function HintBar({ hints, device }: { hints: Hint[]; device: Device }) {
  return (
    <p className="hints" data-testid="hints" data-device={device}>
      {hints.map(({ keys, label, onClick }) => {
        const content = <>{keys.map(key => <kbd key={key} className="key">{key}</kbd>)}{label}</>;
        return onClick
          ? <button key={label} type="button" tabIndex={-1} onMouseDown={event => event.preventDefault()} onClick={onClick}>{content}</button>
          : <span key={label}>{content}</span>;
      })}
    </p>
  );
}

interface TabsProps<T extends string> {
  tabs: { id: T; label: string }[];
  active: T | null;
  keys: string[] | null;
  onTab: (id: T) => void;
  onStep: (step: number) => void;
}

/** Abas com os botões que as trocam nas pontas. */
export function Tabs<T extends string>({ tabs, active, keys, onTab, onStep }: TabsProps<T>) {
  return (
    <div className="tabs" role="tablist">
      {keys && <button type="button" tabIndex={-1} className="key" aria-hidden="true" onClick={() => onStep(-1)}>{keys[0]}</button>}
      {tabs.map(({ id, label }) => (
        <button key={id} type="button" role="tab" tabIndex={-1} aria-selected={id === active} className={id === active ? 'is-active' : ''} onClick={() => onTab(id)}>{label}</button>
      ))}
      {keys && <button type="button" tabIndex={-1} className="key" aria-hidden="true" onClick={() => onStep(1)}>{keys[1] ?? keys[0]}</button>}
    </div>
  );
}

export function Panel({ title, aside, children, className = '' }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`panel ${className}`}><header><h2>{title}</h2><span>{aside}</span></header>{children}</section>;
}

/** Figura do item; some se o pacote de ícones não a tem. */
export function ItemIcon({ name }: { name: string }) {
  const [missing, setMissing] = useState('');
  const icon = itemIcon(name);
  return <img className="item-icon" src={`./items/${icon}.png`} alt="" style={missing === icon ? { visibility: 'hidden' } : undefined} onError={() => setMissing(icon)} />;
}
