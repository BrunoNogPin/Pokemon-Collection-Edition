// Monta src/data/dex/<idioma>.json: categoria e descrições de cada Pokémon, por jogo. Fonte: dados abertos da PokeAPI (BSD-3).
//   node scripts/build-dex-texts.mjs [pasta com os .csv]     sem a pasta, baixa os arquivos
// O português (pt.json) não vem daqui: os jogos não têm versão no idioma, e ele foi traduzido do en.json. Texto novo em inglês pede tradução nova; um teste acusa.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const target = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/data/dex');
const SOURCE = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv';
/** Idiomas da PokeAPI, em ordem de preferência. */
const LANGUAGES = { en: [9], es: [7, 9], ja: [11, 1] };

const folder = process.argv[2];
const read = async name => (folder ? fs.readFileSync(path.join(folder, `${name}.csv`), 'utf8') : (await fetch(`${SOURCE}/${name}.csv`)).text());

/** Linhas de um CSV, sem o cabeçalho; os textos têm vírgulas e quebras de linha entre aspas. */
function rows(text) {
  const result = [];
  let row = [], cell = '', quoted = false;
  for (let at = 0; at < text.length; at += 1) {
    const char = text[at];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[at + 1] === '"') { cell += '"'; at += 1; } else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === ',') { row.push(cell); cell = ''; }
    else if (char === '\n') { result.push([...row, cell.replace(/\r$/, '')]); row = []; cell = ''; }
    else cell += char;
  }
  return result.slice(1);
}

const catalog = JSON.parse(fs.readFileSync(path.join(target, '../catalog.json'), 'utf8'));
const known = new Set(catalog.groups.flatMap(group => group.games.map(game => game.id)));
const versions = new Map(rows(await read('versions')).map(([id, , name]) => [id, name.replace(/^(black|white)-2$/, '$12')]).filter(([, name]) => known.has(name)));
const names = rows(await read('pokemon_species_names'));
const flavors = rows(await read('pokemon_species_flavor_text'));
const clean = text => text.replace(/\u00ad\s*/g, '').replace(/[\s\f]+/g, ' ').trim();

fs.mkdirSync(target, { recursive: true });
for (const [language, order] of Object.entries(LANGUAGES)) {
  const genus = {};
  /** espécie -> texto -> jogos */
  const texts = {};
  for (const code of order.map(String)) {
    for (const [species, local, , kind] of names) if (local === code && kind) genus[species] ??= kind;
    const filled = new Set(Object.entries(texts).flatMap(([species, list]) => [...list.values()].flat().map(game => `${species} ${game}`)));
    for (const [species, version, local, text] of flavors) {
      const game = versions.get(version);
      if (local !== code || !game || filled.has(`${species} ${game}`)) continue;
      const list = texts[species] ??= new Map();
      list.set(clean(text), [...list.get(clean(text)) ?? [], game]);
    }
  }
  const file = path.join(target, `${language}.json`);
  fs.writeFileSync(file, `${JSON.stringify({ genus, texts: Object.fromEntries(Object.entries(texts).map(([species, list]) => [species, [...list].map(([text, games]) => [games.join(' '), text])])) })}\n`);
  console.log(`${path.basename(file)}: ${Object.keys(genus).length} categorias, ${Object.keys(texts).length} com descrição, ${Math.round(fs.statSync(file).size / 1024)} KB`);
}
