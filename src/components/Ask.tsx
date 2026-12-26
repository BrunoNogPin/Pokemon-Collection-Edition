import { useImperativeHandle, useState, type Ref } from 'react';
import { useI18n } from '../domain/i18n';
import type { Command } from '../domain/input';

export interface AskHandle { command: (command: Command) => void }

interface AskProps {
  ref: Ref<AskHandle>;
  question: string;
  note?: string;
  yes: string;
  /** Sem ele, "Cancelar". */
  no?: string;
  /** Começa em "sim": só para o que não apaga nem fecha nada. */
  ready?: boolean;
  onYes: () => void;
  onNo: () => void;
}

/** Pergunta de sim ou não por cima da tela. Começa em "não". */
export function Ask({ ref, question, note, yes, no, ready = false, onYes, onNo }: AskProps) {
  const { t } = useI18n();
  const [agreed, setAgreed] = useState(ready);
  useImperativeHandle(ref, () => ({
    command(command) {
      if (command === 'left' || command === 'right') setAgreed(current => !current);
      else if (command === 'back') onNo();
      else if (command === 'confirm') (agreed ? onYes : onNo)();
    },
  }));
  return (
    <div className="bank-ask" role="dialog" aria-label={question} data-testid="ask">
      <div>
        <h3>{question}</h3>
        {note && <p className="bank-note">{note}</p>}
        <p className="bank-answers">
          <button type="button" tabIndex={-1} className={agreed ? 'is-active' : ''} onClick={onYes}>{yes}</button>
          <button type="button" tabIndex={-1} className={agreed ? '' : 'is-active'} onClick={onNo}>{no ?? t('cancel')}</button>
        </p>
      </div>
    </div>
  );
}
