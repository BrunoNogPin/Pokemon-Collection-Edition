import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import type { CompanionData } from '../domain/bridge';
import { isTextKey, useI18n } from '../domain/i18n';
import { tabStep, type Command, type Device } from '../domain/input';
import { MonCard } from '../components/MonCard';
import { MonSheet, otherCard, type SheetCard } from '../components/MonSheet';
import { PokemonIcon } from '../components/PokemonIcon';
import { HintBar, ItemIcon, keyNames, Panel, Tabs } from '../components/ui';
import { SavedNote } from './TeamSide';

interface ViewProps {
  ref: Ref<{ command: (command: Command) => void }>;
  data: CompanionData | null | undefined;
  device: Device;
  onBack: () => void;
}

const COLUMNS = { bag: 2, boxes: 6 };
const wrap = (index: number, count: number) => (count ? (index + count) % count : 0);

function useVisible(changed: unknown) {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => { list.current?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' }); }, [changed]);
  return list;
}

/** Sem dados: ainda lendo, ou nada salvo dentro do jogo. */
function Missing({ data }: { data: CompanionData | null | undefined }) {
  const { t } = useI18n();
  return data ? null : <p className="card-empty">{t(data === null ? 'compNoSave' : 'bankMoving')}</p>;
}

/** Mochila, um bolso por vez, com o item que cada Pokémon da equipe segura ao lado. Só para consulta. */
export function Bag({ ref, data, device, onBack }: ViewProps) {
  const { t } = useI18n();
  const [pocketAt, setPocket] = useState(0);
  const [index, setIndex] = useState(0);
  const pockets = data?.bag ?? [];
  const pocket = pockets[pocketAt];
  const items = pocket?.items ?? [];
  const list = useVisible(index);
  const open = (next: number) => { setPocket(wrap(next, pockets.length)); setIndex(0); };
  useImperativeHandle(ref, () => ({
    command(command) {
      const step = ({ left: -1, right: 1, up: -COLUMNS.bag, down: COLUMNS.bag } as Partial<Record<Command, number>>)[command];
      if (command === 'back') onBack();
      else if (tabStep(command)) open(pocketAt + tabStep(command));
      else if (step && index + step >= 0 && index + step < items.length) setIndex(index + step);
    },
  }));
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
          <Panel title={t('compBag')} aside={items.length > 0 && t('bagCount', { count: items.length })} className="is-tall">
            {pockets.length === 0 ? <p>{t('compEmptyBag')}</p> : (
              <ul ref={list} className="rows bag-items">
                {items.map((item, position) => (
                  <li key={`${item.name}-${position}`}>
                    <button type="button" tabIndex={-1} className={`row ${position === index ? 'is-active' : ''}`} onClick={() => setIndex(position)}>
                      <ItemIcon name={item.name} /><span>{item.name}</span><strong>×{item.count}</strong>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}
      </div>
      <HintBar device={device} hints={[{ keys: keyNames(device, [4, 5], ['Q', 'E']), label: t('navPocket') }, { keys: keyNames(device, [1], ['Esc']), label: t('back'), onClick: onBack }]} />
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
  const list = useVisible(index);
  const open = (next: number) => { setBox(wrap(next, boxes.length)); setIndex(0); setSide('grid'); };
  const goTo = (next: 'grid' | 'party', at = 0) => { setSide(next); setIndex(at); };
  const chosen = side === 'party' ? party[index] : box?.mons.find(mon => mon.index === index);
  useImperativeHandle(ref, () => ({
    command(command) {
      const columns = side === 'grid' ? COLUMNS.boxes : 1;
      const count = side === 'grid' ? box?.size ?? 0 : party.length;
      const column = index % columns;
      if (command === 'back') onBack();
      else if (command === 'confirm') setCard(otherCard(card));
      else if (tabStep(command)) open(boxAt + tabStep(command));
      else if (command === 'left') { if (side === 'grid' && column > 0) setIndex(index - 1); else if (side === 'grid' && party.length) goTo('party', Math.min(party.length - 1, Math.floor(index / columns))); }
      else if (command === 'right') { if (side === 'party') { if (box) goTo('grid', Math.min(index * COLUMNS.boxes, box.size - COLUMNS.boxes)); } else if (column < columns - 1 && index + 1 < count) setIndex(index + 1); }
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
            <Tabs tabs={[{ id: 'box', label: box.name }]} active="box" keys={keyNames(device, [4, 5], ['Q', 'E'])} onTab={() => {}} onStep={step => open(boxAt + step)} />
            <Panel title={t('compBoxes')} aside={`${t('boxCount', { count: box.mons.length, size: box.size })} · ${boxAt + 1}/${boxes.length}`}>
              <ul ref={list} className="box-grid">
                {Array.from({ length: box.size }, (_, position) => {
                  const mon = box.mons.find(entry => entry.index === position);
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
      <HintBar device={device} hints={[{ keys: keyNames(device, [4, 5], ['Q', 'E']), label: t('hintBox') }, ...(chosen ? [{ keys: keyNames(device, [0], ['Enter']), label: `${t('sheetSummary')} / ${t('sheetBattle')}` }] : []), { keys: keyNames(device, [1], ['Esc']), label: t('back'), onClick: onBack }]} />
    </section>
  );
}
