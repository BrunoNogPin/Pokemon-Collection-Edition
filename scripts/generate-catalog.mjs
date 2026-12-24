import { readFile, writeFile, mkdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const markdown = await readFile(new URL('Pokemon_Main_Core_Games.md', root), 'utf8');
const rows = markdown.split(/\r?\n/)
  .filter(line => line.startsWith('| Geração') && !line.includes('Nome do Jogo'))
  .map(line => line.split('|').slice(1, -1).map(cell => cell.replace(/\s+/g, ' ').trim()));
// Uma entrada por linha editorial. Anos são os da documentação, não datas verificadas.
// id, região, plataforma, geração, tipo, [id da versão, título, Pokémon de capa, cor]
const definitions = [
  ['red-green-blue', 'Kanto', 'Game Boy', 1, 'original', [['red', 'Red', 'Charizard', '#de6550'], ['green', 'Green', 'Venusaur', '#70a77a'], ['blue', 'Blue', 'Blastoise', '#599fc6']]],
  ['yellow', 'Kanto', 'Game Boy', 1, 'enhanced', [['yellow', 'Yellow', 'Pikachu', '#e8bf59']]],
  ['gold-silver', 'Johto', 'Game Boy Color', 2, 'original', [['gold', 'Gold', 'Ho-Oh', '#d3ac55'], ['silver', 'Silver', 'Lugia', '#aabbd2']]],
  ['crystal', 'Johto', 'Game Boy Color', 2, 'enhanced', [['crystal', 'Crystal', 'Suicune', '#70c1c6']]],
  ['ruby-sapphire', 'Hoenn', 'Game Boy Advance', 3, 'original', [['ruby', 'Ruby', 'Groudon', '#d97061'], ['sapphire', 'Sapphire', 'Kyogre', '#658dd6']]],
  ['firered-leafgreen', 'Kanto', 'Game Boy Advance', 3, 'remake', [['firered', 'FireRed', 'Charizard', '#e88a55'], ['leafgreen', 'LeafGreen', 'Venusaur', '#82b773']]],
  ['emerald', 'Hoenn', 'Game Boy Advance', 3, 'enhanced', [['emerald', 'Emerald', 'Rayquaza', '#54bc92']]],
  ['diamond-pearl', 'Sinnoh', 'Nintendo DS', 4, 'original', [['diamond', 'Diamond', 'Dialga', '#8daed9'], ['pearl', 'Pearl', 'Palkia', '#ce9ebe']]],
  ['platinum', 'Sinnoh', 'Nintendo DS', 4, 'enhanced', [['platinum', 'Platinum', 'Giratina', '#b6b4a9']]],
  ['heartgold-soulsilver', 'Johto', 'Nintendo DS', 4, 'remake', [['heartgold', 'HeartGold', 'Ho-Oh', '#ddb061'], ['soulsilver', 'SoulSilver', 'Lugia', '#aabbd2']]],
  ['black-white', 'Unova', 'Nintendo DS', 5, 'original', [['black', 'Black', 'Reshiram', '#b4c4c0'], ['white', 'White', 'Zekrom', '#95a5bb']]],
  ['black2-white2', 'Unova', 'Nintendo DS', 5, 'sequel', [['black2', 'Black 2', 'Black Kyurem', '#81b3cf'], ['white2', 'White 2', 'White Kyurem', '#de9b75']]],
  ['x-y', 'Kalos', 'Nintendo 3DS', 6, 'original', [['x', 'X', 'Xerneas', '#69b6dd'], ['y', 'Y', 'Yveltal', '#d9777f']]],
  ['omega-alpha', 'Hoenn', 'Nintendo 3DS', 6, 'remake', [['omega-ruby', 'Omega Ruby', 'Primal Groudon', '#d97061'], ['alpha-sapphire', 'Alpha Sapphire', 'Primal Kyogre', '#658dd6']]],
  ['sun-moon', 'Alola', 'Nintendo 3DS', 7, 'original', [['sun', 'Sun', 'Solgaleo', '#efb960'], ['moon', 'Moon', 'Lunala', '#a18bd2']]],
  ['ultra-sun-moon', 'Alola', 'Nintendo 3DS', 7, 'enhanced', [['ultra-sun', 'Ultra Sun', 'Dusk Mane Necrozma', '#dfac5a'], ['ultra-moon', 'Ultra Moon', 'Dawn Wings Necrozma', '#a18bd2']]],
  ['lets-go', 'Kanto', 'Nintendo Switch', 7, 'remake', [['lets-go-pikachu', "Let's Go, Pikachu!", 'Pikachu', '#e8bf59'], ['lets-go-eevee', "Let's Go, Eevee!", 'Eevee', '#c5a477']]],
  ['sword-shield', 'Galar', 'Nintendo Switch', 8, 'original', [['sword', 'Sword', 'Zacian', '#73bdd2'], ['shield', 'Shield', 'Zamazenta', '#d780a1']]],
  ['brilliant-shining', 'Sinnoh', 'Nintendo Switch', 8, 'remake', [['brilliant-diamond', 'Brilliant Diamond', 'Dialga', '#8daed9'], ['shining-pearl', 'Shining Pearl', 'Palkia', '#ce9ebe']]],
  ['legends-arceus', 'Hisui', 'Nintendo Switch', 8, 'legends', [['legends-arceus', 'Legends: Arceus', 'Arceus', '#b4c99d']]],
  ['scarlet-violet', 'Paldea', 'Nintendo Switch', 9, 'original', [['scarlet', 'Scarlet', 'Koraidon', '#dd7965'], ['violet', 'Violet', 'Miraidon', '#a18bd2']]],
  ['legends-za', 'Kalos', 'Nintendo Switch / Switch 2', 9, 'legends', [['legends-za', 'Legends: Z-A', 'Não definido neste catálogo', '#79c5ab']]],
];
if (rows.length !== definitions.length) throw new Error(`Esperadas ${definitions.length} linhas editoriais, encontradas ${rows.length}. Revisar mapeamento antes de gerar.`);
const groups = definitions.map(([id, region, platform, generation, kind, versions], index) => {
  const [sourceGeneration, sourceTitle, year, developer, credits, synopsis] = rows[index];
  if (!sourceGeneration || !synopsis || !Number.isInteger(Number(year))) throw new Error(`Linha editorial inválida: ${index + 1}`);
  return {
    id: `rel-${id}`, region, platform, generation, kind, year: Number(year), order: index,
    label: versions.map(version => version[1]).join(' / '), synopsis, developer, credits,
    metadataStatus: 'editorial-unverified', sourceTitle,
    games: versions.map(([gameId, title, mascot, accent]) => ({ id: gameId, title: `Pokémon ${title}`, version: title, mascot, accent })),
  };
});
await mkdir(new URL('src/data/', root), { recursive: true });
await writeFile(new URL('src/data/catalog.json', root), `${JSON.stringify({ schemaVersion: 1, yearPolicy: 'Anos da base editorial; revisão de datas regionais pendente.', groups }, null, 2)}\n`);
console.log(`Catálogo gerado: ${groups.length} grupos, ${groups.reduce((total, group) => total + group.games.length, 0)} versões.`);