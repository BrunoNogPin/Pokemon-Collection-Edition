import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { useI18n } from '../domain/i18n';
import type { Command, Device } from '../domain/input';
import { turnDigit } from '../domain/picker';
import type { AskHandle } from './Ask';
import { keyNames } from './ui';

interface AmountProps { ref: Ref<AskHandle>; device: Device; title: ReactNode; value: number; min?: number; max: number; onDone: (value: number) => void; onBack: () => void }

/** Escolhe um número: os lados trocam a casa, para cima e para baixo mudam o algarismo; no teclado, também digitando. */
export function Amount({ ref, device, title, value: initial, min = 0, max, onDone, onBack }: AmountProps) {
  const { t } = useI18n();
  const size = String(max).length;
  const [value, setValue] = useState(initial);
  const [place, setPlace] = useState(0);
  /** O primeiro algarismo digitado começa um número novo. */
  const typed = useRef(false);
  const turn = (step: number, at = place) => { setPlace(at); setValue(now => turnDigit(now, at, step, min, max)); };

  useEffect(() => {
    const type = (event: KeyboardEvent) => {
      const erase = event.key === 'Backspace';
      if (event.ctrlKey || event.altKey || event.metaKey || (!erase && !/^\d$/.test(event.key))) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const kept = typed.current ? 10 : 0;
      typed.current = true;
      setValue(now => Math.min(max, erase ? Math.floor(now / 10) : now * kept + Number(event.key)));
      setPlace(0);
    };
    window.addEventListener('keydown', type, true);
    return () => window.removeEventListener('keydown', type, true);
  }, [max]);

  const done = () => onDone(Math.max(min, value));
  const full = () => setValue(value === max ? min : max);
  useImperativeHandle(ref, () => ({
    command(command: Command) {
      if (command === 'up' || command === 'down') turn(command === 'up' ? 1 : -1);
      else if (command === 'left') setPlace(Math.min(size - 1, place + 1));
      else if (command === 'right') setPlace(Math.max(0, place - 1));
      else if (command === 'restart') full();
      else if (command === 'confirm') done();
      else if (command === 'back') onBack();
    },
  }));
  return (
    <div className="bank-ask" role="dialog" aria-label={t('itemAmount')} data-testid="amount">
      <div>
        <h3>{title}</h3>
        <p className="amount" data-value={value}>
          {String(value).padStart(size, '0').split('').map((digit, index) => {
            const at = size - 1 - index;
            return (
              <span key={at} data-active={at === place}>
                <button type="button" tabIndex={-1} aria-label={`+${10 ** at}`} onClick={() => turn(1, at)}>▲</button>
                <b>{digit}</b>
                <button type="button" tabIndex={-1} aria-label={`−${10 ** at}`} onClick={() => turn(-1, at)}>▼</button>
              </span>
            );
          })}
        </p>
        <p className="bank-answers">
          <button type="button" tabIndex={-1} className="is-active" onClick={done}><kbd>{keyNames(device, [0], ['Enter'])[0]}</kbd>{t('amountDone')}</button>
          <button type="button" tabIndex={-1} onClick={full}><kbd>{keyNames(device, [3], ['R'])[0]}</kbd>{`${t(value === max ? 'amountMin' : 'itemMax')}: ${value === max ? min : max}`}</button>
          <button type="button" tabIndex={-1} onClick={onBack}><kbd>{keyNames(device, [1], ['Esc'])[0]}</kbd>{t('cancel')}</button>
        </p>
      </div>
    </div>
  );
}
