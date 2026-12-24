// Valida as ROMs pelo que cada formato permite provar. Só lê; não usa a internet.
//   node scripts/valida-roms.mjs [pasta ou arquivo]     (sem nada: Roms/; sai com 1 se houver alguma ruim)
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const { ROM_EXTENSIONS, identifyHeader } = createRequire(import.meta.url)('../electron/roms.cjs');
const MEDIA_UNIT = 0x200;

const crc16 = data => {
  let crc = 0xffff;
  for (const byte of data) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >> 1) ^ 0xa001 : crc >> 1; }
  return crc;
};

/** Provas de cada formato: [o que foi conferido, certo?]. read(início, tamanho) lê um trecho do arquivo. */
const CHECKS = {
  gb(read, size) {
    const rom = read(0, size);
    let header = 0, total = 0;
    for (let at = 0x134; at < 0x14d; at++) header = (header - rom[at] - 1) & 0xff;
    for (let at = 0; at < size; at++) if (at !== 0x14e && at !== 0x14f) total = (total + rom[at]) & 0xffff;
    return [['tamanho', size === 0x8000 << rom[0x148]], ['cabeçalho', header === rom[0x14d]], ['conteúdo inteiro', total === rom.readUInt16BE(0x14e)]];
  },
  gba(read, size) {
    const header = read(0, 0xc0);
    let sum = 0;
    for (let at = 0xa0; at < 0xbd; at++) sum = (sum - header[at]) & 0xff;
    return [['tamanho', size === 0x1000000], ['cabeçalho', ((sum - 0x19) & 0xff) === header[0xbd]]];
  },
  nds(read, size) {
    const header = read(0, 0x200);
    const part = (offset, length) => read(header.readUInt32LE(offset), length ?? header.readUInt32LE(offset + 4));
    const banner = part(0x68, 0x840);
    return [
      ['tamanho', size >= header.readUInt32LE(0x80)],
      ['cabeçalho', crc16(header.subarray(0, 0x15e)) === header.readUInt16LE(0x15e)],
      ['logotipo', crc16(header.subarray(0xc0, 0x15c)) === 0xcf56],
      ['ícone e título', crc16(banner.subarray(0x20)) === banner.readUInt16LE(2)],
    ];
  },
  n3ds(read, size) {
    const card = read(0, 0x200);
    const image = card.toString('latin1', 0x100, 0x104) === 'NCSD';
    const start = image ? card.readUInt32LE(0x120) * MEDIA_UNIT : 0;
    const header = read(start, 0x200);
    const flags = header[0x18f];
    const checks = [
      ['tamanho', size >= (image ? Math.max(...Array.from({ length: 8 }, (_, index) => (card.readUInt32LE(0x120 + index * 8) + card.readUInt32LE(0x124 + index * 8)) * MEDIA_UNIT)) : header.readUInt32LE(0x104) * MEDIA_UNIT)],
      ['programa', header.toString('latin1', 0x100, 0x104) === 'NCCH'],
    ];
    // Os resumos SHA-256 do cabeçalho valem para o conteúdo sem criptografia, mesmo quando a marca do cabeçalho diz outra coisa.
    const same = (data, at) => createHash('sha256').update(data).digest().equals(header.subarray(at, at + 0x20));
    const exheader = same(read(start + 0x200, header.readUInt32LE(0x180)), 0x160);
    const region = (offset, hashed) => read(start + header.readUInt32LE(offset) * MEDIA_UNIT, header.readUInt32LE(hashed) * MEDIA_UNIT);
    checks.push([exheader || flags & 4 ? 'dados do programa' : 'dados do programa (criptografados?)', exheader]);
    if (exheader) checks.push(['início do código', same(region(0x1a0, 0x1a8), 0x1c0)], ['início dos arquivos', same(region(0x1b0, 0x1b8), 0x1e0)]);
    return checks;
  },
};
const FORMAT = { '.gb': 'gb', '.gbc': 'gb', '.gba': 'gba', '.nds': 'nds', '.3ds': 'n3ds', '.cci': 'n3ds', '.cxi': 'n3ds' };

const target = path.resolve(process.argv[2] ?? path.join(root, 'Roms'));
const files = fs.statSync(target).isFile() ? [target]
  : fs.readdirSync(target, { recursive: true }).map(name => path.join(target, name)).filter(file => ROM_EXTENSIONS.includes(path.extname(file).toLowerCase()));
const games = new Map();
for (const file of files) {
  const handle = fs.openSync(file, 'r');
  const read = (at, length) => { const data = Buffer.alloc(length); fs.readSync(handle, data, 0, length, at); return data; };
  const { size } = fs.fstatSync(handle);
  const extension = path.extname(file).toLowerCase();
  let gameId = null, checks;
  try { gameId = identifyHeader(read(0, 0x200), extension); checks = CHECKS[FORMAT[extension]](read, size); }
  catch (error) { checks = [[`leitura (${error.message})`, false]]; }
  finally { fs.closeSync(handle); }
  const wrong = checks.filter(([, ok]) => !ok).map(([name]) => name);
  if (wrong.length || !gameId) process.exitCode = 1;
  console.log(`${wrong.length ? 'RUIM ' : gameId ? 'BOA  ' : '?    '} ${path.basename(file)} → ${gameId ?? 'jogo não reconhecido'}`);
  console.log(`      certo: ${checks.filter(([, ok]) => ok).map(([name]) => name).join(', ') || 'nada'}${wrong.length ? ` | errado: ${wrong.join(', ')}` : ''}`);
  if (gameId) { if (games.has(gameId)) console.log(`      repetida: mesmo jogo de ${path.basename(games.get(gameId))}`); else games.set(gameId, file); }
}
console.log(`${files.length} ROMs.`);
