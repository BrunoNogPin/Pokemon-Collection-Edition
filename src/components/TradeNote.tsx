import { useCallback, useEffect, useState } from 'react';
import type { AppSettings } from '../domain/settings';
import { useI18n } from '../domain/i18n';
import type { TradeNotice, TradeView } from '../domain/trade';
import { PokemonIcon } from './PokemonIcon';
import { noticeText, type AskTrade } from './TradePanel';

const SHOW_MS = 9000;

/** As trocas seguem em qualquer tela; watching: a pessoa já está na aba delas. */
export function useTrades(settings: AppSettings, watching: boolean) {
  const { paths, language } = settings;
  const [view, setView] = useState<TradeView | null>(null);
  const [note, setNote] = useState<TradeNotice | null>(null);
  const ask: AskTrade = useCallback(async (action, options = {}) => {
    const answer = await window.launcher?.trade?.({ paths, language, action, options }) ?? { ok: false, error: 'UNEXPECTED', view: null };
    if (answer.view) setView(answer.view);
    return answer;
  }, [paths, language]);
  // O primeiro pedido termina o que ficou pela metade e religa quem deixou ligado.
  useEffect(() => { void ask('look'); }, [ask]);
  useEffect(() => window.launcher?.onTrade?.(event => { if (event.kind === 'view') setView(event.value); if (event.kind === 'notice') setNote(event.value); }), []);
  useEffect(() => {
    if (!note) return;
    if (watching) { setNote(null); return; }
    const timer = window.setTimeout(() => setNote(null), SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [note, watching]);
  return { view, ask, note };
}

/** Aviso de troca fora da aba Trocas. */
export function TradeNote({ notice }: { notice: TradeNotice }) {
  const { t } = useI18n();
  const text = noticeText(notice, t);
  return text ? <p className="trade-note" role="status" data-testid="trade-note">{notice.mon && <PokemonIcon pokemon={notice.mon} />}<span>{text}</span></p> : null;
}
