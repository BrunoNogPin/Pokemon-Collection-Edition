import { describe, expect, it } from 'vitest';
import type { PokemonInfo } from './bridge';
import { fits, nextSpot, showCode, sortOffers } from './trade';

const mon = (species: number, level: number, extra = {}) => ({ species, level, shiny: false, egg: false, ...extra }) as PokemonInfo;

describe('tela das trocas', () => {
  it('mostra o código em grupos de quatro', () => expect(showCode('1234567890123456')).toBe('1234-5678-9012-3456'));

  it('só serve quem cumpre o pedido inteiro', () => {
    const want = { species: 25, minLevel: 20, shiny: true };
    expect(fits(mon(25, 20, { shiny: true }), want)).toBe(true);
    for (const other of [mon(25, 20), mon(25, 19, { shiny: true }), mon(26, 50, { shiny: true }), mon(25, 20, { shiny: true, egg: true })]) expect(fits(other, want)).toBe(false);
  });

  it('põe na frente os pedidos que dá para atender', () => {
    const offer = (id: string, species: number, at: number) => ({ id, at, mon: { species: 1, level: 1, shiny: false }, want: { species, minLevel: 1, shiny: false } });
    expect(sortOffers([offer('novo', 6, 3), offer('tenho', 25, 1), offer('velho', 6, 2)], [mon(25, 5)]).map(entry => entry.offer.id)).toEqual(['tenho', 'novo', 'velho']);
  });

  it('anda para o item mais perto na direção pedida', () => {
    const spot = (key: string, left: number, top: number) => ({ key, left, top, right: left + 10, bottom: top + 10 });
    const all = [spot('a', 0, 0), spot('b', 20, 0), spot('c', 0, 20), spot('d', 20, 20)];
    expect(nextSpot(all, all[0], 'right')).toBe('b');
    expect(nextSpot(all, all[0], 'down')).toBe('c');
    expect(nextSpot(all, all[3], 'up')).toBe('b');
    expect(nextSpot(all, all[0], 'left')).toBeNull();
  });
});
