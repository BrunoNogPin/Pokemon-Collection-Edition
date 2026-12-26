import type { PokemonInfo } from '../domain/bridge';
import { iconName } from '../domain/icons';

export function SpeciesIcon({ species, name }: { species: number; name: string }) {
  return <img className="pokemon-icon" loading="lazy" src={`./sprites/${iconName({ species })}.webp`} alt={name} />;
}

export function PokemonIcon({ pokemon }: { pokemon: PokemonInfo }) {
  return <img className="pokemon-icon" src={`./sprites/${iconName(pokemon)}.webp`} alt={pokemon.name} title={`${pokemon.name} · ${pokemon.level}`} />;
}
