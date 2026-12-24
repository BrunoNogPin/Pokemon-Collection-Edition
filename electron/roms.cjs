// Reconhece as ROMs pelo cabeçalho do cartucho (o nome do arquivo não importa).
const path = require('node:path');
const fs = require('node:fs');

// Os 3 primeiros caracteres do código do jogo; o 4º é a região.
const NDS_CODES = {
  ADA: 'diamond', APA: 'pearl', CPU: 'platinum', IPK: 'heartgold', IPG: 'soulsilver',
  IRB: 'black', IRA: 'white', IRE: 'black-2', IRD: 'white-2',
};
const GBA_CODES = { AXV: 'ruby', AXP: 'sapphire', BPE: 'emerald', BPR: 'firered', BPG: 'leafgreen' };
const GB_TITLES = [
  ['POKEMON RED', 'red'], ['POKEMON GREEN', 'green'], ['POKEMON BLUE', 'blue'], ['POKEMON YELLOW', 'yellow'],
  ['POKEMON_GLD', 'gold'], ['POKEMON_SLV', 'silver'], ['PM_CRYSTAL', 'crystal'],
];

const ROM_EXTENSIONS = ['.gb', '.gbc', '.gba', '.nds', '.3ds', '.cci', '.cxi'];

/** gameId do catálogo a partir do cabeçalho, ou null. */
function identifyHeader(header, extension) {
  const ascii = (start, end) => header.subarray(start, end).toString('latin1');
  if (extension === '.nds') return NDS_CODES[ascii(0x0c, 0x0f)] ?? null;
  if (extension === '.gba') return GBA_CODES[ascii(0xac, 0xaf)] ?? null;
  if (extension === '.gb' || extension === '.gbc') {
    const title = ascii(0x134, 0x144);
    return GB_TITLES.find(([prefix]) => title.startsWith(prefix))?.[1] ?? null;
  }
  return null;
}

function readHeader(file) {
  const buffer = Buffer.alloc(0x200);
  const handle = fs.openSync(file, 'r');
  try { fs.readSync(handle, buffer, 0, buffer.length, 0); }
  finally { fs.closeSync(handle); }
  return buffer;
}

/** Procura ROMs nas pastas (e um nível de subpastas). A primeira encontrada vence. */
function scanRoms(directories) {
  const found = {};
  const visit = (directory, depth) => {
    let entries;
    try { entries = fs.readdirSync(directory, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) { if (depth > 0) visit(file, depth - 1); continue; }
      const extension = path.extname(entry.name).toLowerCase();
      if (!ROM_EXTENSIONS.includes(extension)) continue;
      try {
        const gameId = identifyHeader(readHeader(file), extension);
        if (gameId && !found[gameId]) found[gameId] = file;
      } catch { /* arquivo ilegível: ignora */ }
    }
  };
  for (const directory of directories) visit(directory, 1);
  return found;
}

module.exports = { ROM_EXTENSIONS, identifyHeader, scanRoms };
