// O modo normal e a tela larga dos jogos de Game Boy guardam pontos do mesmo tipo (o estado do mGBA), em lugares diferentes.
// Aqui o mais novo, de retomada ou salvo no menu de pausa, passa para o modo que vai abrir.
const path = require('node:path');
const fs = require('node:fs');
const zlib = require('node:zlib');

const MAGIC = 0x400000; // GBSerializedState, include/mgba/internal/gb/serialize.h
const SIZE = 0x11800;
const MODEL = 8; // onde o estado guarda o modelo do console
const SUPER = 0x20, COLOR = 0x80;
const SUPER_PARTS = [[0xd4, 0xf4], [0xc780, SIZE]]; // as cores do mapa, e a moldura com o resto do Super Game Boy
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** O estado que está num ponto: puro, ou dentro da imagem que o modo normal grava. null se não for um. */
function readPoint(data) {
  let state = data;
  if (data.subarray(0, 8).equals(PNG)) {
    state = null;
    for (let at = 8; at + 12 <= data.length; at += 12 + data.readUInt32BE(at)) {
      if (data.toString('latin1', at + 4, at + 8) === 'gbAs') { try { state = zlib.inflateSync(data.subarray(at + 8, at + 8 + data.readUInt32BE(at))); } catch { /* cortado */ } break; }
    }
  }
  return state && state.length >= SIZE && (state.readUInt32LE(0) & ~0xff) === MAGIC ? Buffer.from(state) : null;
}

/**
 * O mesmo ponto no console do modo que vai abrir. A tela larga é sempre um Game Boy Color: com um ponto do outro console, alguns
 * personagens ficam cinza. O modo normal roda os jogos sem cor como Super Game Boy, e a moldura e as cores dele vêm do ponto
 * que estava lá; sem ele, a moldura fica branca até reiniciar o jogo.
 */
function pointFor(state, model, before) {
  const point = Buffer.from(state.subarray(0, SIZE));
  if (model === SUPER && before?.[MODEL] === SUPER) for (const [start, end] of SUPER_PARTS) before.copy(point, start, start, end);
  point[MODEL] = model;
  return point;
}

/** O ponto dentro de uma imagem, como o modo normal o grava: puro, ele carrega e trava. A imagem em si não aparece em lugar nenhum. */
function inPicture(point) {
  const chunk = (name, data) => {
    const part = Buffer.concat([Buffer.alloc(4), Buffer.from(name, 'latin1'), data, Buffer.alloc(4)]);
    part.writeUInt32BE(data.length, 0);
    part.writeUInt32BE(zlib.crc32(part.subarray(4, -4)), part.length - 4);
    return part;
  };
  const [width, height] = [160, 144];
  const header = Buffer.from([0, 0, 0, width, 0, 0, 0, height, 8, 2, 0, 0, 0]); // 8 bits por cor, sem transparência
  return Buffer.concat([PNG, chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(Buffer.alloc((1 + width * 3) * height))), chunk('gbAs', zlib.deflateSync(point)), chunk('IEND', Buffer.alloc(0))]);
}

const time = file => fs.statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? 0;
const newest = files => files.reduce((best, file) => (time(file) > time(best) ? file : best), files[0]);

/** Leva o ponto de um arquivo a outro, com a mesma data; o que estava lá fica em .previous. model: o console do modo normal; na tela larga, null. */
function carry(from, to, model) {
  const state = readPoint(fs.readFileSync(from));
  if (!state) return false;
  const { atime, mtime } = fs.statSync(from);
  const before = fs.existsSync(to) ? readPoint(fs.readFileSync(to)) : null;
  if (before) fs.copyFileSync(to, `${to}.previous`);
  const point = pointFor(state, model ?? COLOR, before);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, model ? inPicture(point) : point);
  fs.utimesSync(to, atime, mtime);
  return true;
}

/** O console em que o modo normal roda o jogo: os de antes do Game Boy Color são de Super Game Boy. */
function classicModel(rom) {
  const file = fs.openSync(rom, 'r');
  try { const flag = Buffer.alloc(1); fs.readSync(file, flag, 0, 1, 0x143); return flag[0] & 0x80 ? COLOR : SUPER; } finally { fs.closeSync(file); }
}

/**
 * Antes de abrir: wide diz se é a tela larga. folder é a pasta do FullDex. Devolve de onde a tela larga continua, se for do ponto do
 * outro modo (ela só recebe esse na abertura; dali em diante guarda o dela).
 */
function sharePoints({ gameId, rom, save, folder, wide, resume }) {
  const states = path.join(folder, 'states');
  const own = extension => save.replace(/\.sav$/, extension);
  const manual = path.join(states, `${gameId}.ss`);
  const [from, to] = wide ? [own('.state'), manual] : [manual, own('.state')];
  const model = wide ? null : classicModel(rom);
  if (time(from) > time(to) && carry(from, to, model) && wide) fs.rmSync(`${manual}.bmp`, { force: true }); // a foto era do ponto antigo
  if (!resume) return null;
  const names = fs.existsSync(states) ? fs.readdirSync(states) : [];
  const automatic = newest(names.filter(name => name.startsWith(`${gameId}.ss.auto-`) && !/\.(previous|save|rom)$/.test(name)).map(name => path.join(states, name)));
  const point = own('.resume');
  if (wide) {
    const entry = path.join(states, `${gameId}.point`);
    return time(point) > (automatic ? time(automatic) : 0) && carry(point, entry, null) ? entry : null;
  }
  if (automatic && time(automatic) > time(point)) carry(automatic, point, model);
  return null;
}

module.exports = { readPoint, sharePoints };
