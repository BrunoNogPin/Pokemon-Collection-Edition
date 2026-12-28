import { useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import type { PokemonInfo } from '../domain/bridge';
import { SEARCH_FIELDS, searching, searchOptions, found, type SearchField, type SearchOption, type SearchTerms } from '../domain/bankSearch';
import { useI18n, type TextKey } from '../domain/i18n';
import type { Command, Device } from '../domain/input';
import type { AskHandle } from './Ask';
import { Picker, type PickerHandle } from './Picker';
import { SpeciesIcon } from './PokemonIcon';
import { TypeBadge, typeNames } from './TypeBadge';
import { ItemIcon, keyNames } from './ui';
import { useList } from './useList';

interface SearchProps {
  ref: Ref<AskHandle>;
  device: Device;
  /** Todos os que estão nas caixas à mostra. */
  mons: readonly PokemonInfo[];
  terms: SearchTerms;
  onDone: (terms: SearchTerms) => void;
  onBack: () => void;
}

const LABELS: Record<SearchField, TextKey> = { species: 'species', typeA: 'searchTypeA', typeB: 'searchTypeB', move: 'searchMove', ability: 'ability', nature: 'nature', item: 'heldItem', ball: 'ball', gender: 'gender', shiny: 'shinyMon' };

/** Condições da procura, como nas caixas dos jogos. Só oferece o que há nas caixas à mostra. */
export function BankSearch({ ref, device, mons, terms: initial, onDone, onBack }: SearchProps) {
  const { language, t } = useI18n();
  const [terms, setTerms] = useState(initial);
  const [at, setAt] = useState(0);
  const [picking, setPicking] = useState<SearchField | null>(null);
  const picker = useRef<PickerHandle>(null);
  const types = typeNames(language);

  const options = useMemo((): Record<SearchField, SearchOption[]> => {
    const fixed: Partial<Record<SearchField, SearchOption[]>> = {
      typeA: types.map((label, type) => ({ value: type, label, type })), typeB: types.map((label, type) => ({ value: type, label, type })),
      gender: [{ value: 0, label: t('genderMale') }, { value: 1, label: t('genderFemale') }, { value: 2, label: t('searchNoGender') }],
      shiny: [{ value: 1, label: t('yes') }, { value: 0, label: t('no') }],
    };
    return Object.fromEntries(SEARCH_FIELDS.map(field => [field, fixed[field] ?? [...(field === 'item' ? [{ value: '', label: t('noItem') }] : []), ...searchOptions(mons, field)]])) as Record<SearchField, SearchOption[]>;
  }, [mons, types, t]);
  // Jogos antigos não têm natureza, habilidade nem bola: sem nada a escolher, a linha não aparece.
  const fields = SEARCH_FIELDS.filter(field => options[field].length > (field === 'item' ? 1 : 0) || terms[field] !== undefined);
  const count = useMemo(() => mons.filter(mon => found(mon, terms)).length, [mons, terms]);
  const rows = fields.length + 2;
  const list = useList<HTMLUListElement>(at, setAt);
  const set = (field: SearchField, value: string | number | undefined) => setTerms(now => ({ ...now, [field]: value }));
  const step = (field: SearchField, by: number) => {
    const all = options[field];
    const now = all.findIndex(option => option.value === terms[field]) + 1;
    const next = (now + by + all.length + 1) % (all.length + 1);
    set(field, next === 0 ? undefined : all[next - 1].value);
  };
  const run = () => onDone(terms);
  const confirm = (row = at) => { if (row < fields.length) setPicking(fields[row]); else if (row === fields.length) run(); else { setTerms({}); setAt(0); } };

  useImperativeHandle(ref, () => ({
    command(command: Command) {
      if (picking) { picker.current?.command(command); return; }
      if (command === 'back') onBack();
      else if (command === 'up' || command === 'down') setAt((at + (command === 'up' ? -1 : 1) + rows) % rows);
      else if ((command === 'left' || command === 'right') && at < fields.length) step(fields[at], command === 'left' ? -1 : 1);
      else if (command === 'confirm') confirm();
      else if (command === 'select' && at < fields.length) set(fields[at], undefined);
      else if (command === 'restart' || command === 'send' || command === 'search') run();
    },
  }));

  const show = (option: SearchOption | undefined): ReactNode => (option?.type !== undefined && option.species === undefined && picking === null && !option.item && types[option.type] === option.label ? <TypeBadge type={option.type} /> : option?.label);
  const icon = (option: SearchOption) => (option.species ? <SpeciesIcon species={option.species} name="" /> : option.item ? <ItemIcon name={option.item} /> : undefined);
  const buttons: [number, string, string][] = [[fields.length, t('searchGo', { count }), keyNames(device, [3], ['V'])[0]], [fields.length + 1, t('searchClear'), '']];
  return (
    <div className="bank-ask" role="dialog" aria-label={t('search')} data-testid="bank-search">
      <div className="search">
        <h3>{picking ? t(LABELS[picking]) : t('search')}</h3>
        {picking ? (
          <Picker ref={picker} device={device} columns={1} start={Math.max(0, options[picking].findIndex(option => option.value === terms[picking]) + 1)} onBack={() => setPicking(null)}
            items={[{ id: 0, label: t('dexAny') }, ...options[picking].map((option, index) => ({ id: index + 1, label: option.label, icon: icon(option), note: option.type !== undefined ? <TypeBadge type={option.type} /> : undefined }))]}
            onPick={id => { set(picking, id === 0 ? undefined : options[picking][id - 1].value); setPicking(null); }} />
        ) : (
          <>
            <ul ref={list} className="rows">
              {fields.map((field, index) => {
                const value = options[field].find(option => option.value === terms[field]);
                return (
                  <li key={field}>
                    <button type="button" tabIndex={-1} className={`row ${index === at ? 'is-active' : ''}`} data-field={field} onClick={() => { setAt(index); confirm(index); }}>
                      <span>{t(LABELS[field])}</span><strong data-set={terms[field] !== undefined || undefined}>{value ? show(value) : terms[field] !== undefined ? String(terms[field]) : t('dexAny')}</strong>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="bank-answers">
              {buttons.map(([index, label, key]) => (
                <button key={label} type="button" tabIndex={-1} disabled={index > fields.length && !searching(terms)} className={at === index ? 'is-active' : ''} onClick={() => confirm(index)}>{key && <kbd>{key}</kbd>}{label}</button>
              ))}
            </p>
            <p className="bank-note">{t('searchNote')}</p>
          </>
        )}
      </div>
    </div>
  );
}
