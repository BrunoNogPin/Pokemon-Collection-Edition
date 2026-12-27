import { useEffect, useRef, type RefObject } from 'react';
import { FOLLOW, ITEMS, reveal } from '../domain/scroll';

/** O analógico direito rolou a lista: onFollow recebe o item que passa a ser o escolhido e a ordem dele. */
export function useFollow(list: RefObject<HTMLElement | null>, onFollow: (index: number, item: HTMLElement) => void) {
  // Sem dependências: a lista pode aparecer depois, e onFollow muda a cada desenho.
  useEffect(() => {
    const element = list.current;
    if (!element) return;
    const follow = ({ target }: Event) => { if (target instanceof HTMLElement) onFollow([...element.querySelectorAll(ITEMS)].indexOf(target), target); };
    element.addEventListener(FOLLOW, follow);
    return () => element.removeEventListener(FOLLOW, follow);
  });
}

/** Lista que rola: o escolhido fica sempre à vista quando changed muda, e a seleção acompanha o analógico direito. */
export function useList<T extends HTMLElement>(changed: unknown, onFollow: (index: number) => void) {
  const list = useRef<T>(null);
  useEffect(() => reveal(list.current?.querySelector('.is-active')), [changed]);
  useFollow(list, onFollow);
  return list;
}
