import type { PokemonInfo } from './bridge';

export interface TradeSlot { box: number; index: number }
export interface TradeMon { species: number; level: number; shiny: boolean; form?: string | null; gender?: number; item?: string | null }
export interface TradeWant { species: number; minLevel: number; shiny: boolean }
export interface TradeOffer { id: string; mon: TradeMon; want: TradeWant; at: number }
export type TradeNotice = { key: string; at: number; name?: string; mon?: PokemonInfo; sent?: PokemonInfo; place?: number };
export interface TradeView {
  code: string; name: string; online: boolean; connected: boolean;
  friends: { code: string; name: string }[];
  invites: { id: string; name: string; code: string }[];
  /** Código de quem estamos chamando. */
  calling: string | null;
  room: { name: string; code: string; mine: PokemonInfo | null; theirs: PokemonInfo | null; ready: boolean; theirsReady: boolean; trading: boolean } | null;
  wonder: { mon: PokemonInfo; since: number } | null;
  /** O que está no cofre: pedidos no GTS e trocas esperando resposta. */
  pending: { id: string; kind: 'friend' | 'wonder' | 'gts'; state: string; mon: PokemonInfo; want: TradeWant | null; wanted: TradeMon | null; at: number }[];
  offers: TradeOffer[];
  history: { kind: string; at: number; sent: PokemonInfo; got: PokemonInfo; name: string | null }[];
  notice: TradeNotice | null;
}
export type TradeAnswer = { ok: boolean; error: string | null; view: TradeView | null };

/** 1234-5678-9012-3456 */
export const showCode = (code: string) => code.replace(/(\d{4})(?=\d)/g, '$1-');
export const fits = (mon: PokemonInfo, want: TradeWant) => !mon.egg && mon.species === want.species && mon.level >= want.minLevel && (!want.shiny || mon.shiny);
/** Os pedidos que a pessoa pode atender vêm primeiro; depois, os mais novos. */
export function sortOffers(offers: readonly TradeOffer[], owned: readonly PokemonInfo[]) {
  return offers.map(offer => ({ offer, have: owned.some(mon => fits(mon, offer.want)) })).sort((a, b) => Number(b.have) - Number(a.have) || b.offer.at - a.offer.at);
}

export interface Spot { key: string; left: number; top: number; right: number; bottom: number }
/** O item seguinte numa direção: o mais perto entre os que estão daquele lado, preferindo a mesma linha ou coluna. */
export function nextSpot(spots: readonly Spot[], from: Spot, way: 'left' | 'right' | 'up' | 'down'): string | null {
  const across = way === 'left' || way === 'right';
  let best: string | null = null, least = Infinity;
  for (const spot of spots) {
    if (spot.key === from.key) continue;
    const ahead = way === 'left' ? from.left - spot.right : way === 'right' ? spot.left - from.right : way === 'up' ? from.top - spot.bottom : spot.top - from.bottom;
    if (ahead < -4) continue;
    const gap = across ? Math.max(0, spot.top - from.bottom, from.top - spot.bottom) : Math.max(0, spot.left - from.right, from.left - spot.right);
    const off = across ? Math.abs((spot.top + spot.bottom) - (from.top + from.bottom)) / 2 : Math.abs((spot.left + spot.right) - (from.left + from.right)) / 2;
    const cost = Math.max(0, ahead) + gap * 3 + off * 0.2;
    if (cost < least) { least = cost; best = spot.key; }
  }
  return best;
}
