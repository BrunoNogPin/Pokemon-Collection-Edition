import { useImperativeHandle, useState, type Ref } from 'react';
import { useI18n } from '../domain/i18n';
import type { Command } from '../domain/input';

export interface AskHandle { command: (command: Command) => void }

/** Pergunta de sim ou não por cima da tela. Começa em "não". */
export function Ask({ ref, question, note, yes, onYes, onNo }: { ref: Ref<AskHandle>; question: string; note?: string; yes: string; onYes: () => void; onNo: () => void }) {
  const { t } = useI18n();
  const [agreed, setAgreed] = useState(false);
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
          <button type="button" tabIndex={-1} className={agreed ? '' : 'is-active'} onClick={onNo}>{t('cancel')}</button>
        </p>
      </div>
    </div>
  );
}
