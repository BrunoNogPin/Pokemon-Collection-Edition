/** Efeito de navegação (sintetizado aqui, original) e tocador da música de fundo. */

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

const player = { audio: null as HTMLAudioElement | null, tracks: [] as string[], index: 0, enabled: true, inLibrary: false, gameRunning: false, volume: 0.5 };

async function load(index: number) {
  const bridge = window.launcher;
  const name = player.tracks[index];
  if (!bridge || !name) return;
  const data = await bridge.readMusic(name);
  if (!data) return;
  if (player.audio) URL.revokeObjectURL(player.audio.src);
  const audio = player.audio ?? new Audio();
  audio.src = URL.createObjectURL(new Blob([data]));
  audio.onended = () => { player.index = (player.index + 1) % player.tracks.length; void load(player.index).then(sync); };
  player.audio = audio;
}

function sync() {
  const audio = player.audio;
  if (!audio) return;
  audio.volume = player.volume;
  if (player.enabled && player.inLibrary && !player.gameRunning) void audio.play().catch(() => {});
  else audio.pause();
}

export const music = {
  /** Relê a pasta music/; devolve quantas faixas há. */
  async refresh(): Promise<number> {
    const tracks = (await window.launcher?.listMusic()) ?? [];
    const changed = tracks.join('|') !== player.tracks.join('|');
    player.tracks = tracks;
    if (changed) {
      player.index = 0;
      if (tracks.length) await load(0);
      else player.audio?.pause();
    }
    sync();
    return tracks.length;
  },
  configure(enabled: boolean, volume: number) {
    player.enabled = enabled;
    player.volume = volume / 100;
    sync();
  },
  setInLibrary(inLibrary: boolean) {
    player.inLibrary = inLibrary;
    sync();
  },
  setGameRunning(running: boolean) {
    player.gameRunning = running;
    sync();
  },
};
