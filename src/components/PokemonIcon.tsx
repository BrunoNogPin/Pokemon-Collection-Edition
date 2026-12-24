import type { PokemonInfo } from '../domain/bridge';

const LAST_ICON = 898; // o pacote de ícones vai até a 8ª geração

export function SpeciesIcon({ species, name }: { species: number; name: string }) {
  return <img className="pokemon-icon" loading="lazy" src={`./sprites/${species > LAST_ICON ? 'unknown' : species}.png`} alt={name} />;
}

export function PokemonIcon({ pokemon }: { pokemon: PokemonInfo }) {
  const name = pokemon.egg ? 'egg' : pokemon.species > LAST_ICON ? 'unknown' : `${pokemon.shiny ? 'shiny/' : ''}${pokemon.species}`;
  return <img className="pokemon-icon" src={`./sprites/${name}.png`} alt={pokemon.name} title={`${pokemon.name} · ${pokemon.level}`} />;
}
