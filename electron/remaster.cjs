// "Texturas nítidas" dos jogos de 3DS: os desenhos passam pelo Real-ESRGAN (tools/realesrgan), que roda na placa de vídeo deste computador.
// Sem ele, ou se ele falhar, sharp-textures.cjs refaz os mesmos desenhos sozinho. Nada sai do computador.
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');

const PROGRAM = path.join(__dirname, '..', 'tools', 'realesrgan', 'realesrgan-ncnn-vulkan.exe');
const MODEL = 'realesrgan-x4plus-anime';
const SCALE = 4;
const BORDER = 8; // folga em volta, para o programa ver o que continua depois da borda
const PATIENCE = 180_000;
const isReady = () => fs.existsSync(PROGRAM);

const clamp = (value, low, high) => (value < low ? low : value > high ? high : value);

/** Se a imagem continua do outro lado, em cada direção: a primeira linha se parece com a última tanto quanto as vizinhas entre si. */
function repeats({ width, height, pixels }) {
  const gap = (one, other, count, step) => { let sum = 0; for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) sum += Math.abs(pixels[(one + i * step) * 4 + k] - pixels[(other + i * step) * 4 + k]); return sum / (count * 3); };
  const joins = (size, line, count, step) => gap(0, (size - 1) * line, count, step) <= 6 + 2 * Math.max(gap(0, line, count, step), gap((size - 1) * line, (size - 2) * line, count, step));
  return { across: joins(width, 1, height, width), down: joins(height, width, width, 1) };
}

/** Cor e transparência separadas, com folga. Onde é transparente entra a cor mais próxima: a que estava lá não aparece e sujaria o contorno. */
function split({ width, height, pixels }) {
  const nearest = new Int32Array(width * height).fill(-1), queue = [];
  let clear = false;
  for (let at = 0; at < nearest.length; at++) { if (pixels[at * 4 + 3] >= 8) { nearest[at] = at; queue.push(at); } if (pixels[at * 4 + 3] < 250) clear = true; }
  if (queue.length === 0) return null;
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head], x = at % width, y = (at - x) / width;
    for (const [near, inside] of [[at - 1, x > 0], [at + 1, x < width - 1], [at - width, y > 0], [at + width, y < height - 1]]) if (inside && nearest[near] < 0) { nearest[near] = nearest[at]; queue.push(near); }
  }
  // Um desenho sem transparência que se repete lado a lado: depois da borda vem o outro lado dele.
  const again = clear ? { across: false, down: false } : repeats({ width, height, pixels });
  const wrap = (at, size, isAgain) => (isAgain ? (at + size) % size : clamp(at, 0, size - 1));
  const wide = width + BORDER * 2, tall = height + BORDER * 2, layer = pick => {
    const out = new Uint8Array(wide * tall * 4);
    for (let y = 0; y < tall; y++) for (let x = 0; x < wide; x++) { const at = (y * wide + x) * 4; pick(out, at, wrap(y - BORDER, height, again.down) * width + wrap(x - BORDER, width, again.across)); out[at + 3] = 255; }
    return { width: wide, height: tall, pixels: out };
  };
  return {
    colour: layer((out, at, from) => { for (let k = 0; k < 3; k++) out[at + k] = pixels[nearest[from] * 4 + k]; }),
    alpha: clear ? layer((out, at, from) => out.fill(pixels[from * 4 + 3], at, at + 3)) : null,
  };
}

/** Junta as duas de volta, sem a folga, e devolve às áreas largas a cor do jogo, que o programa muda um pouco. */
function join(image, source, colour, alpha, resize) {
  const { width, height } = image, W = width * SCALE, H = height * SCALE, out = new Uint8Array(W * H * 4), wide = colour.width;
  const place = (x, y) => ((y + BORDER * SCALE) * wide + x + BORDER * SCALE) * 4;
  const block = Math.max(2, Math.min(width, height) >> 3), across = Math.floor(width / block), down = Math.floor(height / block), fits = across * block === width && down * block === height;
  for (let k = 0; k < 3; k++) {
    let change = null;
    if (fits) {
      const mean = new Float32Array(across * down);
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        let sum = 0;
        for (let j = 0; j < SCALE; j++) for (let i = 0; i < SCALE; i++) sum += colour.pixels[place(x * SCALE + i, y * SCALE + j) + k];
        mean[Math.floor(y / block) * across + Math.floor(x / block)] += (source.pixels[((y + BORDER) * source.width + x + BORDER) * 4 + k] - sum / SCALE ** 2) / block ** 2;
      }
      change = resize(mean, across, down, block * SCALE, 'linear');
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out[(y * W + x) * 4 + k] = clamp(colour.pixels[place(x, y) + k] + (change ? change[y * W + x] : 0), 0, 255);
  }
  let soft = 0;
  for (let at = 3; at < image.pixels.length; at += 4) if (image.pixels[at] > 20 && image.pixels[at] < 235) soft += 1;
  const hard = soft / (width * height) < 0.12; // contorno firme: uma sombra suave fica como veio
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const value = alpha ? alpha.pixels[place(x, y)] : 255; out[(y * W + x) * 4 + 3] = alpha && hard ? clamp((value - 60) * 255 / 135, 0, 255) : value; }
  return { width: W, height: H, pixels: out };
}

/** Roda o programa. onStart recebe o número do processo e, no fim, null: quem abre um jogo precisa poder pará-lo na hora. */
const run = (from, to, onStart) => new Promise((resolve, reject) => {
  const child = spawn(PROGRAM, ['-i', from, '-o', to, '-n', MODEL, '-s', String(SCALE), '-f', 'png'], { cwd: path.dirname(PROGRAM), windowsHide: true, stdio: 'ignore', timeout: PATIENCE });
  child.once('spawn', () => onStart(child.pid));
  child.once('error', reject);
  child.once('exit', code => { onStart(null); if (code === 0) resolve(); else reject(new Error(`o programa saiu com ${code}`)); });
});

/** Refaz um grupo de desenhos ({ name: imagem }) com 4 vezes o tamanho. Devolve só os que deram certo. temporary: pasta só disto, refeita a cada vez. tools: as funções de sharp-textures.cjs. */
async function redrawMany(images, temporary, { encodePng, decodePng, resize }, onStart = () => {}) {
  const [from, to] = ['de', 'para'].map(name => path.join(temporary, name)), out = {};
  try {
    fs.rmSync(temporary, { recursive: true, force: true }); // a de uma vez que parou no meio
    for (const folder of [from, to]) fs.mkdirSync(folder, { recursive: true });
    const parts = Object.entries(images).map(([name, image], index) => ({ name, image, index, ...split(image) })).filter(part => part.colour);
    for (const { index, colour, alpha } of parts) {
      fs.writeFileSync(path.join(from, `${index}.png`), encodePng(colour));
      if (alpha) fs.writeFileSync(path.join(from, `${index}a.png`), encodePng(alpha));
    }
    if (parts.length === 0) return out;
    await run(from, to, onStart);
    for (const { name, image, index, colour, alpha } of parts) {
      const read = file => decodePng(fs.readFileSync(path.join(to, file)));
      try { out[name] = join(image, colour, read(`${index}.png`), alpha && read(`${index}a.png`), resize); } catch (error) { console.error('[remaster]', name, error.message); }
    }
  } catch (error) { console.error('[remaster]', error.message); } finally { fs.rmSync(temporary, { recursive: true, force: true }); }
  return out;
}

module.exports = { isReady, repeats, split, join, redrawMany, BORDER, SCALE };
