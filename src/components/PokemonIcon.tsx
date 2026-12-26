import type { PokemonInfo } from '../domain/bridge';

const LAST_ICON = 1025;

export function SpeciesIcon({ species, name }: { species: number; name: string }) {
  return <img className="pokemon-icon" loading="lazy" src={`./sprites/${species > LAST_ICON ? 'unknown' : species}.webp`} alt={name} />;
}

export function PokemonIcon({ pokemon }: { pokemon: PokemonInfo }) {
  const name = pokemon.egg ? 'egg' : pokemon.species > LAST_ICON ? 'unknown' : `${pokemon.shiny ? 'shiny/' : ''}${pokemon.species}`;
  return <img className="pokemon-icon" src={`./sprites/${name}.webp`} alt={pokemon.name} title={`${pokemon.name} · ${pokemon.level}`} />;
}
