// Lê o .nup: a cópia de Switch já aberta, num arquivo só (formato em github.com/a55uka/nup, SPEC.md).
// Extrair demora minutos, então roda num processo à parte: node nup.cjs <arquivo.nup> <ID do jogo> <pasta de destino>
const path = require('node:path');
const fs = require('node:fs');
const zlib = require('node:zlib');
const { createHash } = require('node:crypto');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const NONE = 0xffffffff;
const MAX_INDEX = 256 << 20;
const MAX_DEPTH = 64;
const SMALL_FILE = 8 << 20; // até aqui, de uma vez na memória: são dezenas de milhares de arquivos
const ZSTD = { params: { [zlib.constants.ZSTD_d_windowLogMax]: 31 } };

function readAt(source, start, size) {
  const buffer = Buffer.alloc(size);
  const handle = fs.openSync(source, 'r');
  try { fs.readSync(handle, buffer, 0, size, start); } finally { fs.closeSync(handle); }
  return buffer;
}

/** Pacotes do arquivo. kind: 0 é o jogo, 1 a atualização e 2 uma DLC. Lê só o começo do índice. */
function readPackages(source) {
  const header = readAt(source, 0, 0x80);
  if (header.toString('latin1', 0, 4) !== 'NUP\x01') return [];
  // Depois do cabeçalho vem o índice: 0x30 bytes e um registro de 0x40 por pacote.
  const records = readAt(source, header.readUInt16LE(4) + 0x30, 0x40 * Math.min(64, header.readUInt32LE(0x48)));
  const packages = [];
  for (let at = 0; at < records.length; at += 0x40) {
    packages.push({
      title: records.readBigUInt64LE(at), exefs: records.readUInt32LE(at + 0x0c), romfs: records.readUInt32LE(at + 0x10),
      version: records.readUInt32LE(at + 0x14), kind: records[at + 0x18],
      meta: Number(records.readBigUInt64LE(at + 0x20)), metaSize: records.readUInt32LE(at + 0x28),
    });
  }
  return packages;
}

const belongsTo = (entry, title) => (entry.title & ~0x1fffn) === title;
const newest = (packages, kind) => packages.filter(entry => entry.kind === kind).sort((a, b) => b.version - a.version)[0];

/** ID de compilação do jogo (8 primeiros bytes), já com a atualização. null se o arquivo não disser. */
function buildOf(source, title) {
  const packages = readPackages(source).filter(entry => belongsTo(entry, title));
  const program = newest(packages, 1) ?? newest(packages, 0);
  if (!program?.meta) return null;
  const meta = readAt(source, program.meta, Math.min(program.metaSize, 16 << 20));
  // Registros de tipo (2 bytes), reserva (2) e tamanho (4). O 7 é o ID de compilação.
  for (let at = 0; at + 16 <= meta.length; at += 8 + meta.readUInt32LE(at + 4)) {
    if (meta.readUInt16LE(at) === 7) return meta.toString('hex', at + 8, at + 16);
  }
  return null;
}

/** Arquivos do jogo, com a atualização por cima (ela traz os arquivos inteiros, não diferenças): caminho -> trecho do .nup. */
function readFiles(source, title) {
  const header = readAt(source, 0, 0x80);
  const start = Number(header.readBigUInt64LE(8));
  const size = Number(header.readBigUInt64LE(0x10));
  const total = fs.statSync(source).size;
  if (Number(header.readBigUInt64LE(0x40)) !== total) throw new Error('arquivo incompleto');
  if (size > MAX_INDEX || start + size > total) throw new Error('índice fora do arquivo');
  const index = readAt(source, start, size);
  if (!createHash('sha256').update(index).digest().equals(header.subarray(0x18, 0x38))) throw new Error('índice danificado');

  const dirCount = Number(index.readBigUInt64LE(8));
  const fileCount = Number(index.readBigUInt64LE(0x10));
  const names = Number(index.readBigUInt64LE(0x18));
  const dirs = 0x30 + 0x40 * index.readUInt32LE(4);
  const files = dirs + 0x18 * dirCount;
  const children = files + 0x50 * fileCount;
  const nameAt = at => {
    const from = names + index.readUInt32LE(at);
    const name = index.toString('utf8', from, from + index.readUInt32LE(at + 4));
    // O nome vira caminho no disco: nada que saia da pasta de destino.
    if (!name || /[\\/:*?"<>|\u0000-\u001f]|^\.{1,2}$/.test(name)) throw new Error('nome de arquivo inválido');
    return name;
  };
  const found = new Map();
  const walk = (directory, prefix, depth) => {
    if (directory >= dirCount || depth > MAX_DEPTH) throw new Error('índice inválido');
    const at = dirs + 0x18 * directory;
    const first = index.readUInt32LE(at + 8);
    for (let slot = first; slot < first + index.readUInt32LE(at + 0x0c); slot++) {
      const id = index.readUInt32LE(children + 4 * slot);
      if (id < dirCount) { walk(id, `${prefix}/${nameAt(dirs + 0x18 * id)}`, depth + 1); continue; }
      if (id - dirCount >= fileCount) throw new Error('índice inválido');
      const file = files + 0x50 * (id - dirCount);
      const entry = {
        size: Number(index.readBigUInt64LE(file + 8)), start: Number(index.readBigUInt64LE(file + 0x10)),
        stored: Number(index.readBigUInt64LE(file + 0x18)), sha256: index.subarray(file + 0x20, file + 0x40), codec: index[file + 0x40],
      };
      if (entry.codec > 1 || entry.start + entry.stored > total) throw new Error('trecho inválido');
      found.set(`${prefix}/${nameAt(file)}`, entry);
    }
  };
  const packages = readPackages(source).filter(entry => belongsTo(entry, title));
  for (const entry of [newest(packages, 0), newest(packages, 1)]) {
    if (!entry) continue;
    if (entry.exefs !== NONE) walk(entry.exefs, 'exefs', 0);
    if (entry.romfs !== NONE) walk(entry.romfs, 'romfs', 0);
  }
  for (const entry of packages) {
    if (entry.kind === 2 && entry.romfs !== NONE) walk(entry.romfs, `aoc/${entry.title.toString(16).padStart(16, '0')}`, 0);
  }
  return found;
}

/** Extrai exefs, romfs e as DLCs (aoc/<ID>) para uma pasta nova, conferindo cada arquivo. */
async function extract(source, title, folder, onProgress = () => {}) {
  const files = readFiles(source, title);
  if (!files.has('exefs/main')) throw new Error('o jogo não está neste arquivo');
  const total = [...files.values()].reduce((sum, file) => sum + file.size, 0);
  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });
  const disk = fs.statfsSync(folder);
  if (disk.bavail * disk.bsize < total) throw new Error('falta espaço no disco');
  let done = 0;
  const made = new Set();
  for (const [name, file] of files) {
    const target = path.join(folder, name);
    const parent = path.dirname(target);
    if (!made.has(parent)) { fs.mkdirSync(parent, { recursive: true }); made.add(parent); }
    const hash = createHash('sha256');
    let written = 0;
    if (Math.max(file.size, file.stored) <= SMALL_FILE) {
      const stored = file.stored ? readAt(source, file.start, file.stored) : Buffer.alloc(0);
      const content = file.codec === 1 ? zlib.zstdDecompressSync(stored, { ...ZSTD, maxOutputLength: file.size + 1 }) : stored;
      hash.update(content);
      written = content.length;
      fs.writeFileSync(target, content);
      onProgress(done + written, total);
    } else {
      const check = new Transform({
        transform(chunk, _encoding, next) {
          hash.update(chunk);
          written += chunk.length;
          onProgress(done + written, total);
          next(null, chunk);
        },
      });
      await pipeline([
        fs.createReadStream(source, { start: file.start, end: file.start + file.stored - 1, highWaterMark: 1 << 20 }),
        ...(file.codec === 1 ? [zlib.createZstdDecompress(ZSTD)] : []), check, fs.createWriteStream(target),
      ]);
    }
    if (written !== file.size || !hash.digest().equals(file.sha256)) throw new Error(`${name} está danificado`);
    done += file.size;
  }
}

if (require.main === module) {
  const [source, title, folder] = process.argv.slice(2);
  let shown = -1;
  extract(source, BigInt(`0x${title}`), folder, (done, total) => {
    const percent = Math.floor(100 * done / total);
    if (percent !== shown) { shown = percent; console.log(`progress ${percent}`); }
  }).catch(error => { console.error(`Falha ao abrir o .nup: ${error.message}`); process.exitCode = 1; });
}

module.exports = { readPackages, buildOf, extract };
