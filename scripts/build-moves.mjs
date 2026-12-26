// Gera src/data/moves.json (categoria, poder e precisão de cada golpe, por geração) com os dados da PokeAPI (BSD-3).
//   node scripts/build-moves.mjs
import { writeFileSync } from 'node:fs';

const SOURCE = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/';
const table = async name => {
  const response = await fetch(`${SOURCE}${name}.csv`);
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  const [head, ...rows] = (await response.text()).trim().split(/\r?\n/).map(line => line.split(','));
  return rows.map(row => Object.fromEntries(head.map((key, index) => [key, row[index] === '' ? null : Number.isNaN(Number(row[index])) ? row[index] : Number(row[index])])));
};
const [moves, changes, groups] = await Promise.all(['moves', 'move_changelog', 'version_groups'].map(table));
const orderOf = Object.fromEntries(groups.map(group => [group.id, group.order]));
/** Último lançamento de cada geração. */
const lastOf = groups.reduce((last, group) => ({ ...last, [group.generation_id]: Math.max(last[group.generation_id] ?? 0, group.order) }), {});
const lines = moves.filter(move => move.id < 10000).map(move => {
  // A tabela guarda o valor de antes de cada mudança: vale a primeira mudança depois da geração.
  const history = changes.filter(change => change.move_id === move.id).sort((a, b) => orderOf[a.changed_in_version_group_id] - orderOf[b.changed_in_version_group_id]);
  const value = (generation, key) => history.find(change => orderOf[change.changed_in_version_group_id] > lastOf[generation] && change[key] !== null)?.[key] ?? move[key];
  const now = [move.power ?? 0, move.accuracy ?? 0];
  const old = {};
  for (let generation = move.generation_id; generation < 9; generation++) {
    const then = [value(generation, 'power') ?? 0, value(generation, 'accuracy') ?? 0];
    if (then.join() !== now.join()) old[generation] = then;
  }
  return `"${move.id}":${JSON.stringify([move.damage_class_id, ...now, ...(Object.keys(old).length ? [old] : [])])}`;
});
writeFileSync(new URL('../src/data/moves.json', import.meta.url), `{\n${lines.join(',\n')}\n}\n`);
console.log(`${lines.length} golpes.`);
