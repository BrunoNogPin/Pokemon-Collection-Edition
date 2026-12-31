// "Texturas nítidas" dos jogos de 3DS. Com a opção ligada, o programa grava cada imagem que o jogo usa e aceita outra maior no
// lugar dela. Aqui cada uma é refeita com 4 vezes o tamanho (2 nas maiores), depois que o jogo fecha; a nova vale na próxima abertura.
// As imagens são do jogo da pessoa: ficam só na pasta dele, neste computador.
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const zlib = require('node:zlib');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const remaster = require('./remaster.cjs');

const SCALE = 4;
const BORDER = 8; // folga em volta, para não aparecer emenda onde a imagem se repete
const [SMALLEST, LARGEST, LARGEST_DRAWING] = [8, 1024, 256];
const HEAVY = 512; // acima disto, só o dobro: com 4 vezes, o jogo perdia metade da velocidade ao abrir um menu
const MOST_BYTES = 1024 ** 3; // espaço que o pacote de um jogo pode ocupar
const MOST_WORKERS = 4;
const MOST_ALPHA_CHANGE = 4;
const MOST_ALPHA_LOST = 0.4;
const GROUP = 48; // desenhos por vez no programa de IA: poucos segundos, para não atrasar quem abre outro jogo
const FILE = /^tex1_\d+x\d+_[0-9A-F]+_\d+\.png$/i;
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// ---- PNG de 8 bits por cor, sem entrelaçar ----
function decodePng(file) {
  if (!file.subarray(0, 8).equals(SIGNATURE)) throw new Error('não é PNG');
  const parts = [];
  let width = 0, height = 0, channels = 0;
  for (let at = 8; at + 8 <= file.length;) {
    const size = file.readUInt32BE(at), type = file.toString('latin1', at + 4, at + 8), data = file.subarray(at + 8, at + 8 + size);
    if (type === 'IHDR') {
      [width, height] = [data.readUInt32BE(0), data.readUInt32BE(4)];
      channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[data[9]];
      if (data[8] !== 8 || !channels || data[12] !== 0) throw new Error('formato de PNG não previsto');
    } else if (type === 'IDAT') parts.push(data);
    at += size + 12;
  }
  const raw = zlib.inflateSync(Buffer.concat(parts)), stride = width * channels, lines = Buffer.alloc(stride * height), pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? lines[y * stride + x - channels] : 0, up = y ? lines[(y - 1) * stride + x] : 0, corner = y && x >= channels ? lines[(y - 1) * stride + x - channels] : 0;
      let guess = 0;
      if (filter === 1) guess = left; else if (filter === 2) guess = up; else if (filter === 3) guess = (left + up) >> 1;
      else if (filter === 4) {
        const sum = left + up - corner, [a, b, c] = [Math.abs(sum - left), Math.abs(sum - up), Math.abs(sum - corner)];
        guess = a <= b && a <= c ? left : b <= c ? up : corner;
      }
      lines[y * stride + x] = raw[y * (stride + 1) + 1 + x] + guess;
    }
  }
  for (let index = 0; index < width * height; index++) {
    const at = index * channels, gray = channels < 3;
    pixels[index * 4] = lines[at];
    pixels[index * 4 + 1] = lines[gray ? at : at + 1];
    pixels[index * 4 + 2] = lines[gray ? at : at + 2];
    pixels[index * 4 + 3] = channels === 4 ? lines[at + 3] : channels === 2 ? lines[at + 1] : 255;
  }
  return { width, height, pixels };
}
function encodePng({ width, height, pixels }) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(zlib.crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13), raw = Buffer.alloc((width * 4 + 1) * height);
  head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = 6;
  for (let y = 0; y < height; y++) Buffer.from(pixels.buffer, pixels.byteOffset + y * width * 4, width * 4).copy(raw, y * (width * 4 + 1) + 1);
  return Buffer.concat([SIGNATURE, chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 1 })), chunk('IEND', Buffer.alloc(0))]);
}

const clamp = (value, low, high) => (value < low ? low : value > high ? high : value);
const smoothstep = value => { const t = clamp(value, 0, 1); return t * t * (3 - 2 * t); };
const channelOf = ({ width, height, pixels }, channel) => { const out = new Float32Array(width * height); for (let i = 0; i < out.length; i++) out[i] = pixels[i * 4 + channel]; return out; };

// ---- Letras e imagens grandes: ampliar e apertar as bordas ----
const sinc = x => (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x));
const KERNELS = { lanczos: [3, x => (Math.abs(x) < 3 ? sinc(x) * sinc(x / 3) : 0)], linear: [1, x => Math.max(0, 1 - Math.abs(x))] };
function resize(source, width, height, scale, name) {
  const [reach, kernel] = KERNELS[name];
  const taps = Array.from({ length: scale }, (_, phase) => {
    const center = (phase + 0.5) / scale - 0.5, first = Math.ceil(center - reach), list = [];
    for (let at = first; at <= center + reach; at++) list.push([at, kernel(at - center)]);
    const sum = list.reduce((total, [, weight]) => total + weight, 0);
    return list.map(([at, weight]) => [at, weight / sum]);
  });
  const wide = new Float32Array(width * scale * height), out = new Float32Array(width * scale * height * scale);
  for (let y = 0; y < height; y++) for (let x = 0; x < width * scale; x++) {
    const base = Math.floor(x / scale);
    let sum = 0;
    for (const [at, weight] of taps[x % scale]) sum += weight * source[y * width + clamp(base + at, 0, width - 1)];
    wide[y * width * scale + x] = sum;
  }
  for (let y = 0; y < height * scale; y++) {
    const base = Math.floor(y / scale);
    for (const [at, weight] of taps[y % scale]) {
      const from = clamp(base + at, 0, height - 1) * width * scale;
      for (let x = 0; x < width * scale; x++) out[y * width * scale + x] += weight * wide[from + x];
    }
  }
  return out;
}
function extremes(source, width, height) {
  const low = new Float32Array(source.length), high = new Float32Array(source.length);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let [min, max] = [255, 0];
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const value = source[clamp(y + j, 0, height - 1) * width + clamp(x + i, 0, width - 1)]; if (value < min) min = value; if (value > max) max = value; }
    low[y * width + x] = min; high[y * width + x] = max;
  }
  return [low, high];
}
/** Desenho de poucas cores, com o dobro do tamanho e os cantos arredondados (Scale2x). */
function scale2x({ width, height, pixels }) {
  const source = new Uint32Array(pixels.slice().buffer), out = new Uint32Array(source.length * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const p = source[y * width + x], a = source[Math.max(0, y - 1) * width + x], d = source[Math.min(height - 1, y + 1) * width + x], c = source[y * width + Math.max(0, x - 1)], b = source[y * width + Math.min(width - 1, x + 1)];
    const at = y * 2 * width * 2 + x * 2;
    out[at] = c === a && c !== d && a !== b ? a : p;
    out[at + 1] = a === b && a !== c && b !== d ? b : p;
    out[at + width * 2] = d === c && d !== b && c !== a ? c : p;
    out[at + width * 2 + 1] = b === d && b !== a && d !== c ? d : p;
  }
  return { width: width * 2, height: height * 2, pixels: new Uint8Array(out.buffer) };
}
function sharpen(image, times) {
  const small = new Set(new Uint32Array(image.pixels.slice().buffer)).size <= 64 && image.height <= 512;
  const from = small ? scale2x(image) : image, scale = small ? times / 2 : times;
  const out = new Uint8Array(image.width * image.height * times * times * 4);
  for (let channel = 0; channel < 4; channel++) {
    const source = channelOf(from, channel), [low, high] = extremes(source, from.width, from.height).map(item => resize(item, from.width, from.height, scale, 'linear'));
    const big = resize(source, from.width, from.height, scale, 'lanczos');
    for (let i = 0; i < big.length; i++) {
      const depth = Math.max(high[i] - low[i], 1), edge = smoothstep((clamp((big[i] - low[i]) / depth, 0, 1) - 0.5) * 1.8 + 0.5);
      const weight = clamp((depth - 24) / 60, 0, 1); // só borda de verdade: degradê e textura suave ficam como estão
      out[i * 4 + channel] = clamp(big[i] * (1 - weight) + (low[i] + edge * depth) * weight, 0, 255);
    }
  }
  return { width: image.width * times, height: image.height * times, pixels: out };
}

// ---- Desenhos e cenários: ampliar ao longo dos contornos, alisar sem borrar e devolver as cores originais ----
const reflect = (at, size) => { let value = at; while (value < 0 || value >= size) value = value < 0 ? -value - 1 : 2 * size - value - 1; return value; };
function blur(source, width, height, sigma) {
  const reach = Math.floor(4 * sigma + 0.5), kernel = Array.from({ length: reach * 2 + 1 }, (_, i) => Math.exp(-((i - reach) ** 2) / (2 * sigma * sigma)));
  const total = kernel.reduce((sum, value) => sum + value, 0), middle = new Float32Array(source.length), out = new Float32Array(source.length);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { let sum = 0; for (let i = -reach; i <= reach; i++) sum += kernel[i + reach] * source[reflect(y + i, height) * width + x]; middle[y * width + x] = sum / total; }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { let sum = 0; for (let i = -reach; i <= reach; i++) sum += kernel[i + reach] * middle[y * width + reflect(x + i, width)]; out[y * width + x] = sum / total; }
  return out;
}
const cubic = value => { const x = Math.abs(value); return x < 1 ? (1.5 * x - 2.5) * x * x + 1 : x < 2 ? ((-0.5 * x + 2.5) * x - 4) * x + 2 : 0; };
/** planes: as cores (uma ou três), cada uma num Float32Array. */
function alongEdges(planes, width, height) {
  const light = new Float32Array(width * height);
  const weights = planes.length === 3 ? [0.3, 0.59, 0.11] : [1];
  planes.forEach((plane, index) => { for (let i = 0; i < light.length; i++) light[i] += plane[i] * weights[index]; });
  const soft = blur(light, width, height, 0.4), [xx, yy, xy] = [0, 1, 2].map(() => new Float32Array(light.length));
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const [left, right, up, down] = [Math.max(0, x - 1), Math.min(width - 1, x + 1), Math.max(0, y - 1), Math.min(height - 1, y + 1)], at = y * width + x;
    const gx = (soft[y * width + right] - soft[y * width + left]) / (right - left), gy = (soft[down * width + x] - soft[up * width + x]) / (down - up);
    xx[at] = gx * gx; yy[at] = gy * gy; xy[at] = gx * gy;
  }
  const [sxx, syy, sxy] = [xx, yy, xy].map(item => blur(item, width, height, 0.9)), cos2 = new Float32Array(light.length), sin2 = new Float32Array(light.length);
  for (let i = 0; i < light.length; i++) {
    const [a, b] = [sxx[i] - syy[i], 2 * sxy[i]], angle = Math.atan2(b, a), strength = Math.sqrt(a * a + b * b) / (sxx[i] + syy[i] + 1e-4);
    cos2[i] = Math.cos(angle) * strength; sin2[i] = Math.sin(angle) * strength;
  }
  const W = width * SCALE, H = height * SCALE, out = planes.map(() => new Float32Array(W * H)), sums = new Float64Array(planes.length);
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
    const v = (Y + 0.5) / SCALE - 0.5, u = (X + 0.5) / SCALE - 0.5, y0 = Math.floor(v), x0 = Math.floor(u), fy = v - y0, fx = u - x0;
    const [ya, yb, xa, xb] = [clamp(y0, 0, height - 1) * width, clamp(y0 + 1, 0, height - 1) * width, clamp(x0, 0, width - 1), clamp(x0 + 1, 0, width - 1)];
    const mix = map => (map[ya + xa] * (1 - fx) + map[ya + xb] * fx) * (1 - fy) + (map[yb + xa] * (1 - fx) + map[yb + xb] * fx) * fy;
    const [c, s] = [mix(cos2), mix(sin2)], angle = 0.5 * Math.atan2(s, c), [cos, sin] = [Math.cos(angle), Math.sin(angle)], stretch = 1 + Math.min(1, Math.hypot(c, s));
    let total = 0;
    sums.fill(0);
    for (let j = -2; j < 4; j++) for (let i = -2; i < 4; i++) {
      const dx = i - fx, dy = j - fy, weight = cubic(dx * cos + dy * sin) * cubic((-dx * sin + dy * cos) / stretch);
      if (weight === 0) continue;
      const at = clamp(y0 + j, 0, height - 1) * width + clamp(x0 + i, 0, width - 1);
      total += weight;
      for (let k = 0; k < planes.length; k++) sums[k] += weight * planes[k][at];
    }
    for (let k = 0; k < planes.length; k++) out[k][Y * W + X] = clamp(sums[k] / (Math.abs(total) < 1e-3 ? 1 : total), 0, 255);
  }
  return out;
}
const REACH = 3;
const SECTORS = Array.from({ length: 8 }, (_, index) => {
  const taps = [];
  for (let y = -REACH; y <= REACH; y++) for (let x = -REACH; x <= REACH; x++) {
    const turn = Math.atan2(y, x) - (index * Math.PI) / 4, near = ((turn + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    if (x === 0 && y === 0) taps.push([0, 0, 1]);
    else if (Math.abs(near) <= Math.PI / 8 + 0.2) taps.push([x, y, Math.exp(-(x * x + y * y) / (2 * 1.8 * 1.8))]);
  }
  const total = taps.reduce((sum, [, , weight]) => sum + weight, 0);
  return taps.map(([x, y, weight]) => [x, y, weight / total]);
});
/** Em cada ponto valem mais as fatias em volta dele que têm uma cor só: alisa sem passar por cima do contorno. */
function flatten(planes, width, height) {
  const wide = width + REACH * 2, padded = planes.map(plane => {
    const out = new Float32Array(wide * (height + REACH * 2));
    for (let y = 0; y < height + REACH * 2; y++) for (let x = 0; x < wide; x++) out[y * wide + x] = plane[clamp(y - REACH, 0, height - 1) * width + clamp(x - REACH, 0, width - 1)];
    return out;
  });
  // Uma cor só (a transparência) conta como as três iguais.
  const [red, green, blue] = padded.length === 1 ? [padded[0], padded[0], padded[0]] : padded, three = padded.length === 3;
  const starts = [0], offsets = [], weights = [], out = planes.map(() => new Float32Array(width * height));
  for (const taps of SECTORS) { for (const [x, y, weight] of taps) { offsets.push(y * wide + x); weights.push(weight); } starts.push(offsets.length); }
  const at = Int32Array.from(offsets), share = Float64Array.from(weights);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const here = (y + REACH) * wide + x + REACH;
    let total = 0, r = 0, g = 0, b = 0;
    for (let sector = 0; sector < 8; sector++) {
      let mr = 0, mg = 0, mb = 0, spread = 0;
      for (let tap = starts[sector]; tap < starts[sector + 1]; tap++) {
        const from = here + at[tap], weight = share[tap], vr = red[from], vg = green[from], vb = blue[from];
        mr += weight * vr; mg += weight * vg; mb += weight * vb;
        spread += weight * (vr * vr + vg * vg + vb * vb);
      }
      const rough = 1 + Math.max(spread - mr * mr - mg * mg - mb * mb, 0) / 30, squared = rough * rough, trust = 1 / (squared * squared);
      total += trust; r += trust * mr; g += trust * mg; b += trust * mb;
    }
    out[0][y * width + x] = r / total;
    if (three) { out[1][y * width + x] = g / total; out[2][y * width + x] = b / total; }
  }
  return out;
}
/** Cada ponto fica entre as duas cores originais mais próximas do contorno, bem mais perto de uma delas. */
function tighten(planes, source, width, height) {
  const W = width * SCALE, count = planes.length, gray = count === 1 ? 3 : 1, near = new Int32Array(16), out = planes.map(plane => plane.slice());
  for (let Y = 0; Y < height * SCALE; Y++) for (let X = 0; X < W; X++) {
    const at = Y * W + X, y0 = Math.floor((Y + 0.5) / SCALE - 0.5), x0 = Math.floor((X + 0.5) / SCALE - 0.5);
    let [first, best] = [0, Infinity];
    for (let index = 0; index < 16; index++) {
      const from = clamp(y0 - 1 + (index >> 2), 0, height - 1) * width + clamp(x0 - 1 + (index & 3), 0, width - 1);
      near[index] = from;
      let distance = 0;
      for (let k = 0; k < count; k++) distance += (source[k][from] - planes[k][at]) ** 2 * gray;
      if (distance < best) { best = distance; first = from; }
    }
    let [second, share, rest] = [-1, 0, Infinity];
    for (let index = 0; index < 16; index++) {
      let [apart, dot] = [0, 0];
      for (let k = 0; k < count; k++) { const step = source[k][near[index]] - source[k][first]; apart += step * step * gray; dot += (planes[k][at] - source[k][first]) * step * gray; }
      const t = dot / (apart + 1e-3);
      if (apart <= 900 || t <= 0.02) continue;
      let miss = apart * 0.02;
      for (let k = 0; k < count; k++) miss += (planes[k][at] - source[k][first] - t * (source[k][near[index]] - source[k][first])) ** 2 * gray;
      if (miss < rest) { rest = miss; second = near[index]; share = t; }
    }
    if (second < 0) continue;
    const edge = smoothstep((share - 0.5) / 0.3 + 0.5);
    for (let k = 0; k < count; k++) out[k][at] = source[k][first] + (source[k][second] - source[k][first]) * edge;
  }
  return out;
}
function redraw(image) {
  const { width, height } = image, planes = [0, 1, 2, 3].map(channel => channelOf(image, channel));
  const remake = list => tighten(flatten(alongEdges(list, width, height), width * SCALE, height * SCALE), list, width, height);
  const colours = remake(planes.slice(0, 3)), [alpha] = planes[3].some(value => value < 250) ? remake([planes[3]]) : [null];
  const pixels = new Uint8Array(width * height * SCALE * SCALE * 4);
  for (let i = 0; i < pixels.length / 4; i++) { for (let k = 0; k < 3; k++) pixels[i * 4 + k] = clamp(colours[k][i], 0, 255); pixels[i * 4 + 3] = alpha ? clamp(alpha[i], 0, 255) : 255; }
  return { width: width * SCALE, height: height * SCALE, pixels };
}
/**
 * O caminho dos desenhos fecha detalhes miúdos: apaga os olhos de um ícone, junta o "v" de "Lv.". Onde o resultado, reduzido
 * de volta, não bate com a imagem do jogo, entra o caminho das letras. Só por dentro do desenho: o contorno continua liso.
 */
function mendDetails(image, drawn, sharp) {
  const { width, height, pixels } = image, wide = width * SCALE, lost = new Float32Array(width * height), kept = new Float32Array(width * height);
  const alpha = channelOf(image, 3), [lowest] = extremes(alpha, width, height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const at = y * width + x, sums = [0, 0, 0, 0];
    if (lowest[at] <= 250) continue;
    for (let j = 0; j < SCALE; j++) for (let i = 0; i < SCALE; i++) {
      const from = ((y * SCALE + j) * wide + x * SCALE + i) * 4, cover = drawn.pixels[from + 3] / 255;
      for (let k = 0; k < 3; k++) sums[k] += drawn.pixels[from + k] * cover;
      sums[3] += drawn.pixels[from + 3];
    }
    const change = Math.max(...sums.map((sum, k) => Math.abs(sum / SCALE ** 2 - pixels[at * 4 + k] * (k < 3 ? pixels[at * 4 + 3] / 255 : 1))));
    lost[at] = clamp((change - 40) / 30, 0, 1);
  }
  const [, spread] = extremes(lost.map(value => value * 255), width, height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) sum += spread[clamp(y + j, 0, height - 1) * width + clamp(x + i, 0, width - 1)];
    kept[y * width + x] = sum / 9 / 255;
  }
  const share = resize(kept, width, height, SCALE, 'linear');
  for (let i = 0; i < share.length; i++) if (share[i] > 0) for (let k = 0; k < 4; k++) drawn.pixels[i * 4 + k] += (sharp.pixels[i * 4 + k] - drawn.pixels[i * 4 + k]) * share[i];
  return drawn;
}

/** Letras têm uma cor só, com a forma na transparência. */
function isLettering({ pixels }) {
  const [low, high] = [[255, 255, 255], [0, 0, 0]];
  for (let i = 0; i < pixels.length; i += 4) if (pixels[i + 3] > 0) for (let k = 0; k < 3; k++) { if (pixels[i + k] < low[k]) low[k] = pixels[i + k]; if (pixels[i + k] > high[k]) high[k] = pixels[i + k]; }
  return low.every((value, k) => high[k] - value <= 8);
}
/**
 * A transparência é do jogo: a da IA só fica se quase não mudou (ela põe contorno em sombras e brilhos). A cor embaixo do que é transparente
 * volta a ser a do nosso filtro, igual à original: há desenhos, como o mato, em que o jogo usa essa cor.
 */
function keepAlpha(image, made, ours) {
  const { width, height } = image, size = made.width / width;
  let change = 0, total = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) sum += made.pixels[((y * size + j) * made.width + x * size + i) * 4 + 3];
    const was = image.pixels[(y * width + x) * 4 + 3];
    change += Math.abs(sum / size ** 2 - was); total += was;
  }
  const isOther = change / (width * height) > MOST_ALPHA_CHANGE || change > total * MOST_ALPHA_LOST; // a segunda: pontos soltos, como estrelas
  for (let at = 0; at < made.pixels.length; at += 4) {
    if (isOther) made.pixels[at + 3] = ours.pixels[at + 3];
    if (made.pixels[at + 3] < 8 || ours.pixels[at + 3] < 8) for (let k = 0; k < 3; k++) made.pixels[at + k] = ours.pixels[at + k];
  }
  return made;
}
/** Desenho que a IA refaz: as letras e as imagens grandes ficam melhores, e bem mais rápidas, no outro caminho. */
const isDrawing = image => Math.min(image.width, image.height) >= SMALLEST && Math.max(image.width, image.height) <= LARGEST_DRAWING && !isLettering(image);
/** A imagem com 4 vezes o tamanho (o dobro, se já é grande), ou null se é pequena ou grande demais. */
function improve(image) {
  const { width, height, pixels } = image, longest = Math.max(width, height);
  if (Math.min(width, height) < SMALLEST || longest > LARGEST) return null;
  const times = longest > HEAVY ? 2 : SCALE, border = longest <= LARGEST_DRAWING ? BORDER : 0, wide = width + border * 2, tall = height + border * 2, framed = new Uint8Array(wide * tall * 4);
  let opaque = true;
  for (let i = 3; i < pixels.length && opaque; i += 4) opaque = pixels[i] > 250;
  const again = opaque ? remaster.repeats(image) : { across: false, down: false };
  const inside = (at, size, isAgain) => (isAgain ? ((at % size) + size) % size : clamp(at, 0, size - 1));
  for (let y = 0; y < tall; y++) for (let x = 0; x < wide; x++) { const from = (inside(y - border, height, again.down) * width + inside(x - border, width, again.across)) * 4; for (let k = 0; k < 4; k++) framed[(y * wide + x) * 4 + k] = pixels[from + k]; }
  const source = { width: wide, height: tall, pixels: framed }, big = longest > LARGEST_DRAWING || isLettering(image) ? sharpen(source, times) : mendDetails(source, redraw(source), sharpen(source, times));
  const out = { width: width * times, height: height * times, pixels: new Uint8Array(width * height * times * times * 4) };
  for (let y = 0; y < out.height; y++) out.pixels.set(big.pixels.subarray(((y + border * times) * big.width + border * times) * 4, ((y + border * times) * big.width + border * times + out.width) * 4), y * out.width * 4);
  return out;
}

// ---- As pastas de cada jogo ----
const placesOf = folder => { const home = path.join(folder, 'data', 'launcher-hd'); return { home, flag: path.join(home, 'ligado.txt'), recipe: path.join(home, 'ia.txt'), work: path.join(home, 'trabalho'), originals: path.join(home, 'originais'), pack: path.join(home, 'pacote') }; };
const isOn = folder => fs.existsSync(placesOf(folder).flag);
function turn(folder, on) {
  const { home, flag } = placesOf(folder);
  if (on) { fs.mkdirSync(home, { recursive: true }); fs.writeFileSync(flag, ''); } else fs.rmSync(flag, { force: true });
}
/** A pessoa já tem um pacote de imagens dela neste jogo: o nosso tomaria o lugar. */
const hasOwnPack = folder => { try { return fs.readdirSync(path.join(folder, 'data', 'hd-textures'), { recursive: true }).some(name => /\.(png|dds)$/i.test(name)); } catch { return false; } };

/** Para a abertura do jogo: o que o programa lê para gravar as imagens dele e usar as nossas. */
function environment(folder) {
  if (!isOn(folder) || hasOwnPack(folder)) return {};
  const { originals, pack } = placesOf(folder);
  for (const place of [originals, pack]) fs.mkdirSync(place, { recursive: true });
  // Com o pacote vazio, o programa desliga as imagens novas e também não grava as dele.
  const seed = path.join(pack, 'tex1_32x32_0123456789ABCDEF_12.png');
  if (!fs.existsSync(seed)) fs.writeFileSync(seed, encodePng({ width: 32, height: 32, pixels: new Uint8Array(32 * 32 * 4) }));
  return { ZAKURO_HD_DUMP: originals, ZAKURO_HD_TEXTURES: pack };
}

const longestOf = name => Math.max(...name.split('_')[1].split('x').map(Number));
/** As que faltam: primeiro as folhas de letras (são as únicas deste tamanho e servem a todas as telas), depois das menores para as maiores. */
function missingFrom({ originals, pack, recipe }) {
  // Os desenhos feitos antes de haver a IA (a data de ia.txt) são refeitos; até lá, valem os que estão no pacote.
  const since = remaster.isReady() && recipe && fs.existsSync(recipe) ? fs.statSync(recipe).mtimeMs : 0;
  const done = new Set(fs.readdirSync(pack).filter(name => FILE.test(name) && (!since || longestOf(name) > LARGEST_DRAWING || fs.statSync(path.join(pack, name)).mtimeMs >= since)));
  const isSheet = name => Number(name.split(/[_x]/)[2]) >= LARGEST;
  return fs.readdirSync(originals).filter(name => FILE.test(name) && !done.has(name)).map(name => ({ name, size: fs.statSync(path.join(originals, name)).size }))
    .sort((one, other) => Number(isSheet(other.name)) - Number(isSheet(one.name)) || one.size - other.size).map(({ name }) => name);
}

/** Refaz as imagens dadas. share: a parte do espaço livre que cabe a esta chamada. */
async function improveAll({ originals, pack, work }, names = missingFrom({ originals, pack }), share = 1, withAi = remaster.isReady() && Boolean(work), onStart) {
  let room = (MOST_BYTES - fs.readdirSync(pack).reduce((sum, name) => sum + fs.statSync(path.join(pack, name)).size, 0)) * share;
  const store = (name, image) => {
    if (!image) return;
    const target = path.join(pack, name), file = encodePng(image);
    fs.writeFileSync(`${target}.novo`, file);
    fs.renameSync(`${target}.novo`, target);
    room -= file.length;
  };
  const attempt = (name, make) => { try { store(name, make()); } catch (error) { console.error('[3ds] imagem', name, error.message); } };
  const drawings = {};
  const finish = async () => {
    if (Object.keys(drawings).length === 0) return;
    const made = await remaster.redrawMany(drawings, work, { encodePng, decodePng, resize }, onStart);
    // O que a IA fechou de miúdo (o texto dos selos de tipo, os olhos de um ícone) volta, como no nosso filtro.
    for (const [name, image] of Object.entries(drawings)) { attempt(name, () => {
      if (!made[name]) return improve(image);
      const ours = sharpen(image, SCALE);
      return mendDetails(image, keepAlpha(image, made[name], ours), ours);
    }); delete drawings[name]; }
  };
  for (const name of names) {
    if (room < 0) return;
    attempt(name, () => {
      const image = decodePng(fs.readFileSync(path.join(originals, name)));
      if (!withAi || !isDrawing(image)) return improve(image);
      drawings[name] = image;
      return null;
    });
    if (Object.keys(drawings).length >= GROUP) await finish();
  }
  await finish();
}

let working = [];
/** Refaz, fora do caminho da interface e em vários núcleos, as imagens novas deste jogo. Se o launcher fechar no meio, continua na próxima vez. */
function improveLater(folder) {
  const places = placesOf(folder);
  if (working.length > 0 || !isOn(folder) || !fs.existsSync(places.originals)) return;
  const withAi = remaster.isReady();
  if (withAi && !fs.existsSync(places.recipe)) fs.writeFileSync(places.recipe, '');
  const names = missingFrom(places), count = Math.min(names.length, clamp(Math.floor(os.cpus().length / 2), 1, MOST_WORKERS));
  // A IA ocupa a placa de vídeo: um grupo só cuida de todos os desenhos, e os outros, do resto.
  const isForAi = name => withAi && longestOf(name) <= LARGEST_DRAWING, large = names.filter(name => !isForAi(name));
  const groups = [names.filter(isForAi), ...Array.from({ length: count }, (_, index) => large.filter((_name, at) => at % count === index))].filter(group => group.length > 0);
  working = groups.map(group => {
    const worker = new Worker(__filename, { workerData: { places, names: group, share: 1 / groups.length, withAi } });
    worker.unref();
    worker.on('error', error => console.error('[3ds]', error));
    worker.on('message', pid => { worker.program = pid; });
    worker.on('exit', () => { working = working.filter(item => item !== worker); });
    return worker;
  });
}
/** Um jogo vai abrir, ou o launcher vai fechar: o computador é dele. */
function stopImproving() {
  for (const worker of working) {
    void worker.terminate();
    if (worker.program) try { process.kill(worker.program); } catch { /* já tinha terminado */ }
  }
  working = [];
}

if (!isMainThread && workerData?.places) void improveAll(workerData.places, workerData.names, workerData.share, workerData.withAi, pid => parentPort.postMessage(pid));

module.exports = { decodePng, encodePng, resize, improve, missingFrom, keepAlpha, isOn, turn, environment, improveAll, improveLater, stopImproving, placesOf };
