import { useEffect, useImperativeHandle, useState, type Ref } from 'react';
import { useI18n, type TextKey } from '../domain/i18n';
import { tabStep, type Command, type Device } from '../domain/input';
import { keyActions, keyRows, moveKey, turnKeys, type KeyAction, type KeyPage } from '../domain/keyboard';
import type { AskHandle } from './Ask';
import { keyNames } from './ui';

interface NameProps {
  ref: Ref<AskHandle>;
  device: Device;
  title: string;
  note?: string;
  value: string;
  max: number;
  /** Pode ficar em branco. empty: o que diz o botão que apaga tudo. */
  optional: boolean;
  empty?: string;
  /** Só números. */
  digits?: boolean;
  onDone: (text: string) => void;
  onBack: () => void;
}

const ACTION_TEXT: Record<KeyAction, TextKey> = { case: 'keyCase', symbols: 'keySymbols', space: 'keySpace', erase: 'keyErase', done: 'amountDone' };

/** Escreve um nome: no teclado, digitando ou colando; no controle, com um teclado na tela. */
export function NameEntry({ ref, device, title, note, value, max, optional, empty, digits = false, onDone, onBack }: NameProps) {
  const { t } = useI18n();
  const [text, setText] = useState(value);
  // Como nos jogos: a primeira letra sai maiúscula, e as outras, minúsculas.
  const [page, setPage] = useState<KeyPage>(digits ? 'digits' : value ? 'lower' : 'upper');
  const [at, setAt] = useState({ row: digits ? 0 : 1, column: 0 });
  const letters = [...text];
  const add = (letter: string) => {
    if (digits && !/^\d$/.test(letter)) return;
    setText(now => ([...now].length < max ? now + letter : now));
    if (page === 'upper' && letters.length === 0) setPage('lower');
  };
  const erase = () => { setText(now => [...now].slice(0, -1).join('')); if (letters.length === 1 && page === 'lower') setPage('upper'); };

  useEffect(() => {
    const type = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey || (event.key !== 'Backspace' && event.key.length !== 1)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.key === 'Backspace') erase(); else add(event.key);
    };
    const paste = (event: ClipboardEvent) => {
      event.preventDefault();
      const pasted = (event.clipboardData?.getData('text') ?? '').replace(digits ? /\D/g : /[\r\n\t]/g, '');
      setText(now => [...now, ...pasted].slice(0, max).join(''));
    };
    window.addEventListener('keydown', type, true);
    window.addEventListener('paste', paste, true);
    return () => { window.removeEventListener('keydown', type, true); window.removeEventListener('paste', paste, true); };
  });

  const allowed = optional || text.trim() !== '';
  const done = () => { if (allowed) onDone(text.trim()); };
  const rows = keyRows(page);
  const actions = keyActions(page);
  const act = (action: KeyAction) => {
    if (action === 'case') setPage(page === 'upper' ? 'lower' : 'upper');
    else if (action === 'symbols') setPage(page === 'symbols' ? 'lower' : 'symbols');
    else if (action === 'space') add(' ');
    else if (action === 'erase') erase();
    else done();
  };
  const press = ({ row, column } = at) => { if (row < rows.length) add(rows[row][column]); else act(actions[column]); };

  useImperativeHandle(ref, () => ({
    command(command: Command) {
      if (command === 'back') onBack();
      else if (device === 'keyboard') { if (command === 'confirm') done(); }
      else if (command === 'confirm') press();
      else if (command === 'left' || command === 'right' || command === 'up' || command === 'down') setAt(moveKey(at, command, page));
      else if (command === 'select' || command === 'dex') erase();
      else if (command === 'restart' && !digits) add(' ');
      else if (command === 'menu') done();
      else if (tabStep(command)) setPage(turnKeys(page, tabStep(command)));
    },
  }));
  const shortcut: Partial<Record<KeyAction, number>> = { erase: 2, space: 3, done: 9, case: 5 };
  return (
    <div className="bank-ask" role="dialog" aria-label={title} data-testid="name-entry">
      <div>
        <h3>{title}</h3>
        {note && <p className="bank-note">{note}</p>}
        <p className="name-entry">{letters.map((letter, index) => <span key={index}>{letter === ' ' ? '\u00a0' : letter}</span>)}{letters.length < max && <span data-active>&nbsp;</span>}</p>
        <p className="bank-note">{device === 'keyboard' && `${t('nameTip')} · `}{letters.length}/{max}</p>
        {device !== 'keyboard' && (
          <div className="keyboard" data-testid="keyboard" data-page={page}>
            {rows.map((row, line) => (
              <p key={line}>{row.map((letter, column) => (
                <button key={column} type="button" tabIndex={-1} className={at.row === line && at.column === column ? 'is-active' : ''} onClick={() => { setAt({ row: line, column }); add(letter); }}>{letter}</button>
              ))}</p>
            ))}
            <p>{actions.map((action, column) => (
              <button key={action} type="button" tabIndex={-1} data-action={action} disabled={action === 'done' && !allowed} className={at.row === rows.length && at.column === column ? 'is-active' : ''} onClick={() => { setAt({ row: rows.length, column }); act(action); }}>
                {shortcut[action] !== undefined && <kbd>{keyNames(device, [shortcut[action]], [])[0]}</kbd>}{action === 'symbols' && page === 'symbols' ? 'abc' : t(ACTION_TEXT[action])}
              </button>
            ))}</p>
          </div>
        )}
        <p className="bank-answers">
          {device === 'keyboard' && <button type="button" tabIndex={-1} className="is-active" disabled={!allowed} onClick={done}><kbd>Enter</kbd>{t('amountDone')}</button>}
          {optional && <button type="button" tabIndex={-1} onClick={() => onDone('')}>{empty ?? t('nameNone')}</button>}
          <button type="button" tabIndex={-1} onClick={onBack}><kbd>{keyNames(device, [1], ['Esc'])[0]}</kbd>{t('cancel')}</button>
        </p>
      </div>
    </div>
  );
}
