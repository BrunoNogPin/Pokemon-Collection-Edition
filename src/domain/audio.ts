/** Efeito de navegação (sintetizado aqui, original) e música de fundo de cada tela. */

let context: AudioContext | null = null;

export function playNavigate(volume: number) {
  try {
    context ??= new AudioContext();
    void context.resume();
    const start = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(660, start);
    oscillator.frequency.setValueAtTime(990, start + 0.04);
    gain.gain.setValueAtTime(0.18 * (volume / 100), start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.11);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.12);
  } catch {
    // Sem áudio disponível: a navegação segue normal.
  }
}

/** Cada tela tem a sua música, composta para o launcher (scripts/compose-music.py). */
export type Scene = 'abertura' | 'start' | 'jogos' | 'bank' | 'pokedex';

const FADE_MS = 900;
const STEP_MS = 50;
const player = {
  scene: null as Scene | null, enabled: true, gameRunning: false, volume: 0.5,
  /** As músicas da pessoa (pasta music/): com alguma lá, são elas que tocam nas abas, no lugar das nossas. */
  own: [] as string[], index: 0, ownAudio: null as HTMLAudioElement | null, ownUrl: '',
  scenes: new Map<Scene, HTMLAudioElement>(), timer: 0,
};

const ownOnAir = () => player.own.length > 0 && player.scene !== 'abertura' && player.scene !== 'start';

/** Quem deve estar tocando agora; null é silêncio. */
function wanted(): HTMLAudioElement | null {
  if (!player.scene || !player.enabled || player.gameRunning) return null;
  if (ownOnAir()) return player.ownAudio;
  let audio = player.scenes.get(player.scene);
  if (!audio) {
    audio = new Audio(`./assets/musica-${player.scene}.ogg`);
    audio.loop = player.scene !== 'abertura';
    audio.volume = 0;
    player.scenes.set(player.scene, audio);
  }
  return audio;
}

/** Uma música some enquanto a outra aparece. */
function sync() {
  window.clearInterval(player.timer);
  const next = wanted();
  if (next?.paused && !next.ended) void next.play().catch(() => {});
  const everyone = [...player.scenes.values(), ...(player.ownAudio ? [player.ownAudio] : [])];
  // Um jogo abriu: o som é dele, sem esperar a música sumir.
  if (player.gameRunning) { for (const audio of everyone) { audio.volume = 0; audio.pause(); } return; }
  const step = Math.max(player.volume, 0.05) * (STEP_MS / FADE_MS);
  player.timer = window.setInterval(() => {
    let done = true;
    for (const audio of everyone) {
      const goal = audio === next ? player.volume : 0;
      audio.volume = audio.volume < goal ? Math.min(goal, audio.volume + step) : Math.max(goal, audio.volume - step);
      if (audio.volume !== goal) done = false;
      else if (audio !== next && !audio.paused) audio.pause();
    }
    if (done) window.clearInterval(player.timer);
  }, STEP_MS);
}

async function loadOwn(index: number) {
  const name = player.own[index];
  const data = name && await window.launcher?.readMusic(name);
  if (!data) return;
  URL.revokeObjectURL(player.ownUrl);
  if (!player.ownAudio) { player.ownAudio = new Audio(); player.ownAudio.volume = 0; }
  player.ownUrl = URL.createObjectURL(new Blob([data]));
  player.ownAudio.src = player.ownUrl;
  player.ownAudio.onended = () => { player.index = (player.index + 1) % player.own.length; void loadOwn(player.index).then(sync); };
}

export const music = {
  /** Relê a pasta music/; devolve quantas músicas da pessoa há. */
  async refresh(): Promise<number> {
    const tracks = (await window.launcher?.listMusic()) ?? [];
    const changed = tracks.join('|') !== player.own.join('|');
    player.own = tracks;
    if (changed) {
      player.index = 0;
      await loadOwn(0);
      sync();
    }
    return tracks.length;
  },
  configure(enabled: boolean, volume: number) {
    player.enabled = enabled;
    player.volume = volume / 100;
    sync();
  },
  setScene(scene: Scene) {
    if (scene === player.scene) return;
    player.scene = scene;
    // Cada tela começa a sua música do início; a de jogos continua de onde parou.
    const audio = player.scenes.get(scene);
    if (audio?.paused && scene !== 'jogos') audio.currentTime = 0;
    sync();
  },
  setGameRunning(running: boolean) {
    player.gameRunning = running;
    sync();
  },
};
