// Acesso à memória de trabalho (WRAM) do jogo dentro do núcleo mGBA, que não a expõe:
// ela é localizada comparando a memória do núcleo com um estado salvo.

const STATE_WRAM = 0x4400; // posição da WRAM no estado de GB/GBC (mGBA, serialize.h)
const COMPARED = 0x2000;
const WRAM_START = 0xc000;

/** Cria o núcleo guardando a memória que ele alocar. */
export async function captureMemory<T>(create: () => Promise<T>): Promise<[T, WebAssembly.Memory | undefined]> {
  const Original = WebAssembly.Memory;
  let memory: WebAssembly.Memory | undefined;
  WebAssembly.Memory = new Proxy(Original, { construct: (target, args) => (memory = Reflect.construct(target, args) as WebAssembly.Memory) });
  try { return [await create(), memory]; } finally { WebAssembly.Memory = Original; }
}

/** WRAM guardada num estado do mGBA (um PNG com o bloco gbAs comprimido). */
async function stateWram(png: Uint8Array): Promise<Uint8Array | null> {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  for (let at = 8; at + 12 <= png.length;) {
    const size = view.getUint32(at);
    if (String.fromCharCode(...png.subarray(at + 4, at + 8)) === 'gbAs') {
      const inflated = new Blob([png.slice(at + 8, at + 8 + size) as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('deflate'));
      const state = new Uint8Array(await new Response(inflated).arrayBuffer());
      return state.slice(STATE_WRAM, STATE_WRAM + COMPARED);
    }
    at += size + 12;
  }
  return null;
}

const equal = (a: Uint8Array, b: Uint8Array) => a.every((value, index) => value === b[index]);

export class GameMemory {
  private constructor(private wram: Uint8Array) {}

  /** O jogo precisa estar pausado. saveState devolve um estado recém-salvo. */
  static async locate(memory: WebAssembly.Memory, saveState: () => Uint8Array | null): Promise<GameMemory | null> {
    const read = async () => { const png = saveState(); return png && stateWram(png); };
    const expected = await read();
    if (!expected) return null;
    const words = new Int32Array(expected.buffer, 0, COMPARED / 4);
    const counts = new Map<number, number>();
    for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
    // Palavra rara e sem bytes zerados: poucas coincidências na busca.
    const rare = words.findIndex(word => counts.get(word) === 1 && [0, 8, 16, 24].every(shift => (word >>> shift) & 0xff));
    if (rare < 0) return null;
    const heap = new Int32Array(memory.buffer);
    for (let at = heap.indexOf(words[rare]); at >= 0; at = heap.indexOf(words[rare], at + 1)) {
      const start = (at - rare) * 4;
      if (start < 0 || start + COMPARED > memory.buffer.byteLength) continue;
      const candidate = new Uint8Array(memory.buffer, start, COMPARED);
      if (!equal(expected, candidate)) continue;
      // Pode ser sobra de um estado antigo: a verdadeira é a que muda o próximo estado.
      const probe = COMPARED - 1;
      const original = candidate[probe];
      candidate[probe] = original ^ 0xff;
      const changed = await read();
      candidate[probe] = original;
      if (changed?.[probe] === (original ^ 0xff)) return new GameMemory(candidate);
    }
    return null;
  }

  /** Cópia da memória toda. */
  copy() { return this.wram.slice(); }
  get(address: number) { return this.wram[address - WRAM_START]; }
  set(address: number, value: number) { this.wram[address - WRAM_START] = value; }
  /** Trechos contados do começo da memória. */
  write(changes: { offset: number; bytes: Uint8Array }[]) { for (const { offset, bytes } of changes) if (offset >= 0 && offset + bytes.length <= this.wram.length) this.wram.set(bytes, offset); }
  slice(address: number, length: number) { return this.wram.slice(address - WRAM_START, address - WRAM_START + length); }
}
