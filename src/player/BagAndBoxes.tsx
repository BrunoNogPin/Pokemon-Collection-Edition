import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import type { BagItem, CompanionData, GiveResult, WantedItem } from '../domain/bridge';
import { isTextKey, useI18n } from '../domain/i18n';
import { tabStep, type Command, type Device } from '../domain/input';
import { Amount } from '../components/Amount';
import { Ask, type AskHandle } from '../components/Ask';
import { Picker, pickerHints, type PickerHandle } from '../components/Picker';
import { isLong, pageStep, shownSize } from '../domain/bank';
import { MonCard } from '../components/MonCard';
import { MonSheet, otherCard, type SheetCard } from '../components/MonSheet';
import { PokemonIcon } from '../components/PokemonIcon';
import { HintBar, ItemIcon, keyNames, Panel, Tabs, type Hint } from '../components/ui';
import { useList } from '../components/useList';
import { SavedNote } from './TeamSide';

interface ViewProps {
  ref: Ref<{ command: (command: Command) => void }>;
  data: CompanionData | null | undefined;
  device: Device;
  onBack: () => void;
}

const COLUMNS = { bag: 2, boxes: 6 };
const wrap = (index: number, count: number) => (count ? (index + count) % count : 0);

/** Sem dados: ainda lendo, ou nada salvo dentro do jogo. */
function Missing({ data }: { data: CompanionData | null | undefined }) {
  const { t } = useI18n();
  return data ? null : <p className="card-empty">{t(data === null ? 'compNoSave' : 'bankMoving')}</p>;
}

/** Quantidades mudadas nesta pausa: "bolso id" e o número novo. */
export type BagChanges = ReadonlyMap<string, number>;
const changeKey = (type: string, id: number) => `${type} ${id}`;
/** Bolso de mentira do dinheiro, no pedido ao leitor de saves. */
const MONEY = 'Money';
/** Depois deste tempo sem mexer, as mudanças vão para o jogo. */
const GIVE_AFTER_MS = 500;

interface BagProps extends ViewProps {
  /** Cheat: manda as quantidades novas para o jogo. */
  onGive: (items: WantedItem[]) => Promise<GiveResult>;
  /** 3DS e Switch: o jogo precisa reabrir do último save para receber os itens. */
  reopens: boolean;
  changes: BagChanges;
  onChanges: (update: (current: BagChanges) => BagChanges) => void;
}

/** Mochila, um bolso por vez, com o item que cada Pokémon da equipe segura ao lado. Com cheats, as quantidades mudam. */
export function Bag({ ref, data, device, onBack, onGive, reopens, changes, onChanges }: BagProps) {
  const { language, t } = useI18n();
  const [pocketAt, setPocket] = useState(0);
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState('');
  const [asking, setAsking] = useState(false);
  /** Incluindo um item: a lista dos que faltam no bolso. */
  const [adding, setAdding] = useState(false);
  /** Item cuja quantidade está sendo escolhida. */
  const [setting, setSetting] = useState<BagItem | null>(null);
  const [rich, setRich] = useState(false);
  const ask = useRef<AskHandle>(null);
  const picker = useRef<PickerHandle>(null);
  const waiting = useRef(new Map<string, WantedItem>());
  const timer = useRef(0);
  const pockets = data?.bag ?? [];
  const pocket = pockets[pocketAt];
  const cheating = pockets.some(({ items }) => items.some(item => item.id > 0));
  const editable = cheating && (reopens || data?.live === true);
  const changed = (item: BagItem) => (item.id ? changes.get(changeKey(pocket!.type, item.id)) : undefined);
  const countOf = (item: BagItem) => changed(item) ?? item.count;
  // Os que a pessoa tem, e no fim os incluídos agora.
  const all = pocket?.items ?? [];
  const items = [...all.filter(item => item.count > 0), ...all.filter(item => item.count === 0 && changed(item) !== undefined)];
  const missing = useMemo(() => (pocket?.items ?? []).filter(item => item.count === 0 && item.id > 0).sort((a, b) => a.name.localeCompare(b.name, language)), [pocket, language]);
  /** Com cheats, a primeira casa é a de incluir. */
  const adds = editable && missing.length > 0 ? 1 : 0;
  /** E a do dinheiro, que não é de bolso nenhum. */
  const first = adds + (editable && data?.maxMoney ? 1 : 0);
  const money: BagItem = { name: t('money'), id: 1, count: data?.money ?? 0, max: data?.maxMoney ?? 0 };
  const wealth = changes.get(changeKey(MONEY, 1)) ?? money.count;
  const list = useList<HTMLUListElement>(index, setIndex);
  const open = (next: number) => { setPocket(wrap(next, pockets.length)); setIndex(0); setAdding(false); };

  const give = useRef(onGive);
  give.current = onGive;
  const flush = async () => {
    window.clearTimeout(timer.current);
    const sent = [...waiting.current.values()];
    waiting.current.clear();
    if (sent.length === 0) return;
    const result = await give.current(sent);
    if (result.ok && result.full === 0) return;
    // O que não entrou volta ao número de antes.
    onChanges(current => new Map([...current].filter(([key]) => !sent.some(({ type, id }) => changeKey(type, id) === key))));
    setStatus(t(result.ok ? 'bagFull' : result.error === 'NOT_LIVE' ? 'bagNotLive' : 'bagFailed', { count: result.ok ? result.full : 0 }));
  };
  // Fechou o menu com algo por mandar: vai agora. No 3DS e no Switch, só com a confirmação.
  useEffect(() => () => { if (!reopens) void flush(); }, [reopens]);

  const change = (item: BagItem, count: number, type = pocket?.type) => {
    if (!type) return;
    if (count === (type === MONEY ? wealth : countOf(item))) return;
    const key = changeKey(type, item.id);
    setStatus('');
    onChanges(current => new Map(current).set(key, count));
    waiting.current.set(key, { type, id: item.id, count });
    window.clearTimeout(timer.current);
    if (!reopens) timer.current = window.setTimeout(() => void flush(), GIVE_AFTER_MS);
  };
  const set = (item: BagItem | undefined) => { if (editable && item?.id) setSetting(item); };
  const settle = (count: number) => {
    if (rich) { setRich(false); change(money, count, MONEY); return; }
    if (!setting) return;
    change(setting, count);
    setSetting(null);
    if (!adding) return;
    setAdding(false);
    const known = items.findIndex(item => item.id === setting.id);
    setIndex(count === 0 && known < 0 ? 0 : first + (known < 0 ? items.length : known));
  };
  const leave = () => { if (reopens && waiting.current.size > 0) setAsking(true); else onBack(); };
  const discard = () => { waiting.current.clear(); onChanges(() => new Map()); setAsking(false); onBack(); };
  useImperativeHandle(ref, () => ({
    command(command) {
      if (asking || setting || rich) { ask.current?.command(command); return; }
      if (adding) { picker.current?.command(command); return; }
      const step = ({ left: -1, right: 1, up: -COLUMNS.bag, down: COLUMNS.bag } as Partial<Record<Command, number>>)[command];
      if (command === 'back') leave();
      else if (command === 'confirm') { if (index >= first) set(items[index - first]); else if (index < adds) setAdding(true); else setRich(true); }
      else if (command === 'restart' && adds) setAdding(true);
      else if (tabStep(command)) open(pocketAt + tabStep(command));
      else if (step && index + step >= 0 && index + step < items.length + first) setIndex(index + step);
    },
  }));
  const chosen = items[index - first];
  const changing: Hint[] = [
    ...(first > adds && index === adds ? [{ keys: keyNames(device, [0], ['Enter']), label: t('money'), onClick: () => setRich(true) }] : []),
    ...(editable && chosen?.id ? [{ keys: keyNames(device, [0], ['Enter']), label: t('itemAmount'), onClick: () => set(chosen) }] : []),
    ...(adds ? [{ keys: keyNames(device, [3], ['R']), label: t('itemAdd'), onClick: () => setAdding(true) }] : []),
  ];
  const close: Hint = { keys: keyNames(device, [1], ['Esc']), label: t('back'), onClick: adding ? () => setAdding(false) : leave };
  return (
    <section className="menu" data-testid="bag" data-page="bag">
      <div className="menu-side">
        <h2 className="side-title">{t('bagHolding')}</h2>
        <Missing data={data} />
        <ul className="cards">
          {data?.party.map(mon => (
            <li key={mon.index}><MonCard mon={mon} active={false}><span className="card-note">{mon.item ? <><ItemIcon name={mon.item} />{mon.item}</> : t('noItem')}</span></MonCard></li>
          ))}
        </ul>
        <SavedNote data={data} />
      </div>
      <div className="menu-content">
        <Tabs
          tabs={pockets.map(({ type }, id) => { const key = `pocket_${type}`; return { id: String(id), label: isTextKey(key) ? t(key) : type }; })}
          active={String(pocketAt)} keys={keyNames(device, [4, 5], ['Q', 'E'])} onTab={id => open(Number(id))} onStep={step => open(pocketAt + step)}
        />
        {data && (
          <Panel title={t(adding ? 'itemAdd' : 'compBag')} aside={!adding && items.length > 0 && t('bagCount', { count: items.filter(item => countOf(item) > 0).length })} className="is-tall">
            {pockets.length === 0 ? <p>{t('compEmptyBag')}</p> : adding ? (
              <Picker
                ref={picker} device={device} paused={setting !== null} onBack={() => setAdding(false)}
                items={missing.map(item => ({ id: item.id, label: item.name, icon: <ItemIcon name={item.name} />, note: countOf(item) ? `×${countOf(item)}` : undefined }))}
                onPick={id => set(missing.find(item => item.id === id))}
              />
            ) : (
              <ul ref={list} className="rows bag-items">
                {adds > 0 && (
                  <li>
                    <button type="button" tabIndex={-1} className={`row bag-add ${index === 0 ? 'is-active' : ''}`} onClick={() => setAdding(true)}><b>+</b><span>{t('itemAdd')}</span></button>
                  </li>
                )}
                {first > adds && (
                  <li>
                    <button type="button" tabIndex={-1} className={`row bag-add bag-money ${index === adds ? 'is-active' : ''}`} onClick={() => { setIndex(adds); setRich(true); }}><b>₽</b><span>{t('money')}</span><strong>{wealth.toLocaleString(language)}</strong></button>
                  </li>
                )}
                {items.map((item, at) => {
                  const position = at + first;
                  const count = countOf(item);
                  const active = position === index;
                  return (
                    <li key={item.id || `${item.name}-${position}`}>
                      <button type="button" tabIndex={-1} className={`row ${active ? 'is-active' : ''}`} data-dim={count === 0} onClick={() => (active ? set(item) : setIndex(position))}>
                        <ItemIcon name={item.name} /><span>{item.name}</span><strong>{`×${count}`}</strong>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        )}
        {status ? <p className="notice" role="alert">{status}</p> : cheating && <p className="notice">{t(!editable ? 'bagNotLive' : reopens ? 'bagReopenNote' : 'bagCheatNote')}</p>}
      </div>
      <HintBar device={device} hints={adding ? [...pickerHints(t, device, false), close] : [...changing, { keys: keyNames(device, [4, 5], ['Q', 'E']), label: t('navPocket') }, close]} />
      {rich && <Amount ref={ask} device={device} near=".bag-money" title={t('money')} value={wealth} max={money.max} onDone={settle} onBack={() => setRich(false)} />}
      {setting && <Amount ref={ask} device={device} near=".menu-content .row.is-active" title={setting.name} value={countOf(setting) || 1} max={setting.max} onDone={settle} onBack={() => setSetting(null)} />}
      {asking && <Ask ref={ask} question={t('bagAsk')} note={t('bagAskNote')} yes={t('bagReopen')} no={t('bagDiscard')} onYes={() => { setAsking(false); void flush(); }} onNo={discard} />}
    </section>
  );
}

/** Caixas do PC como estão no jogo, com a ficha do escolhido. Só para consulta: mover é no Bank, com o jogo fechado. */
export function Boxes({ ref, data, device, onBack }: ViewProps) {
  const { t } = useI18n();
  const [boxAt, setBox] = useState(0);
  const [card, setCard] = useState<SheetCard>('summary');
  const [side, setSide] = useState<'grid' | 'party'>('grid');
  const [index, setIndex] = useState(0);
  const boxes = data?.boxes ?? [];
  const party = data?.party ?? [];
  const box = boxes[boxAt];
  const long = box !== undefined && isLong(box);
  const size = box ? shownSize(box) : 0;
  const mons = useMemo(() => new Map(box?.mons.map(mon => [mon.index, mon])), [box]);
  /** Casa de onde a seleção saiu para a equipe. */
  const left = useRef(0);
  const goTo = (next: 'grid' | 'party', at = 0) => { if (side === 'grid') left.current = index; setSide(next); setIndex(at); };
  const list = useList<HTMLUListElement>(`${side} ${index}`, position => goTo('grid', position));
  const turn = (step: number) => {
    if (box && long) goTo('grid', pageStep(box, side === 'grid' ? index : left.current, step));
    else { setBox(wrap(boxAt + step, boxes.length)); setIndex(0); setSide('grid'); }
  };
  const chosen = side === 'party' ? party[index] : mons.get(index);
  useImperativeHandle(ref, () => ({
    command(command) {
      const columns = side === 'grid' ? COLUMNS.boxes : 1;
      const count = side === 'grid' ? size : party.length;
      const column = index % columns;
      if (command === 'back') onBack();
      else if (command === 'confirm') setCard(otherCard(card));
      else if (tabStep(command)) turn(tabStep(command));
      else if (command === 'left') { if (side === 'grid' && column > 0) setIndex(index - 1); else if (side === 'grid' && party.length) goTo('party', Math.min(party.length - 1, Math.floor(index / columns))); }
      else if (command === 'right') { if (side === 'party') { if (box) goTo('grid', long ? left.current : Math.min(index * COLUMNS.boxes, size - COLUMNS.boxes)); } else if (column < columns - 1 && index + 1 < count) setIndex(index + 1); }
      else if (command === 'up' && index - columns >= 0) setIndex(index - columns);
      else if (command === 'down' && index + columns < count) setIndex(index + columns);
    },
  }));
  return (
    <section className="menu menu-boxes" data-testid="boxes" data-page="boxes">
      <div className="menu-side">
        <h2 className="side-title">{t('party')}</h2>
        <Missing data={data} />
        <ul className="cards">
          {party.map((mon, position) => <li key={mon.index}><MonCard mon={mon} active={side === 'party' && position === index} onClick={() => goTo('party', position)} /></li>)}
        </ul>
        <SavedNote data={data} />
      </div>
      <div className="menu-content">
        {data && boxes.length === 0 && <p className="card-empty">{t('compEmptyBoxes')}</p>}
        {box && (
          <>
            <Tabs tabs={[{ id: 'box', label: box.name }]} active="box" keys={keyNames(device, [4, 5], ['Q', 'E'])} onTab={() => {}} onStep={turn} />
            <Panel title={t('compBoxes')} aside={`${t('boxCount', { count: box.mons.length, size: box.size })}${long ? '' : ` · ${boxAt + 1}/${boxes.length}`}`}>
              <ul ref={list} className="box-grid" data-long={long || undefined}>
                {Array.from({ length: size }, (_, position) => {
                  const mon = mons.get(position);
                  return (
                    <li key={position}>
                      <button type="button" tabIndex={-1} className={`slot ${side === 'grid' && position === index ? 'is-active' : ''}`} aria-label={mon ? `${mon.name} ${mon.level}` : t('emptySlot')} onClick={() => goTo('grid', position)}>
                        {mon && <><PokemonIcon pokemon={mon} /><small>{mon.level}</small></>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          </>
        )}
      </div>
      <div className="menu-content">{chosen && <MonSheet mon={chosen} card={card} keys={keyNames(device, [0], ['Enter'])} onCard={setCard} />}</div>
      <HintBar device={device} hints={[...(boxes.length > 1 || long ? [{ keys: keyNames(device, [4, 5], ['Q', 'E']), label: t(long ? 'hintPage' : 'hintBox') }] : []), ...(chosen ? [{ keys: keyNames(device, [0], ['Enter']), label: `${t('sheetSummary')} / ${t('sheetBattle')}` }] : []), { keys: keyNames(device, [1], ['Esc']), label: t('back'), onClick: onBack }]} />
    </section>
  );
}
