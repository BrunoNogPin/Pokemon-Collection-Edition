import type mGBA from '@thenick775/mgba-wasm';
import type { mGBAEmulator } from '@thenick775/mgba-wasm';
import type { GameData, PlayerBridge } from './bridge';
import { CheatEngine, matches, readDex, type Cheat } from './cheats';
import type { Filter, GameButton } from './config';
import { captureMemory, GameMemory } from './memory';

const STATE_SLOT = 1;
const RESUME_SLOT = 2;
const PROBE_SLOT = 3;
const RESET_COMBO: GameButton[] = ['a', 'b', 'start', 'select'];
const RESET_MS = 500;
// Todas as partes do estado menos o save do cartucho: carregar nunca troca o .sav por um antigo.
const STATE_WITHOUT_SAVE = 0b111101;
const FAST_MULTIPLIER = 3;
const SAVE_DELAY_MS = 400;
const FIRST_FRAME_TIMEOUT_MS = 3000;
const SHADERS: Partial<Record<Filter, string>> = { lcd: 'lcd.shader', scanlines: 'scanlines.shader' };
const SHADER_SCALE = 4; // os efeitos de tela precisam de mais pixels do que a resolução original

/** Núcleo mGBA rodando no canvas, com o save sempre espelhado no arquivo .sav. */
export class Emulator {
  private written: Uint8Array | null = null;
  private saveTimer = 0;

  private memory: GameMemory | null = null;
  private engine: CheatEngine | null = null;
  private held = new Set<GameButton>();
  private gameId = '';
  private heap: WebAssembly.Memory | undefined;

  hasState = false;
  /** Voltou de onde parou na última vez. */
  resumed = false;

  private constructor(
    private core: mGBAEmulator,
    private bridge: PlayerBridge,
    private handheld: 'gbc' | 'gba',
    readonly quickResume: boolean,
    private onSaveError: () => void,
  ) {}

  static async start(canvas: HTMLCanvasElement, game: GameData, bridge: PlayerBridge, onSaveError: () => void) {
    // Servido por electron/player.cjs direto do pacote: o núcleo cria os próprios workers a partir desse endereço.
    const url = '/mgba/mgba.wrapper.js';
    const create = ((await import(/* @vite-ignore */ url)) as { default: typeof mGBA }).default;
    // Mantém a imagem depois de desenhada, para o fundo desfocado poder copiá-la.
    const getContext = canvas.getContext.bind(canvas) as (type: string, options?: object) => RenderingContext | null;
    canvas.getContext = ((type: string, options?: object) => getContext(type, { ...options, preserveDrawingBuffer: true })) as typeof canvas.getContext;
    const [core, heap] = await captureMemory(() => create({ canvas, print: () => {}, printErr: (message: string) => console.warn('[mgba]', message) }));
    const emulator = new Emulator(core, bridge, game.extension === '.gba' ? 'gba' : 'gbc', game.quickResume, onSaveError);

    emulator.gameId = game.gameId;
    emulator.heap = heap;

    // Pastas só em memória: o save que vale é o arquivo na pasta saves/.
    const paths = core.filePaths();
    for (const directory of [paths.root, paths.gamePath, paths.savePath, paths.saveStatePath, paths.cheatsPath, paths.patchPath, paths.screenshotsPath, paths.autosave]) {
      if (!core.FS.analyzePath(directory).exists) core.FS.mkdir(directory);
    }
    const rom = `${paths.gamePath}/game${game.extension}`;
    const save = `${paths.savePath}/game.sav`;
    core.FS.writeFile(rom, game.rom);
    if (game.save) core.FS.writeFile(save, game.save);
    emulator.written = game.save;
    if (game.state) core.FS.writeFile(emulator.statePath(STATE_SLOT), game.state);
    if (game.resume) core.FS.writeFile(emulator.statePath(RESUME_SLOT), game.resume);
    emulator.hasState = game.state !== null;

    core.setCoreSettings({ autoSaveStateEnable: false, restoreAutoSaveStateOnLoad: false, rewindEnable: false, allowOpposingDirections: false });
    if (!core.loadGame(rom, save)) throw new Error('loadGame');
    const saveDataUpdatedCallback = () => emulator.scheduleSave();
    const firstFrame = new Promise<void>(resolve => {
      core.addCoreCallbacks({ saveDataUpdatedCallback, videoFrameEndedCallback: () => resolve() });
      window.setTimeout(resolve, FIRST_FRAME_TIMEOUT_MS);
    });
    core.toggleInput(false); // o teclado é lido pela tela do jogo, que conhece os botões escolhidos
    // O jogo liga em outra thread: um estado carregado antes do primeiro quadro seria apagado por ela.
    if (game.resume) await firstFrame;
    core.addCoreCallbacks({ saveDataUpdatedCallback, videoFrameEndedCallback: null });
    if (game.resume) emulator.resumed = core.loadStateSlot(RESUME_SLOT, STATE_WITHOUT_SAVE);
    return emulator;
  }

  private scheduleSave() {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => void this.save(), SAVE_DELAY_MS);
  }

  /** Grava o save se ele mudou desde a última gravação. */
  async save(): Promise<boolean> {
    window.clearTimeout(this.saveTimer);
    const data = this.core.getSave();
    if (!data?.length || (this.written?.length === data.length && this.written.every((byte, index) => byte === data[index]))) return true;
    const copy = data.slice();
    const saved = (await this.bridge.writeSave(copy)) === true;
    if (saved) this.written = copy;
    else this.onSaveError();
    return saved;
  }

  // O núcleo nomeia o estado pela ROM (game.*) e pelo número da posição.
  private statePath(slot: number) { return `${this.core.filePaths().saveStatePath}/game.ss${slot}`; }

  async saveState(): Promise<boolean> {
    if (!this.core.saveState(STATE_SLOT)) return false;
    const saved = (await this.bridge.writeState(this.core.FS.readFile(this.statePath(STATE_SLOT)))) === true;
    this.hasState ||= saved;
    return saved;
  }

  /** Grava o save e, se a retomada rápida estiver ligada, o ponto exato em que o jogo está. */
  async leave(): Promise<void> {
    if (await this.save() && this.quickResume && this.core.saveState(RESUME_SLOT)) {
      await this.bridge.writeResume(this.core.FS.readFile(this.statePath(RESUME_SLOT)));
    }
  }

  /** Aperta o código de reset dos jogos: A + B + START + SELECT. */
  restart() {
    for (const button of RESET_COMBO) this.core.buttonPress(button);
    window.setTimeout(() => { for (const button of RESET_COMBO) if (!this.held.has(button)) this.core.buttonUnpress(button); }, RESET_MS);
  }

  /** Localiza a memória do jogo; só pode ser chamado com ele pausado. */
  async findMemory(): Promise<boolean> {
    if (!this.memory && this.heap && this.handheld === 'gbc') {
      this.memory = await GameMemory.locate(this.heap, () => (this.core.saveState(PROBE_SLOT) ? this.core.FS.readFile(this.statePath(PROBE_SLOT)) as Uint8Array : null));
      if (this.memory) this.engine = new CheatEngine(this.memory, this.gameId);
    }
    return this.memory !== null;
  }

  /** Cópia da memória do jogo, se já foi localizada. */
  wram() { return this.memory?.copy() ?? null; }
  dex() { return readDex(this.gameId, this.memory, this.written); }

  /** Chamado a cada quadro com os cheats ligados. */
  applyCheats(active: ReadonlySet<Cheat>) {
    if (this.memory && matches(this.memory, this.gameId, this.written)) this.engine?.apply(active, this.held);
  }

  loadState(): boolean { return this.core.loadStateSlot(STATE_SLOT, STATE_WITHOUT_SAVE); }
  setFast(fast: boolean) { this.core.setFastForwardMultiplier(fast ? FAST_MULTIPLIER : 1); }

  /** Imagem atual do jogo, para o fundo desfocado do menu. */
  async picture(): Promise<ImageBitmap | null> {
    const file = `${this.core.filePaths().screenshotsPath}/menu.png`;
    if (!this.core.screenshot('menu.png') || !this.core.FS.analyzePath(file).exists) return null;
    return createImageBitmap(new Blob([this.core.FS.readFile(file) as Uint8Array<ArrayBuffer>], { type: 'image/png' }));
  }

  press(button: GameButton) { this.held.add(button); this.core.buttonPress(button); }
  release(button: GameButton) { this.held.delete(button); this.core.buttonUnpress(button); }
  pause() { this.core.pauseGame(); }
  resume() { this.core.resumeGame(); }
  setVolume(percent: number) { this.core.setVolume(percent / 100); }

  setFilter(filter: Filter) {
    const shader = filter === 'color' ? `${this.handheld}-color.shader` : SHADERS[filter];
    this.core.setCoreSettings({ highResolutionScale: shader ? SHADER_SCALE : 1 });
    if (shader) this.core.loadShader(`${this.core.filePaths().shaderPath}/${shader}`);
    else this.core.unloadShader();
  }
}
