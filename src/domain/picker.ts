// Procura nas listas longas: itens, espécies e golpes.
interface Entry { label: string; kinds?: readonly number[] }

export const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Os que têm o texto no nome (os que começam por ele vêm antes) e, se pedido, aquele tipo. */
export function matching<T extends Entry>(items: readonly T[], query: string, kind?: number): T[] {
  const wanted = plain(query.trim());
  const found = items.filter(item => (kind === undefined || item.kinds?.includes(kind)) && plain(item.label).includes(wanted));
  if (!wanted) return found;
  const starts = (item: T) => plain(item.label).startsWith(wanted);
  return [...found.filter(starts), ...found.filter(item => !starts(item))];
}

/** Primeiro da próxima letra (ou da anterior), numa lista em ordem alfabética; dá a volta no fim. */
export function jumpInitial(items: readonly Entry[], at: number, step: number): number {
  if (items.length === 0) return 0;
  const initial = (index: number) => plain(items[index].label)[0];
  const firsts = items.map((_item, index) => index).filter(index => index === 0 || initial(index) !== initial(index - 1));
  const now = firsts.filter(first => first <= at).length - 1;
  return firsts[(now + step + firsts.length) % firsts.length];
}

/** Número escolhido casa a casa: soma step na casa place (0 = unidades), sem sair dos limites. */
export const turnDigit = (value: number, place: number, step: number, min: number, max: number) => Math.min(max, Math.max(min, value + step * 10 ** place));
