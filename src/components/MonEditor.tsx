import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { LAUNCHER_BOXES, type EditedPokemon, type EditRequest, type MonChange, type MonChoice, type SaveResult } from '../domain/bridge';
import { clamp, fixedStat, PAGES, problemGroups, quickChanges, quickDone, quickFor, splitsTraining, TRAININGS, trainingStep, type EditorPage, type Quick, type Training } from '../domain/editor';
import { isTextKey, useI18n, type TextKey } from '../domain/i18n';
import { tabStep, type Command, type Device } from '../domain/input';
import { wrap } from '../domain/catalog';
import { saveMessage } from '../domain/saveMessages';
import { Amount } from './Amount';
import { Ask, type AskHandle } from './Ask';
import { moveFacts, statNames } from './MonSheet';
import { NameEntry } from './NameEntry';
import { Picker, pickerHints, type PickerHandle, type PickItem } from './Picker';
import { PokemonIcon, SpeciesIcon } from './PokemonIcon';
import { TypeBadge, typeNames } from './TypeBadge';
import { ItemIcon, keyNames, Tabs, type Hint } from './ui';
import { useList } from './useList';

export interface EditorHandle { command: (command: Command) => void; /** Sair, perguntando se há mudanças. */ leave: () => void }

/** Onde está o Pokémon editado. species 0: a casa está vazia, e ele será criado. */
export type EditTarget = Omit<EditRequest, 'draft' | 'madeFor'>;

interface EditorProps {
  ref: Ref<EditorHandle>;
  target: EditTarget;
  device: Device;
  place: string;
  /** Jogos para os quais dá para criar nas caixas do launcher; o primeiro é o sugerido. */
  games: { id: string; title: string }[];
  onPreview: (mon: EditedPokemon['mon'] | null) => void;
  onHints: (hints: Hint[]) => void;
  onKept: (result: SaveResult & { ok: true }, name: string) => void;
  onClose: (message?: string) => void;
}

const QUICK_ICONS: Record<Quick, string> = { level: '⬆', talent: '★', training: '⚔', nature: '☯', shiny: '✦', moves: '◉', heal: '✚', friendship: '♥' };
const GENDERS: TextKey[] = ['genderMale', 'genderFemale'];
type ListKind = 'species' | 'nature' | 'ability' | 'item' | 'ball' | 'move' | 'form' | 'tera';
type Dialog = { type: 'amount'; title: string; value: number; min: number; max: number; key: string; change: (value: number) => MonChange } | { type: 'name'; field: 'nickname' | 'trainer' } | { type: 'leave' } | { type: 'undo' };
/** Uma linha das páginas de campos. step: ◀ ▶ mudam na hora; open: Enter abre a lista, o número ou o nome. */
interface Field { id: string; label: ReactNode; value: ReactNode; old?: ReactNode; step?: (by: number) => void; open?: () => void; action?: boolean }

/** Editor de um Pokémon, na ficha do meio do Bank. Tudo é feito num rascunho: o save só muda em Guardar. */
export function MonEditor({ ref, target, device, place, games, onPreview, onHints, onKept, onClose }: EditorProps) {
  const { language, t } = useI18n();
  const creating = target.species === 0;
  const [first, setFirst] = useState<EditedPokemon | null>(null);
  /** Com as mudanças campo a campo; shown tem também as marcadas na aba Rápido. */
  const [manual, setManual] = useState<EditedPokemon | null>(null);
  const [shown, setShown] = useState<EditedPokemon | null>(null);
  const [marks, setMarks] = useState<Quick[]>([]);
  const [training, setTraining] = useState<Training>('physical');
  const [madeFor, setMadeFor] = useState(games[0]?.id);
  const [page, setPage] = useState<EditorPage>('quick');
  const [row, setRow] = useState(0);
  const [column, setColumn] = useState<0 | 1>(0);
  /** Seleção nos botões de baixo: 0 desfaz, 1 guarda. */
  const [footAt, setFoot] = useState<0 | 1 | null>(null);
  const [list, setList] = useState<{ kind: ListKind; slot: number; choices: MonChoice[] } | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  /** Valores que a pessoa já escolheu e o programa ainda está aplicando. */
  const [soon, setSoon] = useState<Record<string, number>>({});
  const picker = useRef<PickerHandle>(null);
  const asked = useRef<AskHandle>(null);

  const latest = useRef({ manual, shown, marks });
  latest.current = { manual, shown, marks };
  const queue = useRef(Promise.resolve());
  const waiting = useRef(new Map<string, MonChange>());
  const closed = useRef(false);
  useEffect(() => { closed.current = false; return () => { closed.current = true; }; }, []);

  const where = { ...target, madeFor: target.gameId === LAUNCHER_BOXES ? madeFor : undefined };
  const request = useRef(where);
  request.current = where;
  const fail = (error: string) => setNote(isTextKey(`edit_${error}`) ? t(`edit_${error}` as TextKey) : saveMessage({ ok: false, error }, t));
  const ask = useCallback(async (draft: string | undefined, changes: MonChange[], madeFor = request.current.madeFor) => {
    const result = await window.launcher?.editPokemon({ ...request.current, madeFor, draft, changes });
    return result ?? { ok: false as const, error: 'UNEXPECTED' };
  }, []);

  /** Aceita um rascunho novo; as marcas da aba Rápido já fazem parte dele. */
  const settle = (next: EditedPokemon) => {
    latest.current = { manual: next, shown: next, marks: [] };
    setManual(next);
    setShown(next);
    setMarks([]);
  };
  const run = (work: () => Promise<void>) => { queue.current = queue.current.then(() => (closed.current ? undefined : work())).catch(() => setNote(t('save_UNEXPECTED'))); };

  // Abre o Pokémon da casa; numa casa vazia, a lista de espécies.
  useEffect(() => {
    run(async () => {
      if (creating) { await openList('species'); return; }
      const result = await ask(undefined, []);
      if (!result.ok) { onClose(isTextKey(`edit_${result.error}`) ? t(`edit_${result.error}` as TextKey) : saveMessage(result, t)); return; }
      setFirst(result);
      settle(result);
    });
    // Só ao abrir: outra casa monta outro editor.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => onPreview(shown?.mon ?? null), [shown, onPreview]);
  useEffect(() => () => onPreview(null), [onPreview]);

  /** Muda um campo. Segurando a seta, só o último valor de cada campo é pedido. */
  const change = (key: string, wanted: MonChange) => {
    setNote('');
    if (typeof wanted.value === 'number') setSoon(now => ({ ...now, [key]: wanted.value! }));
    const idle = waiting.current.size === 0;
    waiting.current.set(key, wanted);
    if (!idle) return;
    run(async () => {
      const changes = [...waiting.current.values()];
      waiting.current.clear();
      const before = latest.current.shown?.mon;
      const result = await ask(latest.current.shown?.draft, changes);
      if (closed.current) return;
      if (result.ok) {
        if (creating && !latest.current.shown) setFirst(result);
        settle(result);
        if (wanted.op === 'repair') {
          const lost = before?.moves?.filter(move => !result.mon.moves?.some(kept => kept.id === move.id)).map(move => move.name) ?? [];
          setNote([t('repairDone'), lost.length > 0 && t('repairLost', { moves: new Intl.ListFormat(language).format(lost) })].filter(Boolean).join(' '));
        }
      } else fail(result.error);
      if (waiting.current.size === 0) setSoon({});
    });
  };
  const mark = (id: Quick, on = !latest.current.marks.includes(id), kind = training) => {
    if (on && latest.current.shown && !latest.current.marks.includes(id) && quickDone(id, latest.current.shown)) return;
    setNote('');
    const next = on ? [...latest.current.marks.filter(other => other !== id), id] : latest.current.marks.filter(other => other !== id);
    latest.current.marks = next;
    setMarks(next);
    run(async () => {
      const { manual: base, marks: now } = latest.current;
      if (!base || now !== next) return; // já marcou outra: vale a mais nova
      const result = now.length > 0 ? await ask(base.draft, quickChanges(now, kind)) : base;
      if (closed.current || latest.current.marks !== next) return;
      if ('ok' in result && !result.ok) { fail(result.error); return; }
      latest.current.shown = result as EditedPokemon; // guardar logo em seguida já leva a mudança
      setShown(latest.current.shown);
    });
  };

  const openList = async (kind: ListKind, slot = 0) => {
    if (kind === 'tera') { setList({ kind, slot, choices: typeNames(language).map((name, id) => ({ id, name, types: [id], note: null, ok: true, up: null, down: null })) }); return; }
    const result = await window.launcher?.pokemonChoices({ ...request.current, draft: latest.current.shown?.draft, kind });
    if (closed.current) return;
    if (result?.ok) setList({ kind, slot, choices: result.choices }); else fail(result?.error ?? 'UNEXPECTED');
  };
  const open = (kind: ListKind, slot = 0) => run(() => openList(kind, slot));
  const pick = (id: number) => {
    if (!list) return;
    setList(null);
    change(list.kind === 'move' ? `move${list.slot}` : list.kind, { op: list.kind, value: id, index: list.slot });
    if (list.kind === 'species' && creating && !shown) setPage('general');
  };

  const dirty = !!shown && (creating || shown.draft !== first?.draft);
  const leave = () => { if (dirty) setDialog({ type: 'leave' }); else onClose(); };
  const undo = () => { if (creating) leave(); else if (dirty) setDialog({ type: 'undo' }); };
  const foot = dirty ? footAt : null;
  /** Um só Guardar por vez: apertar de novo criaria outro Pokémon. */
  const keeping = useRef(false);
  const keep = () => {
    if (keeping.current) return;
    keeping.current = true;
    run(async () => { try { await store(); } finally { keeping.current = false; } });
  };
  const store = async () => {
    const { shown: now } = latest.current;
    if (!now || !window.launcher) return;
    if (!creating && now.draft === first?.draft) { onClose(); return; }
    setSaving(true);
    const result = await window.launcher.keepPokemon({ ...request.current, draft: now.draft });
    if (closed.current) return;
    setSaving(false);
    if (result.ok) onKept(result, now.mon.nickname); else setNote(result.error === 'LOCKED' ? t('edit_LOCKED') : saveMessage(result, t));
  };

  const has = (field: string) => shown?.fields.includes(field);
  const sheet = shown?.mon.sheet;
  const names = statNames(sheet);
  const amount = (key: string, title: string, value: number, min: number, max: number, to: (value: number) => MonChange) => setDialog({ type: 'amount', title, value, min, max, key, change: to });
  const old = (value: ReactNode, before: ReactNode) => (first && !creating && value !== before ? before : undefined);

  /** Número que as setas mudam e o Enter escreve. */
  const numeric = (id: string, op: string, label: TextKey, value: number, before: number | null | undefined, min: number, max: number, step = 1): Field => {
    const now = soon[op] ?? value;
    return {
      id, label: t(label), value: now, old: old(now, before),
      step: by => change(op, { op, value: clamp((soonNow.current[op] ?? value) + by * step, min, max) }),
      open: () => amount(op, t(label), now, min, max, wanted => ({ op, value: wanted })),
    };
  };
  const soonNow = useRef(soon);
  soonNow.current = soon;
  const toggle = (id: string, op: string, label: TextKey, on: number, value: ReactNode, before: ReactNode): Field =>
    ({ id, label: t(label), value, old: old(value, before), step: () => change(op, { op, value: on ? 0 : 1 }), open: () => change(op, { op, value: on ? 0 : 1 }) });
  const listed = (id: string, kind: ListKind, label: TextKey, value: ReactNode, before: ReactNode, step?: Field['step']): Field =>
    ({ id, label: t(label), value, old: old(value, before), step, open: () => open(kind) });

  const natured = (data: EditedPokemon | null) => data?.mon.sheet && data.mon.sheet.up !== null && data.mon.sheet.down !== null
    ? <small>+{t(names[data.mon.sheet.up])} −{t(names[data.mon.sheet.down])}</small> : null;
  const natureField = (): Field => ({
    id: 'nature', label: t('nature'), value: <>{shown!.mon.nature} {natured(shown)}</>, old: old(shown!.nature, first?.nature) !== undefined ? first?.mon.nature : undefined,
    step: by => change('nature', { op: 'nature', value: wrap((soonNow.current.nature ?? shown!.nature) + by, 25) }), open: () => open('nature'),
  });

  const fields = (): Field[] => {
    if (!shown) return [];
    const { mon } = shown;
    if (page === 'general') return [
      ...(creating && games.length > 1 && target.gameId === LAUNCHER_BOXES ? [{
        id: 'madeFor', label: t('madeFor'), value: games.find(game => game.id === madeFor)?.title,
        step: (by: number) => {
          // Outro jogo, outro Pokémon: começa de novo com a mesma espécie, no próximo jogo em que ela existir.
          run(async () => {
            const from = games.findIndex(game => game.id === request.current.madeFor);
            for (let away = 1; away < games.length; away += 1) {
              const next = games[wrap(from + by * away, games.length)].id;
              const result = await ask(undefined, [{ op: 'species', value: mon.species }], next);
              if (closed.current) return;
              if (!result.ok) continue;
              request.current = { ...request.current, madeFor: next };
              setMadeFor(next);
              setFirst(result);
              settle(result);
              setNote('');
              return;
            }
          });
        },
      }] : []),
      listed('species', 'species', 'species', mon.name, first?.mon.name),
      { id: 'nickname', label: t('nickname'), value: shown.nicknamed ? mon.nickname : <i>{t('noNickname')}</i>, old: old(mon.nickname, first?.mon.nickname), open: () => setDialog({ type: 'name', field: 'nickname' }) },
      numeric('level', 'level', 'levelLong', mon.level, first?.mon.level, 1, 100),
      ...(has('nature') ? [natureField()] : []),
      ...(has('ability') ? [listed('ability', 'ability', 'ability', mon.ability, first?.mon.ability)] : []),
      ...(has('item') ? [listed('item', 'item', 'heldItem', mon.item ?? <i>{t('noItem')}</i>, first?.mon.item ?? undefined)] : []),
      ...(has('gender') ? [toggle('gender', 'gender', 'gender', mon.gender ?? 0, t(GENDERS[mon.gender ?? 0] ?? 'genderMale'), first?.mon.gender === undefined ? undefined : t(GENDERS[first.mon.gender] ?? 'genderMale'))] : []),
      ...(has('shiny') ? [toggle('shiny', 'shiny', 'shinyMon', mon.shiny ? 1 : 0, t(mon.shiny ? 'yes' : 'no'), first && t(first.mon.shiny ? 'yes' : 'no'))] : []),
      ...(has('alpha') ? [toggle('alpha', 'alpha', 'alphaMon', sheet?.alpha ? 1 : 0, t(sheet?.alpha ? 'yes' : 'no'), first && t(first.mon.sheet?.alpha ? 'yes' : 'no'))] : []),
      ...(has('ball') ? [listed('ball', 'ball', 'ball', sheet?.ball, first?.mon.sheet?.ball)] : []),
      ...(has('friendship') ? [numeric('friendship', 'friendship', 'friendship', sheet?.friendship ?? 0, first?.mon.sheet?.friendship, 0, 255, 5)] : []),
    ];
    if (page === 'more') return [
      ...(has('form') ? [listed('form', 'form', 'form', shown.formName || t('formCommon'), first && (first.formName || t('formCommon')))] : []),
      ...(has('tera') ? [listed('tera', 'tera', 'teraType', typeNames(language)[sheet?.tera ?? 0], typeNames(language)[first?.mon.sheet?.tera ?? 0])] : []),
      ...(has('metLevel') ? [numeric('metLevel', 'metLevel', 'metAt', sheet?.metLevel ?? 0, first?.mon.sheet?.metLevel, 0, 100)] : []),
      { id: 'trainer', label: t('owner'), value: mon.trainer, old: old(mon.trainer, first?.mon.trainer), open: () => setDialog({ type: 'name', field: 'trainer' }) },
      ...(shown.legal ? [] : [{ id: 'repair', label: t('repair'), value: null, action: true, open: () => change('repair', { op: 'repair' }) }]),
    ];
    if (page === 'moves') return [
      ...Array.from({ length: 4 }, (_, slot): Field => {
        const move = mon.moves?.[slot];
        return { id: `move${slot}`, label: move?.name ?? '', value: null, open: () => open('move', slot) };
      }),
      { id: 'levelMoves', label: t('quick_moves'), value: null, action: true, open: () => change('levelMoves', { op: 'levelMoves' }) },
    ];
    return [];
  };

  // Atributos: uma linha por atributo, com duas colunas de números.
  const stats = sheet?.stats.length ?? 6;
  const step = trainingStep(shown?.evMax ?? 252);
  const statValue = (index: number, side: 0 | 1) => soonNow.current[`${side ? 'ev' : 'iv'}${index}`] ?? (side ? sheet?.evs : sheet?.ivs)?.[index] ?? 0;
  const fixed = (index: number, side: 0 | 1) => fixedStat(sheet?.format ?? 9, index, side);
  const setStat = (index: number, side: 0 | 1, value: number) => {
    if (fixed(index, side)) return;
    const max = side ? shown!.evMax : sheet!.ivMax;
    change(`${side ? 'ev' : 'iv'}${index}`, { op: side ? 'ev' : 'iv', index, value: clamp(value, 0, max) });
  };
  const stepStat = (index: number, side: 0 | 1, by: number) => {
    const now = statValue(index, side);
    // As setas param nos múltiplos do passo, para chegar certinho em 252 e voltar a zero.
    setStat(index, side, side ? (by > 0 ? Math.floor(now / step) + 1 : Math.ceil(now / step) - 1) * step : now + by);
  };
  const writeStat = (index: number, side: 0 | 1) => !fixed(index, side) && amount(`${side ? 'ev' : 'iv'}${index}`, `${t(names[index])} · ${side ? sheet!.evKind : 'IV'}`, statValue(index, side), 0, side ? shown!.evMax : sheet!.ivMax, value => ({ op: side ? 'ev' : 'iv', index, value }));
  const statExtras: Field[] = page === 'stats' && shown ? [
    ...(has('nature') ? [natureField()] : []),
    { id: 'allIvs', label: t('allIvs', { kind: 'IV' }), value: null, action: true, open: () => change('ivs', { op: 'ivs', value: 31 }) },
    { id: 'noEvs', label: t('noEvs', { kind: sheet?.evKind ?? 'EV' }), value: null, action: true, open: () => change('evs', { op: 'evs', value: 0 }) },
  ] : [];

  const quick = shown ? quickFor(shown) : [];
  const lines = page === 'stats' ? statExtras : fields();
  const count = page === 'quick' ? quick.length : page === 'stats' ? stats + lines.length : lines.length;
  const at = clamp(row, 0, Math.max(0, count - 1));
  const turnTraining = (by: number) => { const next = TRAININGS[wrap(TRAININGS.indexOf(training) + by, TRAININGS.length)]; setTraining(next); mark('training', true, next); };
  const goTo = (next: EditorPage) => { setPage(next); setRow(0); setColumn(0); setFoot(null); };
  const turnPage = (by: number) => goTo(PAGES[wrap(PAGES.indexOf(page) + by, PAGES.length)]);
  const body = useList<HTMLDivElement>(`${page} ${at} ${column} ${foot}`, index => { setFoot(null); setRow(index); });
  /** Para cima e para baixo. Nos atributos: os IVs, depois os EVs e então o resto; no fim de tudo, os botões. */
  const walk = (by: number) => {
    const both = page === 'stats' ? stats : 0;
    const last = count + both - 1;
    const now = foot !== null ? last + 1 : at < both ? at + column * stats : at + both;
    const next = wrap(now + by, last + (dirty ? 2 : 1));
    setFoot(next > last ? 1 : null);
    if (next > last) return;
    if (next < both * 2) setColumn(next < both ? 0 : 1);
    setRow(next < both * 2 ? next % both : next - both);
  };

  const command = (value: Command) => {
    if (saving) return;
    if (dialog) { asked.current?.command(value); return; }
    if (list) { picker.current?.command(value); return; }
    if (value === 'back') { leave(); return; }
    if (!shown) return;
    // No teclado, V guarda e Z desfaz; no controle, Y guarda e View desfaz.
    if (value === 'send' || (value === 'restart' && device !== 'keyboard')) { keep(); return; }
    if (value === 'restart' || (value === 'nextGame' && device !== 'keyboard')) { undo(); return; }
    if (tabStep(value)) { turnPage(tabStep(value)); return; }
    if (foot !== null) {
      if (value === 'left' || value === 'right') setFoot(foot ? 0 : 1);
      else if (value === 'confirm') (foot ? keep : undo)();
      else if (value === 'down') walk(1);
      else if (value === 'up') { if (page === 'quick') { setFoot(null); setRow(count - 1); } else walk(-1); }
      return;
    }
    if (value === 'options' && !shown.legal) { change('repair', { op: 'repair' }); return; }
    if (page === 'quick') {
      const id = quick[at];
      const move = { left: -1, right: 1, up: -2, down: 2 }[value as 'left'];
      if (value === 'confirm' || value === 'select') mark(id);
      // No Treino marcado, os lados escolhem o tipo; nos outros cartões, andam.
      else if (id === 'training' && marks.includes(id) && splitsTraining(shown) && (value === 'left' || value === 'right')) turnTraining(move);
      else if (move && at + move >= 0 && at + move < count) setRow(at + move);
      else if (value === 'down' && dirty) setFoot(1);
      return;
    }
    if (value === 'up' || value === 'down') { walk(value === 'up' ? -1 : 1); return; }
    if (page === 'stats' && at < stats) {
      if (value === 'select') setColumn(column ? 0 : 1);
      else if (value === 'left' || value === 'right') stepStat(at, column, value === 'left' ? -1 : 1);
      else if (value === 'confirm') writeStat(at, column);
      return;
    }
    const field = lines[page === 'stats' ? at - stats : at];
    if (value === 'left' || value === 'right') field?.step?.(value === 'left' ? -1 : 1);
    else if (value === 'confirm') (field?.open ?? (() => field?.step?.(1)))();
    else if (value === 'select' && page === 'moves' && at < 4 && shown.mon.moves?.[at] && (shown.mon.moves.length > 1)) change(`move${at}`, { op: 'move', index: at, value: 0 });
  };
  useImperativeHandle(ref, () => ({ command, leave }));

  const close = keyNames(device, [1], ['Esc']);
  const hints: Hint[] = dialog ? [] : list ? [...pickerHints(t, device, hasTypes(list.kind)), { keys: close, label: t('back'), onClick: () => command('back') }] : [
    { keys: keyNames(device, [4, 5], ['Q', 'E']), label: t('hintEditorPage'), onClick: () => turnPage(1) },
    page === 'quick' ? { keys: ['←', '→', '↑', '↓'], label: t('hintNavigate') } : { keys: ['↑', '↓'], label: t('hintField') },
    ...(page === 'quick' ? [{ keys: keyNames(device, [0], ['Enter']), label: t('hintPick'), onClick: () => command('confirm') }] : [
      ...(page === 'moves' ? [] : [{ keys: ['←', '→'], label: t('hintChange') }]),
      { keys: keyNames(device, [0], ['Enter']), label: t('hintOpenList'), onClick: () => command('confirm') },
    ]),
    ...(page === 'stats' ? [{ keys: keyNames(device, [2], ['X']), label: t('hintSwapStat'), onClick: () => command('select') }] : []),
    ...(page === 'moves' ? [{ keys: keyNames(device, [2], ['X']), label: t('hintDropMove'), onClick: () => command('select') }] : []),
    { keys: keyNames(device, [3], ['V']), label: t(creating ? 'create' : 'keep'), onClick: keep },
    { keys: close, label: t('hintBack'), onClick: leave },
  ];
  const hintText = JSON.stringify(hints);
  const showHints = useRef(onHints);
  showHints.current = onHints;
  const current = useRef(hints);
  current.current = hints;
  // A legenda só muda quando o texto muda; as ações dela usam sempre o estado mais novo.
  useEffect(() => showHints.current(current.current.map((hint, index) => ({ ...hint, onClick: hint.onClick && (() => current.current[index]?.onClick?.()) }))), [hintText]);

  const items = useMemo<PickItem[]>(() => (list?.choices ?? []).map(choice => ({
    id: choice.id,
    label: choice.id === 0 && list!.kind === 'item' ? t('noItem') : choice.name || t('formCommon'),
    kinds: choice.types ?? undefined,
    dim: !choice.ok,
    icon: list!.kind === 'species' ? <SpeciesIcon species={choice.id} name="" /> : list!.kind === 'item' && choice.id ? <ItemIcon name={choice.name} /> : undefined,
    note: list!.kind === 'move' ? <MoveNote choice={choice} format={sheet?.format ?? 9} />
      : list!.kind === 'nature' ? choice.up !== null && choice.down !== null && <small>+{t(names[choice.up])} −{t(names[choice.down])}</small>
        : list!.kind === 'ability' ? choice.note && <small>{t('hidden')}</small>
          : list!.kind === 'species' ? <small>{choice.id}</small> : !choice.ok && <small>{t('ballOdd')}</small>,
  })), [list, t, sheet?.format]); // eslint-disable-line react-hooks/exhaustive-deps

  if (list) {
    const title: Record<ListKind, string> = { species: t(creating && !shown ? 'createPick' : 'species'), nature: t('nature'), ability: t('ability'), item: t('heldItem'), ball: t('ball'), form: t('form'), tera: t('teraType'), move: t('movePick', { number: String(list.slot + 1) }) };
    const start = { species: shown?.mon.species, nature: shown?.nature, item: shown?.item, ball: shown?.ball, form: shown?.form, tera: sheet?.tera ?? 0, move: shown?.mon.moves?.[list.slot]?.id, ability: list.choices.find(choice => choice.name === shown?.mon.ability)?.id }[list.kind];
    const goBack = () => { setList(null); if (creating && !shown) onClose(); };
    return (
      <div className="editor" data-testid="mon-editor" data-list={list.kind}>
        <button type="button" tabIndex={-1} className="editor-back" onClick={goBack}><span>‹ {title[list.kind]}</span><small>{creating && !shown && target.gameId === LAUNCHER_BOXES ? t('madeForGame', { game: games.find(game => game.id === madeFor)?.title ?? '' }) : place}</small></button>
        <Picker key={list.kind} ref={picker} device={device} items={items} start={start} kinds={hasTypes(list.kind) ? typeNames(language).map((_, id) => ({ id, label: <TypeBadge type={id} /> })) : undefined} columns={list.kind === 'species' ? 1 : list.kind === 'form' || list.kind === 'ability' || list.kind === 'nature' || list.kind === 'ball' ? 1 : undefined} onPick={pick} onBack={goBack} />
      </div>
    );
  }
  if (!shown) return <p>{note || t('editorOpening')}</p>;

  const { mon } = shown;
  const isOn = (index: number) => foot === null && index === at;
  const line = (field: Field, index: number) => (
    <div key={field.id} className={`editor-field ${isOn(index) ? 'is-active' : ''}`} data-field={field.id} data-action={field.action} role="button" tabIndex={-1}
      onClick={() => { if (index === at || field.action || !field.step) { setRow(index); field.open?.(); } else setRow(index); }}>
      <span>{field.label}</span>
      {field.value !== null && (
        <b data-changed={field.old !== undefined || undefined}>
          {field.old !== undefined && field.old !== null && <s>{field.old}</s>}
          {field.step && <Arrow way={-1} onStep={field.step} />}
          <span>{field.value}</span>
          {field.step ? <Arrow way={1} onStep={field.step} /> : <i>›</i>}
        </b>
      )}
    </div>
  );
  const number = (index: number, side: 0 | 1) => (
    <span className={isOn(index) && side === column ? 'is-cell' : ''} data-side={side} data-changed={first && !creating && (side ? first.mon.sheet?.evs : first.mon.sheet?.ivs)?.[index] !== statValue(index, side) || undefined}
      onClick={event => { event.stopPropagation(); if (index === at && side === column) writeStat(index, side); setRow(index); setColumn(side); }}>
      {[-1, 0, 1].map(way => (way === 0 ? statValue(index, side).toLocaleString(language)
        : !fixed(index, side) && <Arrow key={way} way={way as 1 | -1} onStep={by => { setRow(index); setColumn(side); stepStat(index, side, by); }} />))}
    </span>
  );
  const used = sheet?.evs.reduce((sum, value) => sum + value, 0) ?? 0;
  const parts = new Intl.ListFormat(language).format(problemGroups(shown.problems).map(group => t(`odd_${group}` as TextKey)));

  return (
    <div className="editor" data-testid="mon-editor" data-page={page}>
      <header className="sheet-head">
        <PokemonIcon pokemon={mon} />
        <div>
          <h3>{mon.nickname}{mon.shiny && ' ✨'} <small>{t('level')} {mon.level}</small></h3>
          <p className="sheet-types">
            {mon.types?.map(type => <TypeBadge key={type} type={type} />)}
            {creating ? <em className="editor-new">{t('isNew')}</em> : target.gameId === LAUNCHER_BOXES && sheet?.game && <small>{t('cameFrom', { game: sheet.game })}</small>}
          </p>
        </div>
      </header>
      <Tabs tabs={PAGES.map(id => ({ id, label: t(`page_${id}`) }))} active={page} keys={keyNames(device, [4, 5], ['Q', 'E'])} onTab={goTo} onStep={turnPage} />
      <div ref={body} className="editor-body">
        {page === 'quick' && (
          <>
            <div className="editor-cards">
              {quick.map((id, index) => {
                const done = !marks.includes(id) && quickDone(id, shown);
                const choosing = id === 'training' && splitsTraining(shown);
                return (
                  <button key={id} type="button" tabIndex={-1} className={`editor-card row ${isOn(index) ? 'is-active' : ''}`} aria-pressed={marks.includes(id)} data-quick={id} data-done={done || undefined} onClick={() => { setRow(index); mark(id); }}>
                    <em aria-hidden="true">{QUICK_ICONS[id]}</em>
                    <span>
                      <b>{t(`quick_${id}`)}</b>
                      <small>{choosing ? <><Arrow way={-1} onStep={turnTraining} />{t(`train_${training}`)}<Arrow way={1} onStep={turnTraining} /></> : t(done ? 'quickAlready' : `about_${id}`)}</small>
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="editor-note">{t('quickNote')}</p>
          </>
        )}
        {page === 'stats' && sheet && (
          <>
            <div className="editor-stats">
              <p><span>{t('stat')}</span><span /><span>{t('statTotal')}</span><span>IV</span><span>{sheet.evKind}</span></p>
              {sheet.stats.map((value, index) => (
                <div key={names[index]} className={`editor-stat ${isOn(index) ? 'is-active' : ''}`} data-stat={index} onClick={() => setRow(index)}>
                  <span>{t(names[index])}{index === sheet.up ? ' ▲' : index === sheet.down ? ' ▼' : ''}</span>
                  <i><i style={{ width: `${(value / (Math.max(...sheet.stats) * 1.05)) * 100}%` }} /></i><b>{value}</b>
                  {number(index, 0)}{number(index, 1)}
                </div>
              ))}
            </div>
            <p className="editor-note">{t('statHelp', { max: String(sheet.ivMax), kind: sheet.evKind })}{splitsTraining(shown) && ` ${t('statUsed', { used: String(used), total: String(shown.evTotal) })}`}</p>
            {lines.map((field, index) => line(field, stats + index))}
          </>
        )}
        {page === 'moves' && (
          <>
            {lines.slice(0, 4).map((field, index) => {
              const move = mon.moves?.[index];
              const facts = move && moveFacts(move.id, move.type, sheet?.format ?? 9);
              return (
                <div key={field.id} className={`editor-field editor-move ${isOn(index) ? 'is-active' : ''}`} data-field={field.id} role="button" tabIndex={-1} onClick={() => { setRow(index); field.open?.(); }}>
                  {move ? <><span>{move.name}</span><TypeBadge type={move.type} /><small>{facts && facts.power > 1 && `${t('movePower')} ${facts.power}`}</small><small>PP {move.maxPp}</small></> : <span><i>{t('emptyMove')}</i></span>}
                </div>
              );
            })}
            {line(lines[4], 4)}
          </>
        )}
        {(page === 'general' || page === 'more') && lines.map(line)}
        {page === 'more' && !shown.legal && <p className="editor-note">{t('repairNote')}</p>}
      </div>
      <button type="button" tabIndex={-1} className="editor-legal" role="status" data-legal={shown.legal || !dirty} data-testid="editor-legal" onClick={() => { if (!shown.legal) { setPage('more'); setRow(99); } }}>
        {note || (!dirty ? t('legalAsIs') : shown.legal ? `✔ ${t('legalYes')}` : `⚠ ${t('legalNo', { parts })}`)}
      </button>
      <p className="editor-buttons">
        <button type="button" tabIndex={-1} disabled={!dirty} className={foot === 0 ? 'is-active' : ''} onClick={undo}><kbd>{keyNames(device, [8], ['Z'])[0]}</kbd>{t(creating ? 'cancel' : 'undo')}</button>
        <button type="button" tabIndex={-1} className={`is-main ${foot === 1 ? 'is-active' : ''}`} disabled={saving || !dirty} onClick={keep}><kbd>{keyNames(device, [3], ['V'])[0]}</kbd>{saving ? t('bankMoving') : t(creating ? 'create' : 'keep')}</button>
      </p>
      {dialog?.type === 'amount' && <Amount ref={asked} device={device} near=".editor .is-active" title={dialog.title} value={dialog.value} min={dialog.min} max={dialog.max} onDone={value => { setDialog(null); change(dialog.key, dialog.change(value)); }} onBack={() => setDialog(null)} />}
      {dialog?.type === 'name' && (
        <NameEntry ref={asked} device={device} title={t(dialog.field === 'nickname' ? 'nickname' : 'owner')} value={dialog.field === 'nickname' ? shown.nicknamed ? mon.nickname : '' : mon.trainer} max={shown.nameMax} optional={dialog.field === 'nickname'}
          onDone={text => { setDialog(null); change(dialog.field, { op: dialog.field, text }); }} onBack={() => setDialog(null)} />
      )}
      {dialog?.type === 'undo' && <Ask ref={asked} question={t('undoAsk')} note={t('leaveEditNote', { pokemon: mon.nickname })} yes={t('undo')} no={t('leaveEditNo')} onYes={() => { setDialog(null); setFoot(null); setNote(''); if (first) settle(first); }} onNo={() => setDialog(null)} />}
      {dialog?.type === 'leave' && <Ask ref={asked} question={t('leaveEdit')} note={t('leaveEditNote', { pokemon: mon.nickname })} yes={t('leaveEditYes')} no={t('leaveEditNo')} onYes={() => onClose()} onNo={() => setDialog(null)} />}
    </div>
  );
}

const hasTypes = (kind: ListKind) => kind === 'move' || kind === 'species';

function Arrow({ way, onStep }: { way: 1 | -1; onStep: (by: number) => void }) {
  return <i aria-hidden="true" onClick={event => { event.stopPropagation(); onStep(way); }}>{way < 0 ? '◀' : '▶'}</i>;
}

function MoveNote({ choice, format }: { choice: MonChoice; format: number }) {
  const { t } = useI18n();
  const facts = moveFacts(choice.id, choice.types?.[0] ?? 0, format);
  return <>{!choice.ok && <small>{t('moveOdd')}</small>}{facts && facts.power > 1 && <small>{facts.power}</small>}<TypeBadge type={choice.types?.[0] ?? 0} /></>;
}
