// Reconhece as ROMs pelo cabeçalho do cartucho (o nome do arquivo não importa).
const path = require('node:path');
const fs = require('node:fs');

// Os 3 primeiros caracteres do código do jogo; o 4º é a região.
const NDS_CODES = {
  ADA: 'diamond', APA: 'pearl', CPU: 'platinum', IPK: 'heartgold', IPG: 'soulsilver',
  IRB: 'black', IRA: 'white', IRE: 'black2', IRD: 'white2',
};
// Título do cartucho de 3DS (parte baixa do ID).
const N3DS_TITLES = {
  0x055d00: 'x', 0x055e00: 'y', 0x11c400: 'omega-ruby', 0x11c500: 'alpha-sapphire',
  0x164800: 'sun', 0x175e00: 'moon', 0x1b5000: 'ultra-sun', 0x1b5100: 'ultra-moon',
};
const GBA_CODES = { AXV: 'ruby', AXP: 'sapphire', BPE: 'emerald', BPR: 'firered', BPG: 'leafgreen' };
const GB_TITLES = [
  ['POKEMON RED', 'red'], ['POKEMON GREEN', 'green'], ['POKEMON BLUE', 'blue'], ['POKEMON YELLOW', 'yellow'],
  ['POKEMON_GLD', 'gold'], ['POKEMON_SLV', 'silver'], ['PM_CRYSTAL', 'crystal'],
];

const ROM_EXTENSIONS = ['.gb', '.gbc', '.gba', '.nds', '.3ds', '.cci', '.cxi'];
// O conteúdo dos jogos de Switch é cifrado: não dá para reconhecê-los sozinho, só pela escolha da pessoa.
const SWITCH_EXTENSIONS = ['.xci', '.nsp'];

/** gameId do catálogo a partir do cabeçalho, ou null. */
function identifyHeader(header, extension) {
  const ascii = (start, end) => header.subarray(start, end).toString('latin1');
  if (extension === '.nds') return NDS_CODES[ascii(0x0c, 0x0f)] ?? null;
  if (extension === '.gba') return GBA_CODES[ascii(0xac, 0xaf)] ?? null;
  if (extension === '.gb' || extension === '.gbc') {
    const title = ascii(0x134, 0x144);
    return GB_TITLES.find(([prefix]) => title.startsWith(prefix))?.[1] ?? null;
  }
  if (['.3ds', '.cci', '.cxi'].includes(extension)) {
    // .3ds/.cci começam por NCSD (imagem do cartucho); .cxi, por NCCH (só o programa).
    const offset = { NCSD: 0x108, NCCH: 0x118 }[ascii(0x100, 0x104)];
    return offset ? N3DS_TITLES[header.readUInt32LE(offset)] ?? null : null;
  }
  return null;
}

function readHeader(file, size = 0x200) {
  const buffer = Buffer.alloc(size);
  const handle = fs.openSync(file, 'r');
  try { fs.readSync(handle, buffer, 0, buffer.length, 0); }
  finally { fs.closeSync(handle); }
  return buffer;
}

/** Código de 4 letras de um jogo de DS (ex.: IRBO). */
const readGameCode = file => readHeader(file).toString('latin1', 0x0c, 0x10).replace(/[^A-Z0-9]/g, '');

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

module.exports = { ROM_EXTENSIONS, SWITCH_EXTENSIONS, identifyHeader, readGameCode, scanRoms };
