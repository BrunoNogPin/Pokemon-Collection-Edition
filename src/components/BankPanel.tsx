import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type Ref } from 'react';
import { LAUNCHER_BOXES, type BoxesRequest, type BoxOrder, type MoveRequest, type MoveWarning, type PokemonBox, type PokemonInfo, type SavedBoxes, type TrainerCard } from '../domain/bridge';
import { COLUMNS, isLong, occupiedBetween, otherSide, pageStep, PARTY, PARTY_SIZE, shownSize, stepCursor, type Cursor, type Side } from '../domain/bank';
import { reveal } from '../domain/scroll';
import { catalog, wrap } from '../domain/catalog';
import { moveWarning, saveMessage } from '../domain/saveMessages';
import { useI18n } from '../domain/i18n';
import type { Command, Device } from '../domain/input';
import { cheatsAllowed, type AppSettings } from '../domain/settings';
import { found, searching, type SearchTerms } from '../domain/bankSearch';
import { Amount } from './Amount';
import { Ask, type AskHandle } from './Ask';
import { BankSearch } from './BankSearch';
import { NameEntry } from './NameEntry';
import { PokemonIcon } from './PokemonIcon';
import { MonColumn } from './MonSheet';
import { MonEditor, type EditorHandle, type EditTarget } from './MonEditor';
import type { Hint } from './ui';
import { useFollow } from './useList';
import { themed } from '../domain/theme';

export interface PanelHandle { command: (command: Command) => void; /** O editor ou uma pergunta está aberto, e todos os comandos são dele. */ editing?: () => boolean }

interface BankProps {
  ref: Ref<PanelHandle>;
  settings: AppSettings;
  cards: Record<string, TrainerCard> | null;
  /** Jogo escolhido na biblioteca: é o primeiro a aparecer. */
  gameId: string;
  device: Device;
  /** Legenda do editor; null volta à do Bank. */
  onHints: (hints: Hint[] | null) => void;
  onSavesChanged: () => void;
}

const DRAG_DISTANCE = 6;
const MOST_AT_ONCE = 210; // limite do savetool
const FLIP_MS = 650; // segurando em cima de uma seta, a caixa vira
interface Panel { gameId: string; box: number }
interface Entry { box: number; pokemon: PokemonInfo }
/** Um ou mais Pokémon de um mesmo lugar: os selecionados ou os que estão na mão. */
interface Group { gameId: string; entries: Entry[]; /** Trapaça: vai uma cópia, e o original fica. */ copy?: boolean }
interface Target { gameId: string; box: number; index: number }
interface Question { yes: boolean; from: Group; to: Target; adapted: boolean; warnings: MoveWarning[] }
interface MenuItem { id: string; label: string; run: () => void }
/** Janelas por cima do Bank. */
type Dialog = { type: 'ask'; question: string; note: string; yes: string; run: () => void } | { type: 'name'; gameId: string; box: number; value: string }
  | { type: 'money'; gameId: string } | { type: 'search' };
const ORDERS: BoxOrder[] = ['number', 'name', 'met'];
interface Menu { title: string; items: MenuItem[]; index: number; anchor: string }

const games = catalog.flatMap(group => group.games);
const slotId = ({ side, row, index }: Cursor) => `${side}:${row}:${index}`;
const holds = (group: Group | null, gameId: string, box: number, index: number) =>
  group?.gameId === gameId && group.entries.some(entry => entry.box === box && entry.pokemon.index === index);
/** O que há na tela sob o mouse, enquanto se arrasta. */
const under = (x: number, y: number, attribute: string) => document.elementFromPoint(x, y)?.closest<HTMLElement>(`[data-${attribute}]`)?.dataset[attribute];
const parseSlot = (id: string): Cursor => { const [side, row, index] = id.split(':'); return { side: Number(side) as Side, row: row as Cursor['row'], index: Number(index) }; };

export function BankPanel({ ref, settings, cards, gameId, device, onHints, onSavesChanged }: BankProps) {
  const { t } = useI18n();
  const available = games.filter(game => cards?.[game.id]).map(game => game.id);
  const places = [LAUNCHER_BOXES, ...available];
  const [panels, setPanels] = useState<[Panel, Panel] | null>(null);
  const [saves, setSaves] = useState<Record<string, SavedBoxes>>({});
  const [cursor, setCursor] = useState<Cursor>({ side: 0, row: 'grid', index: 0 });
  // Em janela baixa as caixas rolam: o escolhido fica sempre à vista.
  useEffect(() => reveal(document.querySelector(`[data-slot="${slotId(cursor)}"]`)), [cursor]);
  const root = useRef<HTMLElement>(null);
  useFollow(root, (_, item) => { if (!menu && !asking && !busy && item.dataset.slot) setCursor(parseSlot(item.dataset.slot)); });
  /** Última casa escolhida em cada lado: a caixa corrida volta para ela. */
  const last = useRef([0, 0]);
  if (cursor.row === 'grid') last.current[cursor.side] = cursor.index;
  const [selected, setSelected] = useState<Group | null>(null);
  const [held, setHeld] = useState<Group | null>(null);
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [asking, setAsking] = useState<Question | null>(null);
  /** Casas onde alguém acabou de chegar, e o lado para o qual cada caixa virou: só para as animações. */
  const [landed, setLanded] = useState<{ gameId: string; slots: string[] } | null>(null);
  const turned = useRef<[number, number]>([0, 0]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  /** Pokémon aberto no editor, e como ele está ficando. */
  const [editing, setEditing] = useState<{ side: Side; slot: string; target: EditTarget } | null>(null);
  const [draft, setDraft] = useState<PokemonInfo | null>(null);
  const editor = useRef<EditorHandle>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const front = useRef<AskHandle>(null);
  /** Procura em uso: quem não combina fica apagado. */
  const [terms, setTerms] = useState<SearchTerms>({});
  const looking = searching(terms);
  useEffect(() => { if (!editing) onHints(null); }, [editing, onHints]);
  const { paths, language } = settings;

  // Os cards dos jogos só precisam ser relidos quando o Bank fecha: relê-los a cada troca deixaria a próxima esperando.
  const changed = useRef(false);
  const notify = useRef(onSavesChanged);
  notify.current = onSavesChanged;
  useEffect(() => () => { if (changed.current) notify.current(); }, []);

  useEffect(() => {
    if (panels || available.length === 0) return;
    const first = available.includes(gameId) ? gameId : available[0];
    setPanels([{ gameId: first, box: cards?.[first]?.currentBox ?? 0 }, { gameId: LAUNCHER_BOXES, box: 0 }]);
  }, [panels, available, gameId, cards]);

  const load = useCallback(async (id: string) => {
    const data = await window.launcher?.boxes({ paths, language, gameId: id });
    if (data) setSaves(current => ({ ...current, [id]: data }));
  }, [paths, language]);
  // Uma troca pode terminar com o Bank aberto.
  useEffect(() => window.launcher?.onTrade?.(({ kind }) => { if (kind === 'boxes') void load(LAUNCHER_BOXES); }), [load]);
  const [left, right] = [panels?.[0].gameId, panels?.[1].gameId];
  useEffect(() => { if (left) void load(left); }, [left, load]);
  useEffect(() => { if (right) void load(right); }, [right, load]);

  // Arrastar com o mouse. Os ouvintes ficam na janela, para o Pokémon seguir o ponteiro fora da caixa.
  const press = useRef<{ x: number; y: number; from: Cursor; dragging: boolean } | null>(null);
  const flip = useRef<{ key: string; timer: number }>({ key: '', timer: 0 });
  const drag = useRef({ start: (_from: Cursor): boolean => false, drop: (_at: Cursor) => {}, flip: (_key: string) => {}, cancel: () => {} });
  useEffect(() => {
    const stopFlip = () => { window.clearTimeout(flip.current.timer); flip.current = { key: '', timer: 0 }; };
    const move = (event: PointerEvent) => {
      const current = press.current;
      if (!current) return;
      if (!current.dragging) {
        if (Math.hypot(event.clientX - current.x, event.clientY - current.y) < DRAG_DISTANCE) return;
        if (!drag.current.start(current.from)) { press.current = null; return; }
        current.dragging = true;
      }
      setPointer({ x: event.clientX, y: event.clientY });
      const over = under(event.clientX, event.clientY, 'slot');
      if (over) setCursor(parseSlot(over));
      const key = under(event.clientX, event.clientY, 'flip') ?? '';
      if (key !== flip.current.key) {
        stopFlip();
        if (key) {
          const again = () => { drag.current.flip(key); flip.current.timer = window.setTimeout(again, FLIP_MS); };
          flip.current = { key, timer: window.setTimeout(again, FLIP_MS) };
        }
      }
    };
    const up = (event: PointerEvent) => {
      const current = press.current;
      press.current = null;
      stopFlip();
      if (!current?.dragging) return;
      setPointer(null);
      const over = under(event.clientX, event.clientY, 'slot');
      if (over) drag.current.drop(parseSlot(over));
      else drag.current.cancel();
      // O navegador ainda dispara um clique ao soltar; ele não deve abrir o menu.
      const swallow = (click: MouseEvent) => { click.stopPropagation(); click.preventDefault(); };
      window.addEventListener('click', swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);
    };
    const abort = () => { if (press.current?.dragging) { setPointer(null); drag.current.cancel(); } press.current = null; stopFlip(); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', abort);
    window.addEventListener('blur', abort);
    return () => {
      stopFlip();
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', abort);
      window.removeEventListener('blur', abort);
    };
  }, []);

  if (!cards || (panels === null && available.length > 0)) return <section className="bank" data-testid="bank"><p className="bank-empty">{t('bankLoading')}</p><PanelKeys ref={ref} /></section>;
  if (!panels) return <section className="bank" data-testid="bank"><h2>Pokémon Bank</h2><p className="bank-empty">{t('bankNeedsSaves')}</p><PanelKeys ref={ref} /></section>;

  const boxOf = (panel: Panel): PokemonBox => {
    const box = saves[panel.gameId]?.boxes[panel.box] ?? { name: '…', size: 30, mons: [] };
    return panel.gameId === LAUNCHER_BOXES && !box.named ? { ...box, name: t('launcherBox', { number: String(panel.box + 1) }) } : box;
  };
  const partyOf = (panel: Panel) => (panel.gameId === LAUNCHER_BOXES ? null : saves[panel.gameId]?.party ?? []);
  const view = panels.map(boxOf) as [PokemonBox, PokemonBox];
  const sizes = [shownSize(view[0]), shownSize(view[1])] as const;
  // Trocou de jogo ou a caixa corrida encolheu: a seleção não pode ficar além da última casa.
  if (cursor.row === 'grid' && cursor.index >= sizes[cursor.side]) setCursor({ ...cursor, index: sizes[cursor.side] - 1 });
  const parties = [partyOf(panels[0]) !== null, partyOf(panels[1]) !== null] as const;
  const placeName = (id: string) => (id === LAUNCHER_BOXES ? t('launcherBoxes') : games.find(game => game.id === id)?.title ?? '');
  /** Na caixa corrida a equipe fica em cima, para não ter de descer tudo até ela. */
  const above = [isLong(view[0]), isLong(view[1])] as const;
  const at = ({ side, row, index }: Cursor): Entry | undefined => {
    const list = row === 'party' ? partyOf(panels[side]) : row === 'grid' ? view[side].mons : [];
    const pokemon = list?.find(entry => entry.index === index);
    return pokemon && { box: row === 'party' ? PARTY : panels[side].box, pokemon };
  };
  const chosen = at(cursor);
  const shown = held?.entries[0]?.pokemon ?? chosen?.pokemon;
  /** O quadro do meio segue as cores do jogo de quem está nele. */
  const shownIn = editing ? panels[editing.side].gameId : held?.gameId ?? panels[cursor.side].gameId;
  const isSelected = (side: Side, entry: Entry) => holds(selected, panels[side].gameId, entry.box, entry.pokemon.index);

  // Editor: só com os cheats permitidos. Nas caixas do launcher, basta um jogo com eles.
  const cheating = games.filter(game => cheatsAllowed(settings, game.id));
  const canEdit = (id: string) => (id === LAUNCHER_BOXES ? cheating.length > 0 : cheatsAllowed(settings, id));
  /** Casa vazia em que dá para criar um Pokémon: na equipe, só movendo um até ela. */
  const canCreate = (point: Cursor) => point.row === 'grid' && !at(point) && canEdit(panels[point.side].gameId) && Boolean(saves[panels[point.side].gameId]);
  const edit = (point: Cursor) => {
    const { gameId: owner, box } = panels[point.side];
    setMenu(null);
    setStatus('');
    setLanded(null);
    setCursor(point);
    setEditing({ side: point.side, slot: slotId(point), target: { paths, language, gameId: owner, box: point.row === 'party' ? PARTY : box, index: point.index, species: at(point)?.pokemon.species ?? 0 } });
  };
  const makers = editing ? cheating.filter(game => cards[game.id]).concat(cheating.filter(game => !cards[game.id])) : [];
  const near = editing ? panels[otherSide(editing.side)].gameId : '';
  const stopEditing = (message = '') => { setEditing(null); setDraft(null); setStatus(message); };

  const setPanel = (side: Side, patch: Partial<Panel>) => {
    setPanels(current => current && (current.map((panel, index) => (index === side ? { ...panel, ...patch } : panel)) as [Panel, Panel]));
    setStatus('');
  };
  const changeGame = (side: Side, step: number) => {
    // Pula o jogo que já está do outro lado.
    const choices = places.filter(id => id !== panels[otherSide(side)].gameId);
    const next = choices[wrap(choices.indexOf(panels[side].gameId) + step, choices.length)];
    turned.current[side] = Math.sign(step);
    if (next !== panels[side].gameId) setPanel(side, { gameId: next, box: next === LAUNCHER_BOXES ? 0 : cards[next]?.currentBox ?? 0 });
  };
  const changeBox = (side: Side, step: number) => {
    if (isLong(view[side])) {
      if (cursor.side === side && cursor.row === 'grid') setCursor({ ...cursor, index: pageStep(view[side], cursor.index, step) });
      else { const grid = root.current?.querySelectorAll('.bank-grid')[side]; grid?.scrollBy({ top: step * grid.clientHeight }); }
      return;
    }
    turned.current[side] = Math.sign(step);
    const count = saves[panels[side].gameId]?.boxes.length ?? 0;
    if (count > 0) setPanel(side, { box: wrap(panels[side].box + step, count) });
  };

  const move = async (from: Group, to: Target, confirmed = false) => {
    const bridge = window.launcher;
    if (busy || !bridge) return;
    setHeld(null);
    setAsking(null);
    setMenu(null);
    setLanded(null);
    const [only] = from.entries;
    if (!from.copy && from.entries.length === 1 && from.gameId === to.gameId && only.box === to.box && only.pokemon.index === to.index) return;
    setBusy(true);
    setStatus('');
    try {
      const request: MoveRequest = {
        paths, language, confirmed, to, copy: from.copy,
        from: { gameId: from.gameId, slots: from.entries.map(({ box, pokemon }) => ({ box, index: pokemon.index, species: pokemon.species })) },
      };
      const result = await bridge.movePokemon(request);
      if (!result?.ok) { setStatus(saveMessage(result, t)); return; }
      if (result.asking) { setAsking({ yes: true, from, to, adapted: result.adapted === true, warnings: result.warnings ?? [] }); return; }
      changed.current = true;
      setSelected(null);
      if (result.boxes) setSaves(current => ({ ...current, ...result.boxes }));
      const [first] = result.placed ?? [];
      turned.current = [0, 0];
      setLanded({ gameId: to.gameId, slots: (result.placed ?? []).map(({ box, index }) => `${box}:${index}`) });
      // Mostra onde ele foi parar, se a caixa escolhida estava cheia.
      if (first && first.box !== PARTY) {
        setPanels(current => current && (current.map(panel => (panel.gameId === to.gameId ? { ...panel, box: first.box } : panel)) as [Panel, Panel]));
      }
      const pokemon = only.pokemon.nickname;
      const place = first?.box === PARTY ? `${t('party')} · ${placeName(to.gameId)}` : placeName(to.gameId);
      setStatus(from.copy ? from.entries.length > 1 ? t('copiedMany', { count: String(from.entries.length), game: place }) : t('copied', { pokemon, game: place }) : result.swapped ? t('bankSwapped', { pokemon, other: result.swapped })
        : from.entries.length > 1 ? t('bankMovedMany', { count: String(from.entries.length), game: place }) : t('bankMoved', { pokemon, game: place }));
    } catch {
      setStatus(t('save_UNEXPECTED'));
    } finally {
      setBusy(false);
    }
  };

  /** Nome, ordem, soltar e dinheiro: tudo no próprio arquivo do jogo. */
  type Wanted = BoxesRequest extends infer Request ? Request extends BoxesRequest ? Omit<Request, 'paths' | 'language'> : never : never;
  const change = async (wanted: Wanted, done: string) => {
    const bridge = window.launcher;
    if (busy || !bridge) return;
    setMenu(null);
    setDialog(null);
    setLanded(null);
    setBusy(true);
    setStatus('');
    try {
      const result = await bridge.editBoxes({ paths, language, ...wanted } as BoxesRequest);
      if (!result?.ok) { setStatus(saveMessage(result, t)); return; }
      changed.current = true;
      turned.current = [0, 0];
      if (wanted.kind !== 'rename') setSelected(null); // as casas mudaram
      if (result.boxes) setSaves(current => ({ ...current, ...result.boxes }));
      setStatus(done);
    } catch {
      setStatus(t('save_UNEXPECTED'));
    } finally {
      setBusy(false);
    }
  };

  const search = (wanted: SearchTerms) => {
    setDialog(null);
    setTerms(wanted);
    setStatus('');
    if (!searching(wanted)) return;
    // Mostra a primeira caixa com alguém, começando pelo lado em uso.
    for (const side of [cursor.side, otherSide(cursor.side)]) {
      const boxes = saves[panels[side].gameId]?.boxes ?? [];
      const order = boxes.map((_box, index) => (panels[side].box + index) % boxes.length);
      const box = order.find(index => boxes[index].mons.some(mon => found(mon, wanted)));
      if (box === undefined) continue;
      if (box !== panels[side].box) setPanel(side, { box });
      setCursor({ side, row: 'grid', index: Math.min(...boxes[box].mons.filter(mon => found(mon, wanted)).map(mon => mon.index)) });
      return;
    }
  };
  /** Onde estão os que combinam, para a linha de baixo. */
  const results = () => {
    const [here, across] = [cursor.side, otherSide(cursor.side)].map(side => {
      const { gameId: owner } = panels[side];
      const data = saves[owner];
      const inBoxes = (data?.boxes ?? []).map((box, index) => ({ number: index + 1, count: box.mons.filter(mon => found(mon, terms)).length })).filter(({ count }) => count > 0);
      const inParty = data?.party?.filter(mon => found(mon, terms)).length ?? 0;
      return { total: inBoxes.reduce((sum, { count }) => sum + count, inParty), boxes: inBoxes.map(({ number }) => number).join(', ') };
    });
    return [t('searchFound', { count: here.total }), here.boxes && t('searchBoxes', { boxes: here.boxes }), across.total > 0 && t('searchAcross', { count: across.total })].filter(Boolean).join(' · ');
  };

  const groupAt = (point: Cursor): Group | null => {
    const entry = at(point);
    if (!entry) return null;
    return isSelected(point.side, entry) && selected ? selected : { gameId: panels[point.side].gameId, entries: [entry] };
  };
  const pickUp = (point: Cursor, copy = false) => {
    const group = groupAt(point);
    if (!group || busy) return false;
    setHeld(copy ? { ...group, copy } : group);
    setMenu(null);
    setStatus('');
    return true;
  };
  const drop = (point: Cursor, group = held) => {
    if (!group) return;
    const { gameId: target, box } = panels[point.side];
    // Em cima do nome da caixa ou do jogo: a primeira vaga.
    const slot = point.row === 'grid' || point.row === 'party';
    void move(group, { gameId: target, box: point.row === 'party' ? PARTY : box, index: slot ? point.index : -1 });
  };
  drag.current = {
    start: point => pickUp(point),
    drop: point => drop(point),
    flip: key => { const [side, step] = key.split(':').map(Number); changeBox(side as Side, step); },
    cancel: () => setHeld(null),
  };

  const toggle = (point: Cursor) => {
    const entry = at(point);
    if (!entry) return;
    const { gameId: owner } = panels[point.side];
    const current = selected?.gameId === owner ? selected.entries : [];
    const rest = current.filter(item => item.box !== entry.box || item.pokemon.index !== entry.pokemon.index);
    const entries = rest.length < current.length ? rest : [...current, entry];
    setSelected(entries.length > 0 ? { gameId: owner, entries } : null);
    setStatus('');
  };
  const selectRange = (side: Side, from: number, to: number) => {
    const { gameId: owner, box } = panels[side];
    const range = occupiedBetween(view[side], from, to);
    const kept = selected?.gameId === owner ? selected.entries.filter(entry => entry.box !== box || !range.includes(entry.pokemon.index)) : [];
    const entries = [...kept, ...view[side].mons.filter(pokemon => range.includes(pokemon.index)).map(pokemon => ({ box, pokemon }))];
    setSelected(entries.length > 0 ? { gameId: owner, entries } : null);
  };

  const openMenu = (point: Cursor) => {
    const close = (run: () => void) => () => { setMenu(null); run(); };
    const anchor = slotId(point);
    const other = panels[otherSide(point.side)];
    const clear: MenuItem = { id: 'clear', label: t('bankClear'), run: close(() => setSelected(null)) };
    const cancel: MenuItem = { id: 'cancel', label: t('cancel'), run: close(() => {}) };
    const entry = at(point);
    // Numa casa vazia, no nome da caixa ou no do jogo: as opções da caixa.
    if (point.row === 'box' || point.row === 'game' || !entry) {
      const { gameId: owner, box } = panels[point.side];
      const data = saves[owner];
      const long = isLong(view[point.side]);
      const many = data ? data.boxes.some(({ mons }) => mons.length > 0) : false;
      const sort = (by: BoxOrder, which: number) => change({ gameId: owner, kind: 'sort', box: which, by }, t('sorted'));
      const ask = (by: BoxOrder) => setDialog({ type: 'ask', question: t('sortAsk', { game: placeName(owner) }), note: t('sortAskNote'), yes: t('sortGo'), run: () => void sort(by, -1) });
      const dated = data?.boxes.some(({ mons }) => mons.some(mon => mon.sheet?.metDate)) === true;
      const sorting = () => setMenu({ title: t('boxSortHow'), index: 0, anchor, items: [
        ...ORDERS.filter(by => by !== 'met' || dated).map(by => ({ id: by, label: t(`sort_${by}`), run: long ? close(() => ask(by)) : () => setMenu({ title: `${t('boxSortHow')}: ${t(`sort_${by}`)}`, index: 0, anchor, items: [
          { id: 'one', label: t('sortOne'), run: () => void sort(by, box) }, { id: 'every', label: t('sortAll'), run: close(() => ask(by)) }, cancel,
        ] }) })), cancel,
      ] });
      const all: MenuItem = { id: 'all', label: t('bankSelectBox'), run: close(() => selectRange(point.side, 0, view[point.side].size)) };
      setMenu({ title: view[point.side].name, index: 0, anchor, items: [
        ...(view[point.side].mons.length > 0 && view[point.side].mons.length <= MOST_AT_ONCE ? [all] : []),
        { id: 'search', label: t('searchMenu'), run: close(() => setDialog({ type: 'search' })) },
        ...(many ? [{ id: 'sort', label: t('boxSort'), run: sorting }] : []),
        ...(data?.nameMax ? [{ id: 'rename', label: t('boxRename'), run: close(() => setDialog({ type: 'name', gameId: owner, box, value: owner === LAUNCHER_BOXES && !data.boxes[box]?.named ? '' : view[point.side].name })) }] : []),
        ...(data?.maxMoney && owner !== LAUNCHER_BOXES && cheatsAllowed(settings, owner) ? [{ id: 'money', label: `${t('money')}: ₽ ${(data.money ?? 0).toLocaleString(language)}`, run: close(() => setDialog({ type: 'money', gameId: owner })) }] : []),
        ...(selected ? [clear] : []), cancel,
      ] });
      return;
    }
    const group = groupAt(point);
    if (!entry || !group) return;
    const many = group.entries.length > 1;
    const { gameId: owner, box } = panels[point.side];
    const items: MenuItem[] = [
      { id: 'move', label: t('bankPickUp'), run: () => { pickUp(point); } },
      { id: 'send', label: t('bankMoveTo', { game: placeName(other.gameId) }), run: () => void move(group, { gameId: other.gameId, box: other.box, index: -1 }) },
    ];
    if (parties[point.side]) {
      items.push(point.row === 'party'
        ? { id: 'store', label: t('bankToBox', { box: view[point.side].name }), run: () => void move(group, { gameId: owner, box, index: -1 }) }
        : { id: 'party', label: t('bankToParty'), run: () => void move(group, { gameId: owner, box: PARTY, index: -1 }) });
    }
    if (!many && canEdit(owner) && !entry.pokemon.egg) items.push({ id: 'edit', label: t('edit'), run: () => edit(point) });
    items.push({ id: 'select', label: t(isSelected(point.side, entry) ? 'bankUnselect' : 'bankSelect'), run: close(() => toggle(point)) });
    if (selected) items.push(clear);
    if (canEdit(owner)) items.push({ id: 'copy', label: t(many ? 'copyMons' : 'copyMon'), run: () => { pickUp(point, true); } });
    items.push({
      id: 'release', label: t('letGo'),
      run: close(() => {
        const pokemon = many ? t('bankCount', { count: String(group.entries.length) }) : entry.pokemon.nickname;
        const slots = group.entries.map(({ box, pokemon }) => ({ box, index: pokemon.index, species: pokemon.species }));
        setDialog({ type: 'ask', question: t('releaseAsk', { pokemon }), note: t('releaseNote'), yes: t('letGo'), run: () => void change({ gameId: owner, kind: 'release', slots }, t('released', { pokemon })) });
      }),
    });
    items.push(cancel);
    setMenu({ title: many ? t('bankCount', { count: String(group.entries.length) }) : entry.pokemon.nickname, items, index: 0, anchor });
  };

  const command = (value: Command) => {
    if (busy) return;
    if (editing) { editor.current?.command(value); return; }
    if (dialog) { front.current?.command(value); return; }
    if (asking) {
      if (value === 'back') setAsking(null);
      else if (value === 'left' || value === 'right') setAsking({ ...asking, yes: !asking.yes });
      else if (value === 'confirm') { if (asking.yes) void move(asking.from, asking.to, true); else setAsking(null); }
      return;
    }
    if (menu) {
      if (value === 'back' || value === 'options') setMenu(null);
      else if (value === 'up' || value === 'down') setMenu({ ...menu, index: wrap(menu.index + (value === 'up' ? -1 : 1), menu.items.length) });
      else if (value === 'confirm') menu.items[menu.index].run();
      return;
    }
    const slot = cursor.row === 'grid' || cursor.row === 'party';
    if (value === 'search') { if (!held) setDialog({ type: 'search' }); return; }
    if (!held && value === 'confirm' && canCreate(cursor)) { edit(cursor); return; }
    if (!held && !at(cursor) && value === 'select') { setStatus(t('bankChooseFirst')); return; }
    switch (value) {
      case 'back':
        if (held) setHeld(null);
        else if (selected) setSelected(null);
        else if (looking) setTerms({});
        return;
      case 'boxPrevious': case 'boxNext': changeBox(cursor.side, value === 'boxNext' ? 1 : -1); return;
      case 'previousGame': case 'nextGame': changeGame(cursor.side, value === 'nextGame' ? 1 : -1); return;
      case 'options':
        if (held) drop(cursor);
        else openMenu(cursor);
        return;
      case 'send': {
        const group = held ?? groupAt(cursor) ?? selected;
        if (!group) { setStatus(t('bankChooseFirst')); return; }
        const target = panels[panels[cursor.side].gameId === group.gameId ? otherSide(cursor.side) : cursor.side];
        void move(group, { gameId: target.gameId, box: target.box, index: -1 });
        return;
      }
      case 'confirm':
        if (held) drop(cursor);
        else if (cursor.row === 'game') setCursor({ side: otherSide(cursor.side), row: 'game', index: 0 });
        else openMenu(cursor);
        return;
      case 'restart': if (held) drop(cursor); else if (at(cursor)) pickUp(cursor); else openMenu(cursor); return;
      case 'select': if (!held && slot) toggle(cursor); return;
      case 'left': case 'right': case 'up': case 'down':
        setStatus('');
        if (!slot && (value === 'left' || value === 'right')) (cursor.row === 'game' ? changeGame : changeBox)(cursor.side, value === 'left' ? -1 : 1);
        else {
          const next = stepCursor(cursor, value, sizes, parties, above);
          const back = next.side !== cursor.side && next.row === 'grid' && above[next.side];
          setCursor(back ? { ...next, index: Math.min(sizes[next.side] - 1, last.current[next.side] - last.current[next.side] % COLUMNS + next.index % COLUMNS) } : next);
        }
    }
  };

  const clickSlot = (point: Cursor, event: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; menu?: boolean }) => {
    if (busy) return;
    // Clicar fora da ficha enquanto edita: sai, perguntando se há mudanças.
    if (editing) { if (slotId(point) !== editing.slot) editor.current?.leave(); return; }
    const previous = cursor;
    const entry = at(point);
    setCursor(point);
    setStatus('');
    if (held) drop(point);
    else if (event.shiftKey && point.row === 'grid' && previous.row === 'grid' && previous.side === point.side) selectRange(point.side, previous.index, point.index);
    else if (event.ctrlKey || event.metaKey) toggle(point);
    // Já marcando: clicar em outro do mesmo lugar marca também; clicar num marcado abre as opções do grupo.
    else if (!event.menu && entry && selected?.gameId === panels[point.side].gameId && !isSelected(point.side, entry)) toggle(point);
    else if (!event.menu && canCreate(point)) edit(point);
    // Numa casa vazia, só o botão direito abre as opções da caixa.
    else if (event.menu || entry) openMenu(point);
  };

  const cell = (point: Cursor, saved: PokemonInfo | undefined) => {
    const active = slotId(cursor) === slotId(point);
    const pokemon = editing?.slot === slotId(point) && draft ? draft : saved;
    const vacant = active && !held && !pokemon && canCreate(point);
    const { gameId: owner } = panels[point.side];
    const box = point.row === 'party' ? PARTY : panels[point.side].box;
    const arrived = landed?.gameId === owner && landed.slots.includes(`${box}:${point.index}`);
    const lifted = !held?.copy && holds(held, owner, box, point.index);
    const match = looking && !editing && pokemon ? found(pokemon, terms) : null;
    const marked = pokemon && isSelected(point.side, { box, pokemon });
    return (
      <button
        key={point.index}
        type="button"
        tabIndex={-1}
        data-slot={slotId(point)}
        className={`slot ${active ? 'is-active' : ''} ${marked ? 'is-selected' : ''} ${lifted ? 'is-lifted' : ''} ${arrived ? 'is-landed' : ''} ${vacant ? 'is-vacant' : ''} ${match === null ? '' : match ? 'is-found' : 'is-faded'}`}
        aria-pressed={marked}
        aria-label={pokemon ? `${pokemon.name} ${pokemon.level}` : t('emptySlot')}
        onPointerDown={(event: ReactPointerEvent) => {
          if (event.button !== 0 || !pokemon || held || busy || menu || editing || dialog) return;
          press.current = { x: event.clientX, y: event.clientY, from: point, dragging: false };
        }}
        onDragStart={event => event.preventDefault()}
        onMouseEnter={() => { if (held && !pointer) setCursor(point); }}
        onContextMenu={event => { event.preventDefault(); if (held) setHeld(null); else clickSlot(point, { ctrlKey: false, metaKey: false, shiftKey: false, menu: true }); }}
        onClick={event => clickSlot(point, event)}
      >
        {pokemon && <><PokemonIcon pokemon={pokemon} /><small>{pokemon.level}</small></>}
      </button>
    );
  };

  const side = (side: Side) => {
    const party = partyOf(panels[side]);
    const mons = new Map(view[side].mons.map(mon => [mon.index, mon]));
    const team = (
      <div className="bank-party" data-testid={`party-${side}`}>
        {party ? (
          <>
            <h3>{t('party')} <small>{party.length}/{PARTY_SIZE}</small></h3>
            <div>{Array.from({ length: PARTY_SIZE }, (_, index) => cell({ side, row: 'party', index }, party.find(entry => entry.index === index)))}</div>
          </>
        ) : <p>{t('bankNoLimit')}</p>}
      </div>
    );
    return (
      <div className={`panel bank-side ${cursor.side === side ? 'is-current' : ''}`} {...themed(panels[side].gameId)} data-testid={`bank-${side}`}>
        {(['game', 'box'] as const).map(row => {
          const change = row === 'game' ? changeGame : changeBox;
          const point: Cursor = { side, row, index: 0 };
          const active = cursor.side === side && cursor.row === row;
          return (
            <div key={row} className={`bank-picker ${active ? 'is-active' : ''}`} data-row={row} data-slot={slotId(point)}>
              <button type="button" tabIndex={-1} data-flip={row === 'box' ? `${side}:-1` : undefined} aria-label={t('previous')} disabled={editing !== null} onClick={() => { setCursor(point); change(side, -1); }}>‹</button>
              {row === 'game' ? <strong>{placeName(panels[side].gameId)}</strong> : (
                <button type="button" tabIndex={-1} className="bank-box-name" disabled={editing !== null} onClick={() => { setCursor(point); if (held) drop(point); else openMenu(point); }}>
                  {view[side].name} <small>{view[side].mons.length}/{view[side].size}</small>
                </button>
              )}
              <button type="button" tabIndex={-1} data-flip={row === 'box' ? `${side}:1` : undefined} aria-label={t('next')} disabled={editing !== null} onClick={() => { setCursor(point); change(side, 1); }}>›</button>
            </div>
          );
        })}
        {above[side] && team}
        <div key={`${panels[side].gameId} ${panels[side].box}`} className="bank-grid" data-turn={turned.current[side]} data-long={above[side] || undefined}>
          {Array.from({ length: sizes[side] }, (_, index) => cell({ side, row: 'grid', index }, mons.get(index)))}
        </div>
        {!above[side] && team}
      </div>
    );
  };

  const askedName = asking && (asking.from.entries.length > 1 ? t('bankCount', { count: String(asking.from.entries.length) }) : asking.from.entries[0].pokemon.nickname);
  const question = asking && t(asking.from.copy ? 'copyAsk' : 'bankAsk', { pokemon: askedName ?? '', game: placeName(asking.to.gameId) });
  const carried = held && (held.entries.length > 1 ? t('bankCount', { count: String(held.entries.length) }) : held.entries[0].pokemon.nickname);

  return (
    // O clique não deixa o foco do navegador no botão: sobraria uma segunda moldura ao passar para o teclado.
    <section ref={root} className={`bank ${held ? 'is-holding' : ''}`} data-testid="bank" aria-label={t('bankTitle')} onMouseDown={event => event.preventDefault()}>
      <PanelKeys ref={ref} onCommand={command} editing={editing !== null || dialog !== null} />
      <div className="bank-sides" data-editing={editing ? editing.side : undefined}>
        {side(0)}
        <aside className="panel bank-mon" data-testid="bank-mon" {...themed(shownIn)}>
          {editing ? (
            <MonEditor
              ref={editor} key={`${editing.target.gameId} ${editing.slot}`} target={editing.target} device={device} place={placeName(editing.target.gameId)}
              games={[...makers.filter(game => game.id === near), ...makers.filter(game => game.id !== near)]}
              onPreview={setDraft} onHints={onHints} onClose={stopEditing}
              onKept={(result, pokemon) => {
                changed.current = true;
                setSelected(null); // a marca lembra a espécie de antes
                if (result.boxes) setSaves(current => ({ ...current, ...result.boxes }));
                const [placed] = result.placed ?? [];
                if (placed) {
                  setLanded({ gameId: editing.target.gameId, slots: [`${placed.box}:${placed.index}`] });
                  if (placed.box !== PARTY) { setPanel(editing.side, { box: placed.box }); setCursor({ side: editing.side, row: 'grid', index: placed.index }); }
                }
                stopEditing(t(editing.target.species ? 'kept' : 'created', { pokemon, game: placeName(editing.target.gameId) }));
              }}
            />
          ) : shown ? <MonColumn mon={shown} /> : <p>{t(canCreate(cursor) ? 'createHere' : cursor.row === 'grid' || cursor.row === 'party' ? 'bankTip' : 'bankPickTip')}</p>}
        </aside>
        {side(1)}
      </div>
      <p className="notice bank-status" role="status">
        {busy ? t('bankMoving') : status || (carried ? t(held?.copy ? 'copyHolding' : 'bankHolding', { pokemon: carried })
          : selected ? t('bankSelected', { count: String(selected.entries.length) }) : looking ? results() : t(cheating.length > 0 ? 'editorOn' : 'bankSafe'))}
      </p>
      {menu && <BankMenu menu={menu} onClose={() => setMenu(null)} onHover={index => setMenu({ ...menu, index })} />}
      {held && (pointer ? <div className="bank-ghost" style={{ left: pointer.x, top: pointer.y }}><Hand group={held} /></div> : <Carried group={held} slot={slotId(cursor)} />)}
      {asking && (
        <div className="bank-ask" role="dialog" aria-label={question ?? ''}>
          <div>
            <PokemonIcon pokemon={asking.from.entries[0].pokemon} />
            <h3>{question}</h3>
            {asking.adapted && <p>{t('bankAdapted')}</p>}
            {asking.warnings.length > 0 && (
              <ul>{asking.warnings.map((warning, index) => <li key={index}>{asking.from.entries.length > 1 && warning.pokemon && <strong>{warning.pokemon}: </strong>}{moveWarning(warning, t)}</li>)}</ul>
            )}
            <p className="bank-note">{t('bankStates')}</p>
            <p className="bank-answers">
              <button type="button" tabIndex={-1} className={asking.yes ? 'is-active' : ''} onClick={() => void move(asking.from, asking.to, true)}>{t(asking.from.copy ? 'copyMon' : 'bankMove')}</button>
              <button type="button" tabIndex={-1} className={asking.yes ? '' : 'is-active'} onClick={() => setAsking(null)}>{t('cancel')}</button>
            </p>
          </div>
        </div>
      )}
      {dialog?.type === 'ask' && <Ask ref={front} question={dialog.question} note={dialog.note} yes={dialog.yes} onYes={() => { setDialog(null); dialog.run(); }} onNo={() => setDialog(null)} />}
      {dialog?.type === 'search' && <BankSearch ref={front} device={device} terms={terms} onDone={search} onBack={() => setDialog(null)} mons={panels.flatMap(({ gameId: owner }) => [...(saves[owner]?.party ?? []), ...(saves[owner]?.boxes ?? []).flatMap(box => box.mons)])} />}
      {dialog?.type === 'name' && (
        <NameEntry ref={front} device={device} title={t('boxRename')} value={dialog.value} max={saves[dialog.gameId]?.nameMax ?? 8} optional={dialog.gameId === LAUNCHER_BOXES} empty={t('boxNoName')} onBack={() => setDialog(null)}
          onDone={name => void change({ gameId: dialog.gameId, kind: 'rename', box: dialog.box, name }, name ? t('boxRenamed', { name }) : t('boxNumbered'))} />
      )}
      {dialog?.type === 'money' && (
        <Amount ref={front} device={device} near={`[data-slot="${slotId(cursor)}"]`} title={`${t('money')} · ${placeName(dialog.gameId)}`} value={saves[dialog.gameId]?.money ?? 0} max={saves[dialog.gameId]?.maxMoney ?? 0} onBack={() => setDialog(null)}
          onDone={money => void change({ gameId: dialog.gameId, kind: 'money', money }, t('moneyChanged', { game: placeName(dialog.gameId), money: money.toLocaleString(language) }))} />
      )}
    </section>
  );
}

/** Os Pokémon que estão na mão, flutuando sobre a casa ou junto do mouse. */
function Hand({ group }: { group: Group }) {
  return (
    <span className="bank-hand">
      <PokemonIcon pokemon={group.entries[0].pokemon} />
      {(group.entries.length > 1 || group.copy) && <b>{group.copy && '+'}{group.entries.length > 1 && group.entries.length}</b>}
    </span>
  );
}

/** Na mão, sem o mouse: flutua sobre a casa escolhida, por cima de tudo. Dentro da caixa ele seria cortado na borda dela. */
function Carried({ group, slot }: { group: Group; slot: string }) {
  const ghost = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    let frame = 0;
    const follow = () => {
      const at = document.querySelector(`[data-slot="${slot}"]`)?.getBoundingClientRect();
      if (at && ghost.current) Object.assign(ghost.current.style, { left: `${at.left + at.width / 2}px`, top: `${at.top + at.height * 0.12}px` });
      frame = window.requestAnimationFrame(follow);
    };
    follow();
    return () => window.cancelAnimationFrame(frame);
  }, [slot]);
  return <div ref={ghost} className="bank-ghost"><Hand group={group} /></div>;
}

function BankMenu({ menu, onClose, onHover }: { menu: Menu; onClose: () => void; onHover: (index: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  // Ao lado da casa escolhida, sem sair da tela.
  useLayoutEffect(() => {
    const anchor = document.querySelector(`[data-slot="${menu.anchor}"]`)?.getBoundingClientRect();
    if (!anchor || !box.current) return;
    const { offsetWidth: width, offsetHeight: height } = box.current; // a medida na tela encolhe durante a animação
    // Acima da legenda, que fica no rodapé.
    const bottom = document.querySelector('.library > .hints')?.getBoundingClientRect().top ?? window.innerHeight;
    const left = anchor.right + 8 + width < window.innerWidth ? anchor.right + 8 : anchor.left - 8 - width;
    setPlace({ left: Math.max(8, left), top: Math.max(8, Math.min(anchor.top, bottom - height - 8)) });
  }, [menu.anchor, menu.items.length]);
  return (
    <div className="bank-menu-cover" onClick={onClose} onContextMenu={event => { event.preventDefault(); onClose(); }}>
      <div ref={box} className="bank-menu" role="menu" aria-label={menu.title} style={place ?? { visibility: 'hidden' }} onClick={event => event.stopPropagation()}>
        <strong>{menu.title}</strong>
        {menu.items.map((item, index) => (
          <button key={item.id} type="button" role="menuitem" tabIndex={-1} className={index === menu.index ? 'is-active' : ''} onMouseEnter={() => onHover(index)} onClick={item.run}>{item.label}</button>
        ))}
      </div>
    </div>
  );
}

/** Liga os comandos de teclado e controle à tela em exibição. */
function PanelKeys({ ref, onCommand, editing = false }: { ref: Ref<PanelHandle>; onCommand?: (command: Command) => void; editing?: boolean }) {
  useImperativeHandle(ref, () => ({ editing: () => editing, command: value => onCommand?.(value) }));
  return null;
}
