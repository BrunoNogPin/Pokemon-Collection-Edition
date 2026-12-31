import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { LAUNCHER_BOXES, type DexOverview, type PokemonInfo, type SavedBoxes } from '../domain/bridge';
import { isTextKey, useI18n, type TextKey } from '../domain/i18n';
import type { Command, Device } from '../domain/input';
import { reveal } from '../domain/scroll';
import type { AppSettings } from '../domain/settings';
import { fits, nextSpot, showCode, sortOffers, type Spot, type TradeAnswer, type TradeMon, type TradeNotice, type TradeOffer, type TradeSlot, type TradeView, type TradeWant } from '../domain/trade';
import { Ask, type AskHandle } from './Ask';
import type { PanelHandle } from './BankPanel';
import { Gender } from './MonCard';
import { MonColumn } from './MonSheet';
import { NameEntry } from './NameEntry';
import { Picker, type PickerHandle } from './Picker';
import { SpeciesIcon } from './PokemonIcon';
import { keyNames, Panel, type Hint } from './ui';
import { useFollow } from './useList';

export type AskTrade = (action: string, options?: object) => Promise<TradeAnswer>;
type T = ReturnType<typeof useI18n>['t'];
type Mode = 'friend' | 'wonder' | 'gts';
type Page = 'see' | 'ask' | 'mine';
type Dialog = { type: 'code' } | { type: 'name' } | { type: 'species' } | { type: 'ask'; question: string; note?: string; yes: string; run: () => void };
/** Escolhendo um Pokémon das caixas: quem serve e o que fazer com ele. */
interface Choosing { title: string; allow: (mon: PokemonInfo) => boolean; none: string; run: (slot: TradeSlot, mon: PokemonInfo) => void }

const MODES: Mode[] = ['friend', 'wonder', 'gts'];
const MODE_TEXT: Record<Mode, [TextKey | null, TextKey]> = { friend: ['tradeFriend', 'tradeFriendNote'], wonder: ['tradeWonder', 'tradeWonderNote'], gts: [null, 'tradeGtsNote'] };

/** O que dizer de um aviso das trocas. */
export function noticeText(notice: TradeNotice, t: T) {
  const values = { name: notice.name || t('tradeNoName'), pokemon: notice.mon?.nickname ?? '', sent: notice.sent?.nickname ?? '', box: String((notice.place ?? 0) + 1) };
  return isTextKey(notice.key) ? t(notice.key, values) : '';
}

function Face({ mon, name, children }: { mon: TradeMon | PokemonInfo; name: string; children?: ReactNode }) {
  const { t } = useI18n();
  return (
    <span className="trade-face">
      <SpeciesIcon species={mon.species} name={name} form={mon.form ?? undefined} shiny={mon.shiny} />
      <span><strong>{name}{mon.shiny && ' ✨'} <Gender value={mon.gender} /></strong><small>{children ?? `${t('level')} ${mon.level}`}</small></span>
    </span>
  );
}

export function TradePanel({ ref, settings, device, view, ask, onHints }: {
  ref: Ref<PanelHandle>; settings: AppSettings; device: Device; view: TradeView | null; ask: AskTrade; onHints: (hints: Hint[] | null) => void;
}) {
  const { t } = useI18n();
  const { paths, language } = settings;
  const [mode, setMode] = useState<Mode>('friend');
  const [page, setPage] = useState<Page>('see');
  const [boxes, setBoxes] = useState<SavedBoxes | null>(null);
  const [names, setNames] = useState<DexOverview['species']>([]);
  const [box, setBox] = useState(0);
  const [choosing, setChoosing] = useState<Choosing | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [want, setWant] = useState<TradeWant>({ species: 0, minLevel: 1, shiny: false });
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState('');
  const root = useRef<HTMLElement>(null);
  const front = useRef<AskHandle & PickerHandle>(null);

  const load = useCallback(() => { void window.launcher?.boxes({ paths, language, gameId: LAUNCHER_BOXES }).then(setBoxes); }, [paths, language]);
  useEffect(load, [load]);
  useEffect(() => window.launcher?.onTrade?.(({ kind }) => { if (kind === 'boxes') load(); }), [load]);
  useEffect(() => { void window.launcher?.dex({ paths, language }).then(next => setNames(next?.species ?? [])); }, [paths, language]);
  const nameOf = useMemo(() => { const known = new Map(names.map(entry => [entry.species, entry.name])); return (species: number) => known.get(species) ?? `#${species}`; }, [names]);
  const owned = useMemo(() => (boxes?.boxes ?? []).flatMap(entry => entry.mons), [boxes]);
  const offers = useMemo(() => sortOffers(view?.offers ?? [], owned), [view?.offers, owned]);
  const mine = (view?.pending ?? []).filter(trade => trade.kind !== 'friend' || trade.state === 'sent');
  const online = view?.online === true;

  useEffect(() => { if (view?.notice && view.notice.key !== 'tradeInvited') setMessage(noticeText(view.notice, t)); }, [view?.notice?.at, view?.notice?.key]);
  // Alguém chamou, ou a sala abriu: mostra na hora.
  useEffect(() => { if (view?.room || view?.invites.length) setMode('friend'); }, [Boolean(view?.room), view?.invites.length]);
  useEffect(() => { if (online && mode === 'gts') void ask('browse', { on: true }); }, [online, mode]);
  // A troca começou, ou a sala fechou, com a pergunta de sair aberta: ela não vale mais.
  useEffect(() => { if (mode === 'friend') setDialog(now => (now?.type === 'ask' ? null : now)); }, [Boolean(view?.room), view?.room?.trading]);
  const [late, setLate] = useState(false);
  useEffect(() => {
    setLate(false);
    if (!online || view?.connected) return;
    const timer = window.setTimeout(() => setLate(true), 5000);
    return () => window.clearTimeout(timer);
  }, [online, view?.connected]);
  // A sala fechou enquanto se escolhia alguém para ela.
  useEffect(() => { if (!view?.room && mode === 'friend') setChoosing(null); }, [Boolean(view?.room), mode]);

  const run = async (action: string, options?: object) => {
    if (busy) return false;
    setBusy(true);
    setMessage('');
    try {
      const answer = await ask(action, options);
      if (answer.ok) return true;
      const key = `trade_${answer.error}`;
      setMessage(isTextKey(key) ? t(key) : answer.error && isTextKey(answer.error) ? t(answer.error) : t('trade_UNEXPECTED'));
    } catch { setMessage(t('trade_UNEXPECTED')); } finally { setBusy(false); }
    return false;
  };

  // ------------------------------------------------ seleção: anda pelo que está à mostra
  const spots = (): Spot[] => [...root.current?.querySelectorAll<HTMLElement>('[data-nav]:not(:disabled)') ?? []].map(element => {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    return { key: element.dataset.nav!, left, top, right, bottom };
  });
  useLayoutEffect(() => {
    const items = [...root.current?.querySelectorAll<HTMLElement>('[data-nav]:not(:disabled)') ?? []];
    if (items.length === 0 || items.some(item => item.dataset.nav === active)) return;
    const first = items.filter(item => item.dataset.first !== undefined);
    setActive((first.find(item => item.closest('.trade-main')) ?? first[0] ?? items[0]).dataset.nav!);
  });
  useEffect(() => reveal(root.current?.querySelector(`[data-nav="${active}"]`)), [active]);
  useFollow(root, (_, item) => { if (item.dataset.nav) setActive(item.dataset.nav); });
  const nav = (key: string, act: () => void, className = '') => ({
    type: 'button' as const, tabIndex: -1, 'data-nav': key, className: `${className} ${active === key ? 'is-active' : ''}`, onClick: () => { setActive(key); act(); },
  });

  const flip = (step: number) => { const count = boxes?.boxes.length ?? 0; if (count > 0) setBox(now => (now + step + count) % count); };
  const back = () => {
    if (choosing) { setChoosing(null); return; }
    if (view?.room?.trading) return; // já começou: vai até o fim
    if (view?.room) { setDialog({ type: 'ask', question: `${t('tradeLeave')}?`, note: t('tradeLeaveNote'), yes: t('tradeLeave'), run: () => void run('leave') }); return; }
    if (view?.calling) { void run('hangUp'); return; }
    if (!active.startsWith('mode-')) setActive(`mode-${mode}`);
  };
  useImperativeHandle(ref, () => ({
    editing: () => dialog !== null,
    command(command: Command) {
      if (dialog) { front.current?.command(command); return; }
      if (command === 'back') { back(); return; }
      if (choosing && (command === 'boxNext' || command === 'boxPrevious')) { flip(command === 'boxNext' ? 1 : -1); return; }
      if (command === 'confirm') { root.current?.querySelector<HTMLElement>(`[data-nav="${active}"]`)?.click(); return; }
      if (command !== 'left' && command !== 'right' && command !== 'up' && command !== 'down') return;
      const all = spots(), from = all.find(spot => spot.key === active);
      const next = from && nextSpot(all, from, command);
      if (next) setActive(next);
    },
  }));
  useEffect(() => {
    if (dialog?.type === 'name' || dialog?.type === 'code') { onHints([]); return; }
    onHints([
      { keys: ['←', '→', '↑', '↓'], label: t('hintNavigate') }, { keys: keyNames(device, [0], ['Enter']), label: t('navSelect') },
      ...(choosing ? [{ keys: keyNames(device, [6, 7], ['A', 'D']), label: t('tradeFlipBox'), onClick: () => flip(1) }] : []),
      { keys: keyNames(device, [1], ['Esc']), label: t('hintBack') },
    ]);
  }, [dialog, choosing === null, device, language, boxes]);

  // ------------------------------------------------------------------ as partes
  const pick = (next: Choosing) => {
    setChoosing(next);
    // Já abre na primeira caixa com alguém que serve.
    const first = boxes?.boxes.findIndex(entry => entry.mons.some(next.allow)) ?? -1;
    if (first >= 0 && !boxes?.boxes[box]?.mons.some(next.allow)) setBox(first);
    setActive('');
  };
  const choice = (wanted: Choosing) => {
    const shown = boxes?.boxes[box];
    const some = owned.some(wanted.allow);
    const at = shown?.mons.find(mon => active === `slot-${mon.index}`);
    return (
      <Panel title={wanted.title} className="trade-choice" aside={<button {...nav('choice-back', () => setChoosing(null), 'trade-button')}>{t('cancel')}</button>}>
        {!some ? <p className="card-empty">{owned.length === 0 ? t('tradeBoxEmpty') : wanted.none}</p> : (
          <div className="trade-choosing">
            <div>
              <p className="trade-box"><button {...nav('box-previous', () => flip(-1), 'trade-button')} aria-label={t('previous')}>‹</button><strong>{shown?.named ? shown.name : t('launcherBox', { number: String(box + 1) })}</strong><button {...nav('box-next', () => flip(1), 'trade-button')} aria-label={t('next')}>›</button></p>
              <div className="trade-grid">
                {Array.from({ length: shown?.size ?? 30 }, (_, index) => {
                  const mon = shown?.mons.find(entry => entry.index === index);
                  if (!mon) return <span key={index} className="slot" />;
                  const able = wanted.allow(mon);
                  return <button key={index} {...nav(`slot-${index}`, () => wanted.run({ box, index }, mon), 'slot')} disabled={!able} data-first={able || undefined}><SpeciesIcon species={mon.species} name={mon.nickname} form={mon.form ?? undefined} shiny={mon.shiny} /><small>{mon.level}</small></button>;
                })}
              </div>
            </div>
            <div className="trade-sheet">{at && <MonColumn mon={at} />}</div>
          </div>
        )}
      </Panel>
    );
  };
  const notEgg = (mon: PokemonInfo) => !mon.egg;

  const friendMode = () => {
    const room = view!.room;
    if (room) {
      const name = room.name || t('tradeNoName');
      const waiting = room.trading;
      return (
        <Panel title={t('tradeRoom', { name })} aside={<button {...nav('leave', () => void run('leave'), 'trade-button')} disabled={waiting}>{t('tradeLeave')}</button>}>
          <div className="trade-table">
            <section data-ready={room.ready || undefined}>
              <h3>{t('tradeYouGive')}</h3>
              <div className="trade-sheet">{room.mine && <MonColumn mon={room.mine} />}</div>
              <button {...nav('offer', () => pick({ title: t('tradeYouGive'), allow: () => true, none: '', run: slot => { setChoosing(null); void run('offer', { slot }); } }), 'trade-button')} disabled={waiting} data-first={!room.mine || undefined}>{t(room.mine ? 'tradePickOther' : 'tradePick')}</button>
            </section>
            <section data-ready={room.theirsReady || undefined}>
              <h3>{t('tradeYouGet')}</h3>
              <div className="trade-sheet">{room.theirs ? <MonColumn mon={room.theirs} /> : <p className="card-empty">{t('tradeWaitOffer', { name })}</p>}</div>
              <p className="trade-state">{room.theirsReady ? t('tradeTheirsReady', { name }) : ''}</p>
            </section>
          </div>
          <button {...nav('ready', () => void run('ready', { on: !room.ready }), 'trade-button is-main')} disabled={waiting || !room.mine || !room.theirs} data-first>{t(waiting ? 'tradeTrading' : room.ready ? 'tradeUnconfirm' : 'tradeConfirm')}</button>
          <p className="trade-state">{waiting ? t('tradeTradingNote') : room.ready && !room.theirsReady ? t('tradeWaitReady', { name }) : ''}</p>
        </Panel>
      );
    }
    return (
      <Panel title={t('tradeFriend')}>
        {view!.invites.map(invite => (
          <div key={invite.id} className="trade-invite">
            <span><strong>{t('tradeInvite', { name: invite.name || t('tradeNoName') })}</strong><small>{showCode(invite.code)}</small></span>
            <button {...nav(`yes-${invite.id}`, () => void run('answer', { id: invite.id, yes: true }), 'trade-button is-main')} data-first>{t('tradeJoin')}</button>
            <button {...nav(`no-${invite.id}`, () => void run('answer', { id: invite.id, yes: false }), 'trade-button')}>{t('tradeDecline')}</button>
          </div>
        ))}
        {view!.calling ? (
          <div className="trade-wait"><i className="trade-ball" /><p>{t('tradeCalling')}</p><button {...nav('hang', () => void run('hangUp'), 'trade-button')}>{t('cancel')}</button></div>
        ) : (
          <>
            <button {...nav('code', () => setDialog({ type: 'code' }), 'trade-button is-main')}>{t('tradeEnterCode')}</button>
            <h3>{t('tradeFriends')}</h3>
            {view!.friends.length === 0 ? <p className="card-empty">{t('tradeNoFriends')}</p> : (
              <div className="rows trade-friends">{view!.friends.map(friend => <button key={friend.code} {...nav(`friend-${friend.code}`, () => void run('call', { code: friend.code }), 'row')}><span>{friend.name || t('tradeNoName')}</span><strong>{showCode(friend.code)}</strong></button>)}</div>
            )}
          </>
        )}
      </Panel>
    );
  };

  const wonderMode = () => {
    const sent = view!.pending.find(trade => trade.kind === 'wonder');
    const waiting = view!.wonder?.mon ?? sent?.mon;
    return (
      <Panel title={t('tradeWonder')}>
        {waiting ? (
          <div className="trade-wait">
            <i className="trade-ball" /><Face mon={waiting} name={waiting.nickname} /><h3>{sent ? t('tradeTrading') : t('wonderWaiting')}</h3><p>{sent ? `${t('tradeTradingNote')} ${t('wonderTryStopNote')}` : t('wonderWaitingNote')}</p>
            <button {...nav('wonder-stop', () => void run('wonderStop'), 'trade-button')}>{t(sent ? 'wonderTryStop' : 'wonderStop')}</button>
          </div>
        ) : (
          <div className="trade-wait">
            <p>{t('tradeWonderNote')}</p>
            <button {...nav('wonder', () => pick({ title: t('wonderStart'), allow: notEgg, none: t('tradeBoxEmpty'), run: (slot, mon) => setDialog({ type: 'ask', question: t('wonderSend', { pokemon: mon.nickname }), note: t('wonderSendNote'), yes: t('wonderGo'), run: () => { setChoosing(null); void run('wonder', { slot }); } }) }), 'trade-button is-main')}>{t('wonderStart')}</button>
          </div>
        )}
      </Panel>
    );
  };

  const wantText = (wanted: TradeWant) => `${wanted.minLevel > 1 ? t('gtsFrom', { level: String(wanted.minLevel) }) : t('gtsAny')}${wanted.shiny ? ' ✨' : ''}`;
  const respond = (offer: TradeOffer) => {
    const name = nameOf(offer.want.species), other = nameOf(offer.mon.species);
    pick({
      title: `${t('gtsWants')}: ${name} · ${wantText(offer.want)}`, allow: mon => fits(mon, offer.want), none: t('gtsNotWanted', { name }),
      run: (slot, mon) => setDialog({ type: 'ask', question: t('gtsSend', { pokemon: mon.nickname, other }), note: t('gtsSendNote', { pokemon: mon.nickname }), yes: t('tradeGo'), run: () => { setChoosing(null); void run('propose', { id: offer.id, slot }); } }),
    });
  };
  const gtsMode = () => (
    <Panel title="GTS">
      <div className="trade-pages">
        {([['see', t('gtsSee')], ['ask', t('gtsAsk')], ['mine', t('gtsMine', { count: String(mine.length) })]] as [Page, string][]).map(([id, label]) => (
          <button key={id} {...nav(`page-${id}`, () => { setPage(id); setMessage(''); }, 'trade-button')} aria-current={page === id}>{label}</button>
        ))}
      </div>
      {page === 'see' && (offers.length === 0 ? <p className="card-empty">{t('gtsNone')}</p> : (
        <div className="rows trade-offers">{offers.map(({ offer, have }) => (
          <button key={offer.id} {...nav(`offer-${offer.id}`, () => respond(offer), 'row')}>
            <em>{t('gtsGives')}</em><Face mon={offer.mon} name={nameOf(offer.mon.species)} />
            <em>{t('gtsWants')}</em><Face mon={{ species: offer.want.species, level: 1, shiny: offer.want.shiny }} name={nameOf(offer.want.species)}>{wantText(offer.want)}</Face>
            <b data-none={!have || undefined}>{t(have ? 'gtsHave' : 'gtsHaveNot')}</b>
          </button>
        ))}</div>
      ))}
      {page === 'ask' && (
        <div className="trade-form">
          <button {...nav('want-species', () => setDialog({ type: 'species' }), 'row')}><span>{t('gtsWhich')}</span>{want.species > 0 ? <Face mon={{ species: want.species, level: 1, shiny: want.shiny }} name={nameOf(want.species)}>{wantText(want)}</Face> : <strong>{t('gtsChoose')}</strong>}</button>
          <p className="row"><span>{t('gtsLevel')}</span>
            {[-10, -1].map(step => <button key={step} {...nav(`level${step}`, () => setWant({ ...want, minLevel: Math.max(1, want.minLevel + step) }), 'trade-button')}>−{-step}</button>)}
            <strong>{want.minLevel}</strong>
            {[1, 10].map(step => <button key={step} {...nav(`level+${step}`, () => setWant({ ...want, minLevel: Math.min(100, want.minLevel === 1 && step === 10 ? 10 : want.minLevel + step) }), 'trade-button')}>+{step}</button>)}
          </p>
          <button {...nav('want-shiny', () => setWant({ ...want, shiny: !want.shiny }), 'row')} role="switch" aria-checked={want.shiny}><span>{t('gtsShiny')}</span><strong>{t(want.shiny ? 'on' : 'off')}</strong></button>
          <button {...nav('want-give', () => pick({
            title: t('gtsGive'), allow: notEgg, none: t('tradeBoxEmpty'),
            run: (slot, mon) => { setChoosing(null); void run('deposit', { slot, want }).then(done => { if (done) { setPage('mine'); setMessage(t('gtsPosted', { pokemon: mon.nickname })); } }); },
          }), 'trade-button is-main')} disabled={want.species === 0}>{t('gtsGive')}</button>
        </div>
      )}
      {page === 'mine' && (mine.length === 0 ? <p className="card-empty">{t('gtsNoMine')}</p> : (
        <div className="rows trade-offers">{mine.map(trade => (
          <div key={trade.id} className="row">
            <Face mon={trade.mon} name={trade.mon.nickname} />
            {trade.want ? <><em>{t('gtsWants')}</em><Face mon={{ species: trade.want.species, level: 1, shiny: trade.want.shiny }} name={nameOf(trade.want.species)}>{wantText(trade.want)}</Face></>
              : trade.wanted ? <><em>{t('gtsWants')}</em><Face mon={trade.wanted} name={nameOf(trade.wanted.species)} /></> : null}
            <b>{t(trade.state === 'cancelling' || trade.state === 'returning' ? 'gtsCancelling' : trade.state === 'listed' ? 'gtsListed' : 'gtsSent')}</b>
            <button {...nav(`back-${trade.id}`, () => void run('withdraw', { id: trade.id }), 'trade-button')} disabled={!['listed', 'sent'].includes(trade.state)}>{t('gtsWithdraw')}</button>
          </div>
        ))}</div>
      ))}
    </Panel>
  );

  const [copied, setCopied] = useState(false);
  const copy = () => {
    // A área de transferência pelo navegador é bloqueada no launcher; o jeito antigo não pede permissão.
    const field = Object.assign(document.createElement('textarea'), { value: showCode(view!.code) });
    document.body.append(field);
    field.select();
    setCopied(document.execCommand('copy'));
    field.remove();
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <section ref={root} className="trade" data-testid="trade" aria-label={t('trades')} onMouseDown={event => { if (!(event.target instanceof HTMLTextAreaElement)) event.preventDefault(); }}>
      {!view ? <p className="bank-empty">{t('bankLoading')}</p> : !online ? (
        <Panel title={t('trades')} className="trade-intro">
          <p>{t('tradeIntro')}</p><p>{t('tradeIntroHow')}</p><p>{t('tradeIntroPrivacy')}</p>
          <button {...nav('connect', () => (view.name ? void run('online', { on: true }) : setDialog({ type: 'name' })), 'trade-button is-main')}>{t('tradeConnect')}</button>
        </Panel>
      ) : (
        <div className="trade-body">
          <aside>
            <Panel title={t('tradeYourCode')} aside={<span className="trade-light" data-on={view.connected || undefined}>{t(view.connected ? 'tradeConnected' : 'tradeConnecting')}</span>}>
              <p className="trade-code" data-testid="trade-code">{showCode(view.code)}</p>
              <p className="trade-pages">
                <button {...nav('copy', copy, 'trade-button')}>{t(copied ? 'tradeCopied' : 'tradeCopy')}</button>
                <button {...nav('name', () => setDialog({ type: 'name' }), 'trade-button')}>{view.name || t('tradeNoName')} ✎</button>
              </p>
            </Panel>
            <div className="trade-modes">
              {MODES.map(id => {
                const [title, note] = MODE_TEXT[id];
                return <button key={id} {...nav(`mode-${id}`, () => { setMode(id); setChoosing(null); setMessage(''); }, 'panel trade-mode')} aria-current={mode === id} data-first={mode === id || undefined}><strong>{title ? t(title) : 'GTS'}</strong><small>{t(note)}</small></button>;
              })}
            </div>
            <Panel title={t('tradeHistory')} className="trade-history">
              {view.history.length === 0 ? <p className="card-empty">{t('tradeNoHistory')}</p> : view.history.slice(0, 6).map(entry => (
                <p key={entry.at}><SpeciesIcon species={entry.sent.species} name={entry.sent.nickname} form={entry.sent.form ?? undefined} shiny={entry.sent.shiny} />→<SpeciesIcon species={entry.got.species} name={entry.got.nickname} form={entry.got.form ?? undefined} shiny={entry.got.shiny} /><span>{entry.got.nickname}{entry.name ? ` · ${entry.name}` : ''}</span></p>
              ))}
              <button {...nav('offline', () => void run('online', { on: false }), 'trade-button')}>{t('tradeDisconnect')}</button>
            </Panel>
          </aside>
          <div className="trade-main">
            {choosing ? choice(choosing) : mode === 'friend' ? friendMode() : mode === 'wonder' ? wonderMode() : gtsMode()}
            <p className="trade-message" role="status">{message || (late ? t('tradeNotYet') : '')}</p>
          </div>
        </div>
      )}
      {dialog?.type === 'name' && <NameEntry ref={front} device={device} title={t('tradeYourName')} value={view?.name ?? ''} max={12} optional={false} onBack={() => setDialog(null)} onDone={name => { setDialog(null); void run('name', { name }).then(done => { if (done && !online) void ask('online', { on: true }); }); }} />}
      {dialog?.type === 'code' && <NameEntry ref={front} device={device} title={t('tradeEnterCode')} value="" max={16} digits tip={t('tradeCodeTip')} optional={false} onBack={() => setDialog(null)} onDone={code => { setDialog(null); void run('call', { code }); }} />}
      {dialog?.type === 'species' && (
        <div className="bank-ask" role="dialog" aria-label={t('gtsWhich')}><div className="trade-species"><h3>{t('gtsWhich')}</h3>
          <Picker ref={front} device={device} start={want.species} items={names.map(entry => ({ id: entry.species, label: entry.name, icon: <SpeciesIcon species={entry.species} name="" /> }))} onBack={() => setDialog(null)} onPick={species => { setWant({ ...want, species }); setDialog(null); }} />
          <p className="bank-answers"><button type="button" tabIndex={-1} onClick={() => setDialog(null)}>{t('cancel')}</button></p>
        </div></div>
      )}
      {dialog?.type === 'ask' && <Ask ref={front} question={dialog.question} note={dialog.note} yes={dialog.yes} ready onNo={() => setDialog(null)} onYes={() => { setDialog(null); dialog.run(); }} />}
    </section>
  );
}
