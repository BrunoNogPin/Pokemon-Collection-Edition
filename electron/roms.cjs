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
// O conteúdo destes é cifrado: não dá para reconhecê-los sozinho, só pela escolha da pessoa.
const SWITCH_EXTENSIONS = ['.xci', '.nsp'];
// Cópia de Switch já aberta, num arquivo só (github.com/a55uka/nup). Diz de que jogos ela é.
const NUP_EXTENSION = '.nup';
const SWITCH_TITLES = {
  '0100a3d008c5c000': 'scarlet', '01008f6008c5e000': 'violet', '0100f43008c44000': 'legends-za',
  '010003f003a34000': 'lets-go-pikachu', '0100187003a36000': 'lets-go-eevee', '01001f5010dfa000': 'legends-arceus',
  '0100abf008968000': 'sword', '01008db008c2c000': 'shield',
};
// Os recompilados destes jogos só leem a pasta extraída, não o .nup.
const FOLDER_ONLY = new Set(['lets-go-pikachu', 'lets-go-eevee', 'legends-arceus', 'sword', 'shield']);
// Pasta extraída: início do ID de compilação de exefs/main, só das versões que os recompilados aceitam.
const SWITCH_BUILDS = {
  '421c5411b487eb4d': 'scarlet', '709bfd6611529864': 'violet', // 4.0.0
  '7222e13ecf6adb32': 'legends-za', '8a1c86c437394b69': 'legends-za', 'b1f12fd919eae86a': 'legends-za', // 1.0.0, 2.0.0 e 2.0.2
  '1c375692de4f4b87': 'lets-go-pikachu', 'c208db6a4ef4361f': 'lets-go-pikachu', // 1.0.0 e 1.0.2
  '0a3f0d21e67dad80': 'lets-go-eevee', '5831ec64d6b696fd': 'lets-go-eevee', // 1.0.0 e 1.0.2
  'aee8f150dda1b5a8': 'legends-arceus', // 1.1.1
  'a3b75bcd3311385a': 'sword', // 1.3.2
};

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

function readHeader(file, size = 0x200, start = 0) {
  const buffer = Buffer.alloc(size);
  const handle = fs.openSync(file, 'r');
  try { fs.readSync(handle, buffer, 0, buffer.length, start); }
  finally { fs.closeSync(handle); }
  return buffer;
}

/** De que jogo é uma pasta extraída, em qualquer versão: o ID em exefs/main.npdm (bloco ACI0). null se não der para saber. */
function folderGame(folder) {
  try {
    const meta = readHeader(path.join(folder, 'exefs', 'main.npdm'), 0x1000);
    return SWITCH_TITLES[meta.readBigUInt64LE(meta.readUInt32LE(0x70) + 0x10).toString(16).padStart(16, '0')] ?? null;
  } catch { return null; }
}

/** Jogos de Switch num .nup ou numa pasta extraída (exefs + romfs); lista vazia se não for nenhum dos dois. */
function switchGamesIn(source) {
  try {
    if (fs.statSync(source).isDirectory()) {
      const game = SWITCH_BUILDS[readHeader(path.join(source, 'exefs', 'main')).toString('hex', 0x40, 0x48)];
      if (game) return [game];
      // O programa não publica o ID de compilação de Shield 1.3.2: vale o do jogo, e o preparo confere o resto.
      return folderGame(source) === 'shield' ? ['shield'] : [];
    }
    return [...new Set(nupPackages(source).map(entry => entry.game).filter(Boolean))];
  } catch { return []; }
}

/** Pacotes de um .nup (jogo, atualização ou DLC). Depois do cabeçalho vem o índice: 0x30 bytes e um registro de 0x40 por pacote. */
function nupPackages(source) {
  const start = readHeader(source);
  if (start.toString('latin1', 0, 4) !== 'NUP\x01') return [];
  const index = readHeader(source, start.readUInt16LE(4) + 0x30 + 0x40 * Math.min(64, start.readUInt32LE(0x48)));
  const packages = [];
  for (let at = start.readUInt16LE(4) + 0x30; at < index.length; at += 0x40) {
    packages.push({
      game: SWITCH_TITLES[(index.readBigUInt64LE(at) & ~0x1fffn).toString(16).padStart(16, '0')],
      version: index.readUInt32LE(at + 0x14), kind: index[at + 0x18], // 0: jogo, 1: atualização
      meta: Number(index.readBigUInt64LE(at + 0x20)), metaSize: index.readUInt32LE(at + 0x28),
    });
  }
  return packages;
}

/** O .nup diz que é de uma versão que o recompilado não aceita. Sem essa informação, quem confere é o preparo. */
function nupOtherVersion(source, gameId) {
  try {
    // Vale a atualização mais nova; sem nenhuma, o jogo base.
    const [program] = nupPackages(source).filter(entry => entry.game === gameId && entry.kind <= 1)
      .sort((a, b) => b.kind - a.kind || b.version - a.version);
    if (!program?.meta) return false;
    const meta = readHeader(source, Math.min(program.metaSize, 16 << 20), program.meta);
    // Registros de tipo (2 bytes), reserva (2) e tamanho (4). O 7 é o ID de compilação.
    for (let at = 0; at + 8 <= meta.length; at += 8 + meta.readUInt32LE(at + 4)) {
      if (meta.readUInt16LE(at) === 7) return SWITCH_BUILDS[meta.toString('hex', at + 8, at + 16)] !== gameId;
    }
  } catch { /* índice ilegível */ }
  return false;
}

/** Código de 4 letras de um jogo de DS (ex.: IRBO). */
const readGameCode = file => readHeader(file).toString('latin1', 0x0c, 0x10).replace(/[^A-Z0-9]/g, '');

/** Procura ROMs nas pastas (e um nível de subpastas). A primeira encontrada vence. */
function scanRoms(directories) {
  const found = {};
  const add = (gameId, file) => { if (gameId && !found[gameId]) found[gameId] = file; };
  const visit = (directory, depth) => {
    let entries;
    try { entries = fs.readdirSync(directory, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const file = path.join(directory, entry.name);
      const extension = path.extname(entry.name).toLowerCase();
      if (extension === NUP_EXTENSION || (entry.isDirectory() && fs.existsSync(path.join(file, 'exefs', 'main')))) {
        for (const gameId of switchGamesIn(file)) {
          if (entry.isDirectory() && FOLDER_ONLY.has(gameId) && found[gameId]?.toLowerCase().endsWith(NUP_EXTENSION)) delete found[gameId];
          add(gameId, file);
        }
        continue;
      }
      if (entry.isDirectory()) { if (depth > 0) visit(file, depth - 1); continue; }
      if (!ROM_EXTENSIONS.includes(extension)) continue;
      try { add(identifyHeader(readHeader(file), extension), file); } catch { /* arquivo ilegível: ignora */ }
    }
  };
  for (const directory of directories) visit(directory, 1);
  return found;
}

module.exports = { ROM_EXTENSIONS, SWITCH_EXTENSIONS, NUP_EXTENSION, FOLDER_ONLY, identifyHeader, switchGamesIn, nupOtherVersion, folderGame, readGameCode, scanRoms };
