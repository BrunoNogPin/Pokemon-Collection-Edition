import { useEffect, useImperativeHandle, useState, type Ref } from 'react';
import { turnLetter } from '../domain/editor';
import { useI18n } from '../domain/i18n';
import type { Command, Device } from '../domain/input';
import type { AskHandle } from './Ask';
import { keyNames } from './ui';

interface NameProps { ref: Ref<AskHandle>; device: Device; title: string; value: string; max: number; /** Pode ficar em branco. */ optional: boolean; onDone: (text: string) => void; onBack: () => void }

/** Escreve um nome: no teclado, digitando; no controle, letra por letra. */
export function NameEntry({ ref, device, title, value, max, optional, onDone, onBack }: NameProps) {
  const { t } = useI18n();
  const [text, setText] = useState(value);
  const place = Math.max(0, text.length - 1);
  const add = (letter: string) => setText(now => (now.length < max ? now + letter : now));
  const erase = () => setText(now => [...now].slice(0, -1).join(''));

  useEffect(() => {
    const type = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey || (event.key !== 'Backspace' && event.key.length !== 1)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.key === 'Backspace') erase(); else add(event.key);
    };
    window.addEventListener('keydown', type, true);
    return () => window.removeEventListener('keydown', type, true);
  });

  const allowed = optional || text.trim() !== '';
  const done = () => { if (allowed) onDone(text.trim()); };
  useImperativeHandle(ref, () => ({
    command(command: Command) {
      if (command === 'back') onBack();
      else if (command === 'confirm') done();
      else if (command === 'up' || command === 'down') setText(now => turnLetter(now, Math.max(0, now.length - 1), command === 'up' ? -1 : 1));
      else if (command === 'right') setText(now => (now.length < max ? turnLetter(now, now.length, 1) : now));
      else if (command === 'left') erase();
      else if (command === 'restart' && optional) onDone('');
    },
  }));
  return (
    <div className="bank-ask" role="dialog" aria-label={title} data-testid="name-entry">
      <div>
        <h3>{title}</h3>
        <p className="name-entry">{[...text].map((letter, index) => <span key={index} data-active={index === place || undefined}>{letter === ' ' ? '\u00a0' : letter}</span>)}{text === '' && <span data-active>&nbsp;</span>}</p>
        <p className="bank-note">{t(device === 'keyboard' ? 'nameTip' : 'nameTipPad')} · {text.length}/{max}</p>
        <p className="bank-answers">
          <button type="button" tabIndex={-1} className="is-active" disabled={!allowed} onClick={done}><kbd>{keyNames(device, [0], ['Enter'])[0]}</kbd>{t('amountDone')}</button>
          {optional && <button type="button" tabIndex={-1} onClick={() => onDone('')}>{t('nameNone')}</button>}
          <button type="button" tabIndex={-1} onClick={onBack}><kbd>{keyNames(device, [1], ['Esc'])[0]}</kbd>{t('cancel')}</button>
        </p>
      </div>
    </div>
  );
}
