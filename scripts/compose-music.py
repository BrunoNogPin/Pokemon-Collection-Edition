# Compõe as cinco músicas do launcher, do zero: melodias, instrumentos e bateria são contas deste arquivo, sem nenhuma gravação.
# Uso: python scripts/compose-music.py (precisa de numpy e soundfile). Sai em Assets/_standard/musicas/*.ogg.
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import soundfile

RATE = 44100
OUT = Path(__file__).resolve().parent.parent / 'Assets' / '_standard' / 'musicas'
STEPS = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def pitch(name):
    """'F#5' vira o número da nota no piano (dó central = 60)."""
    note = STEPS[name[0]] + {'#': 1, 'b': -1}.get(name[1], 0)
    return note + 12 * (int(name[-1]) + 1)


def hertz(note):
    return 440 * 2 ** ((note - 69) / 12)


# ---------- Instrumentos: cada um devolve o som de uma nota ----------
def clock(seconds):
    return np.arange(int(seconds * RATE)) / RATE


def shape(t, attack, held, release):
    """Entra, fica e some, sem estalos."""
    return np.minimum(1, t / attack) * np.where(t < held, 1, np.exp(-(t - held) / release * 4))


def harmonics(f, t, levels, detune=0.0):
    return sum(level * np.sin(2 * np.pi * f * (n + 1) * (1 + detune) * t) for n, level in enumerate(levels) if f * (n + 1) < 15000)


def flute(note, seconds):
    f, t = hertz(note), clock(seconds + 0.25)
    sway = 0.0035 * np.minimum(1, np.maximum(0, t - 0.18) * 4) * np.sin(2 * np.pi * 5.2 * t)
    phase = 2 * np.pi * f * (t + np.cumsum(sway) / RATE)
    tone = np.sin(phase) + 0.28 * np.sin(2 * phase) + 0.1 * np.sin(3 * phase) + 0.04 * np.sin(4 * phase)
    return tone * shape(t, 0.045, seconds * 0.94, 0.22) * (0.85 + 0.15 * np.exp(-t * 5))


def brass(note, seconds):
    f, t = hertz(note), clock(seconds + 0.2)
    bright = 0.55 + 0.45 * np.minimum(1, t / 0.09)
    sway = 0.003 * np.minimum(1, np.maximum(0, t - 0.25) * 3) * np.sin(2 * np.pi * 5 * t)
    phase = 2 * np.pi * f * (t + np.cumsum(sway) / RATE)
    tone = sum(np.sin(n * phase + 0.02 * n) * bright ** (n - 1) / n ** 1.25 for n in range(1, 11) if f * n < 14000)
    return 0.72 * tone * shape(t, 0.028, seconds * 0.9, 0.16) * (0.8 + 0.2 * np.exp(-t * 4))


def bell(note, seconds):
    f, t = hertz(note), clock(max(1.6, seconds + 1.2))
    return (np.sin(2 * np.pi * f * t + 1.6 * np.exp(-t * 7) * np.sin(2 * np.pi * f * 3.0 * t)) * np.exp(-t * 2.8) + 0.25 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t * 7)) * np.minimum(1, t / 0.003)


def harp(note, seconds):
    f, t = hertz(note), clock(1.5)
    return sum(np.sin(2 * np.pi * f * n * t) * np.exp(-t * (2.2 + 1.5 * n)) / n ** 1.2 for n in range(1, 7) if f * n < 14000) * np.minimum(1, t / 0.004)


def marimba(note, seconds):
    f, t = hertz(note), clock(0.7)
    return (np.sin(2 * np.pi * f * t) * np.exp(-t * 7) + 0.35 * np.sin(2 * np.pi * f * 3.93 * t) * np.exp(-t * 22)) * np.minimum(1, t / 0.002)


def pluck(note, seconds):
    f, t = hertz(note), clock(0.45)
    return sum(np.sin(2 * np.pi * f * n * t) * np.exp(-t * (8 + 4 * n)) / n for n in range(1, 8) if f * n < 14000) * np.minimum(1, t / 0.002)


def piano(note, seconds):
    """Piano elétrico macio."""
    f, t = hertz(note), clock(seconds + 0.5)
    hit = 1.1 * np.exp(-t * 3.2)
    tone = np.sin(2 * np.pi * f * t + hit * np.sin(2 * np.pi * f * t)) + 0.12 * np.exp(-t * 9) * np.sin(2 * np.pi * f * 7 * t)
    return tone * np.exp(-t * 0.9) * shape(t, 0.006, seconds, 0.4)


def pad(note, seconds):
    f, t = hertz(note), clock(seconds + 1.0)
    levels = [1, 0.45, 0.26, 0.14, 0.08, 0.04]
    tone = harmonics(f, t, levels, 0.0022) + harmonics(f, t, levels, -0.0022)
    return 0.5 * tone * shape(t, min(0.55, seconds / 3), seconds, 0.9) * (0.9 + 0.1 * np.sin(2 * np.pi * 0.23 * t))


def bass(note, seconds):
    f, t = hertz(note), clock(seconds + 0.1)
    return (np.sin(2 * np.pi * f * t) + 0.42 * np.sin(4 * np.pi * f * t) + 0.16 * np.sin(6 * np.pi * f * t)) * np.exp(-t * 0.8) * shape(t, 0.008, seconds * 0.92, 0.09)


NOISE = np.random.default_rng(7)


def kick():
    t = clock(0.3)
    return np.sin(2 * np.pi * (46 * t + 11 * (1 - np.exp(-t * 32)) / 3.2)) * np.exp(-t * 13)


def snare():
    t = clock(0.22)
    hiss = np.diff(NOISE.standard_normal(len(t) + 1))
    return 0.42 * hiss * np.exp(-t * 22) + 0.5 * np.sin(2 * np.pi * 190 * t) * np.exp(-t * 26)


def hat():
    t = clock(0.07)
    return 0.3 * np.diff(NOISE.standard_normal(len(t) + 2), 2) * np.exp(-t * 75)


def shaker():
    t = clock(0.11)
    return 0.3 * np.diff(NOISE.standard_normal(len(t) + 1)) * np.exp(-((t - 0.035) / 0.022) ** 2)


def cymbal():
    t = clock(2.2)
    return 0.24 * np.diff(NOISE.standard_normal(len(t) + 2), 2) * np.exp(-t * 2.1) * np.minimum(1, t / 0.01)


DRUMS = {'k': kick, 's': snare, 'h': hat, 'x': shaker, 'c': cymbal}


# ---------- Partitura ----------
CHORDS = {
    '': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 7, 10), 'm7': (0, 3, 7, 10), 'maj7': (0, 4, 7, 11), 'sus': (0, 5, 7), 'add9': (0, 4, 7, 14), '9': (0, 4, 10, 14),
}


def chord(name):
    """'F#m7' vira (fá sustenido, as notas do acorde a partir dele); 'A/C#' troca só o baixo."""
    name, _, low = name.partition('/')
    cut = 2 if name[1:2] in ('#', 'b') else 1
    root = pitch(name[:cut] + '3') if cut == 2 else pitch(name[0] + '3')
    under = pitch(low + '2') if low else root - 12
    return root, [root + step for step in CHORDS[name[cut:]]], under


def voiced(notes, low=57):
    """As notas do acorde numa faixa só, para a harmonia andar pouco de um para o outro."""
    return sorted((note - low) % 12 + low for note in notes)


class Song:
    def __init__(self, tempo, bars, loop=True, tail=0.0):
        self.beat = 60 / tempo
        self.size = int(bars * 4 * self.beat * RATE)
        self.loop = loop
        self.room = self.size if loop else self.size + int(tail * RATE)
        self.dry = np.zeros((self.room, 2))
        self.wet = np.zeros((self.room, 2))

    def put(self, sound, beat, level=1.0, side=0.0, echo=0.25):
        """Coloca um som. Numa música em volta, o que passa do fim continua no começo: a emenda não se ouve."""
        at = int(beat * self.beat * RATE)
        stereo = np.stack([sound * np.sqrt((1 - side) / 2), sound * np.sqrt((1 + side) / 2)], axis=1) * level
        where = np.arange(at, at + len(sound))
        if self.loop:
            where %= self.room
        else:
            keep = where < self.room
            where, stereo = where[keep], stereo[keep]
        np.add.at(self.dry, where, stereo)
        np.add.at(self.wet, where, stereo * echo)

    def melody(self, voice, bars, start, level, side=0.0, echo=0.3, up=0):
        """bars: uma string por compasso, com 'nota:tempos' ('-' é silêncio)."""
        for index, bar in enumerate(bars):
            beat = (start + index) * 4
            for token in bar.split():
                name, length = token.split(':')
                length = float(length)
                if name != '-':
                    self.put(voice(pitch(name) + up, length * self.beat), beat, level, side, echo)
                beat += length
            assert abs(beat - (start + index + 1) * 4) < 1e-6, f'compasso torto: {bar}'

    def chords(self, voice, names, start, level, side=0.0, echo=0.35, hits=((0, 4),), low=57):
        for index, name in enumerate(names):
            notes = voiced(chord(name)[1], low)
            for at, length in hits:
                for order, note in enumerate(notes):
                    self.put(voice(note, length * self.beat), (start + index) * 4 + at, level / len(notes) ** 0.5, side + (order - 1) * 0.22, echo)

    def runs(self, voice, names, start, level, pattern, step, side=0.0, echo=0.35, low=62):
        """Arpejo: os números do padrão escolhem a nota do acorde; de 3 em diante, na oitava de cima."""
        for index, name in enumerate(names):
            notes = voiced(chord(name)[1], low)
            for order, which in enumerate(pattern):
                if which is None:
                    continue
                note = notes[which % len(notes)] + 12 * (which // len(notes))
                self.put(voice(note, step * self.beat), (start + index) * 4 + order * step, level * (1 if order % 4 == 0 else 0.78), side + 0.25 * np.sin(order), echo)

    def bassline(self, names, start, level, rhythm):
        """rhythm: (tempo, duração, intervalo acima do baixo)."""
        for index, name in enumerate(names):
            under = chord(name)[2]
            while under < 33:
                under += 12
            for at, length, jump in rhythm:
                self.put(bass(under + jump, length * self.beat), (start + index) * 4 + at, level, 0, 0.04)

    def drums(self, start, bars, level, **parts):
        """k='x...x...': 16 casas por compasso; letra maiúscula é mais forte."""
        for name, line in parts.items():
            line = line.replace(' ', '')
            for bar in range(bars):
                for step, mark in enumerate(line):
                    if mark != '.':
                        side = {'h': 0.3, 'x': -0.3}.get(name, 0)
                        self.put(DRUMS[name](), (start + bar) * 4 + step / 4, level * (1 if mark.isupper() else 0.6), side, 0.02 if name == 'k' else 0.12)

    def save(self, name, loudness=0.1):
        """Sala, volume parecido entre todas e um teto macio."""
        t = clock(2.4)
        room = NOISE.standard_normal((len(t), 2)) * np.exp(-t * 3.1)[:, None] * np.minimum(1, t / 0.012)[:, None]
        room = (room + np.roll(room, 1, axis=0) + np.roll(room, 2, axis=0) + np.roll(room, 3, axis=0)) / 4  # corta o agudo da sala
        size = self.room if self.loop else self.room + len(t)
        spectrum = lambda sound: np.fft.rfft(sound, size, axis=0)
        if self.loop:
            folded = np.zeros((size, 2))
            np.add.at(folded, np.arange(len(t)) % size, room)
            room = folded
        echo = np.fft.irfft(spectrum(self.wet) * spectrum(room), size, axis=0)[:self.room]
        mix = self.dry + echo / np.sqrt((room ** 2).sum() / 2)
        mix -= mix.mean(axis=0)
        mix *= loudness / np.sqrt((mix ** 2).mean())
        mix = np.tanh(mix * 1.1) / 1.1
        if not self.loop:
            fade = int(1.2 * RATE)
            mix[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 2
        OUT.mkdir(parents=True, exist_ok=True)
        with soundfile.SoundFile(OUT / f'{name}.ogg', 'w', RATE, 2, format='OGG', subtype='VORBIS', compression_level=0.55) as file:
            for at in range(0, len(mix), 8192):
                file.write(mix[at:at + 8192])
        return f'{name}: {len(mix) / RATE:.1f} s, pico {np.abs(mix).max():.2f}, {(OUT / f"{name}.ogg").stat().st_size // 1024} KB'


# ---------- As músicas ----------
def opening():
    """Antes do Start: 12 segundos que crescem devagar e param numa pergunta, respondida pelo tema da tela de Start."""
    song = Song(76, 4, loop=False, tail=2.5)
    names = ['Gmaj7', 'A/G', 'Bm7', 'Asus']
    song.chords(pad, names, 0, 0.5, low=54)
    song.bassline(names, 0, 0.42, [(0, 4, 0)])
    song.runs(harp, names[:2], 0, 0.26, [0, 1, 2, 3, 4, 5, 4, 3], 0.5)
    song.runs(harp, names[2:], 2, 0.28, [0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 3, 4, 5], 0.25)
    song.melody(bell, ['-:2 D5:1 F#5:1', 'E5:3 A4:1', 'B4:.5 D5:.5 F#5:2 A5:1', 'E5:4'], 0, 0.36, echo=0.6)
    song.melody(flute, ['-:4', '-:4', 'D5:1 F#5:1 B5:2', 'A5:4'], 0, 0.2, echo=0.6)
    song.put(cymbal(), 12, 0.35, 0, 0.4)
    return song.save('abertura', 0.075)


def start():
    """Tela de Start: marcha alegre, de começo de aventura."""
    song = Song(116, 32)
    verse = ['D', 'A/C#', 'Bm', 'G', 'D', 'Em7', 'Asus', 'A']
    lift = ['G', 'A', 'F#m', 'Bm', 'G', 'A', 'D', 'A']
    theme = ['A4:.5 D5:.5 F#5:1.5 E5:.5 D5:1', 'E5:1.5 C#5:.5 A4:2', 'B4:.5 D5:.5 F#5:1.5 G5:.5 F#5:1', 'G5:1 F#5:.5 E5:.5 D5:2',
             'A4:.5 D5:.5 F#5:1.5 G5:.5 A5:1', 'B5:1.5 A5:.5 G5:1 E5:1', 'E5:1.5 D5:.5 A4:1 D5:1', 'E5:1 A5:2 -:1']
    second = ['B5:1.5 A5:.5 G5:1 D5:1', 'C#6:1.5 B5:.5 A5:1 E5:1', 'A5:1 F#5:1 C#5:1 F#5:1', 'D6:2 C#6:1 B5:1',
              'B5:1 D6:1 B5:1 G5:1', 'A5:1.5 B5:.5 C#6:1 E6:1', 'D6:3 A5:1', 'E5:1 A5:1 C#6:2']
    under = ['F#4:2 A4:2', 'E4:2 C#4:2', 'D4:2 F#4:2', 'G4:2 B4:2', 'F#4:2 D4:2', 'G4:2 B4:2', 'A4:2 D4:2', 'C#4:2 E4:2']
    song.melody(brass, theme, 0, 0.42)
    song.melody(brass, theme, 8, 0.42)
    song.melody(brass, under, 8, 0.17, side=-0.4)
    song.melody(flute, second, 16, 0.36)
    song.melody(brass, second, 16, 0.17, side=0.3, up=-12)
    song.melody(brass, theme, 24, 0.42)
    song.melody(bell, theme, 24, 0.16, side=0.4, up=12, echo=0.5)
    song.melody(brass, under, 24, 0.17, side=-0.4)
    everything = verse * 2 + lift + verse
    song.chords(pad, everything, 0, 0.3)
    song.runs(harp, everything, 0, 0.15, [0, 1, 2, 3, 4, 3, 2, 1], 0.5, side=0.2)
    song.bassline(everything, 0, 0.44, [(0, 1.4, 0), (1.5, 0.45, 0), (2, 0.9, 7), (3, 0.9, 0)])
    song.drums(0, 8, 0.5, k='X.......X.......', h='x.x.x.x.x.x.x.x.')
    song.drums(8, 24, 0.52, k='X.....x.X.......', s='....X.......X.xx', h='x.x.x.x.x.x.x.x.')
    for bar in (0, 8, 16, 24):
        song.put(cymbal(), bar * 4, 0.36, 0, 0.3)
    return song.save('start', 0.105)


def games():
    """Escolha de jogos e mapa: passeio leve, que dá para ouvir por muito tempo."""
    song = Song(104, 40)
    walk = ['G', 'D/F#', 'Em7', 'C', 'G', 'Bm', 'C', 'D']
    hill = ['Em', 'C', 'G', 'D', 'Am7', 'Bm', 'C', 'D']
    theme = ['D5:.5 G5:1 A5:.5 B5:1 G5:1', 'A5:1.5 F#5:.5 D5:2', 'E5:.5 G5:1 A5:.5 B5:1 D6:1', 'C6:1 B5:.5 G5:.5 E5:2',
             'D5:.5 G5:1 A5:.5 B5:1 D6:1', 'F#5:1 B5:1 A5:1 F#5:1', 'G5:1.5 E5:.5 G5:1 C6:1', 'B5:1 A5:2 -:1']
    second = ['G5:1.5 F#5:.5 E5:1 B4:1', 'E5:1 G5:1 C6:1 G5:1', 'B5:2 D5:1 G5:1', 'A5:3 -:1',
              'C6:1 B5:.5 A5:.5 E5:1 G5:1', 'F#5:1.5 A5:.5 B5:1 D6:1', 'E6:1.5 D6:.5 C6:1 G5:1', 'A5:2 F#5:1 A5:1']
    far = ['B5:4', 'A5:4', 'G5:3 D5:1', 'E5:4', 'D5:2 G5:2', 'F#5:4', 'E5:2 G5:2', 'A5:3 -:1']
    everything = walk + walk + hill + walk + walk
    song.melody(flute, theme, 0, 0.4)
    song.melody(flute, theme, 8, 0.4)
    song.melody(marimba, theme, 8, 0.24, side=0.35, up=-12)
    song.melody(flute, second, 16, 0.4)
    song.melody(bell, far, 24, 0.27, echo=0.55)
    song.melody(flute, theme, 32, 0.4)
    song.melody(bell, theme, 32, 0.12, side=-0.4, echo=0.5)
    song.chords(pad, everything, 0, 0.24)
    song.runs(marimba, everything, 0, 0.26, [0, 2, 1, 3, 2, 4, 3, 1], 0.5, side=-0.25)
    song.runs(harp, everything[16:32], 16, 0.13, [3, 4, 5, 6, 5, 4, 3, 2], 0.5, side=0.3)
    song.bassline(everything, 0, 0.4, [(0, 1.4, 0), (1.5, 0.45, 7), (2, 1.4, 0), (3.5, 0.45, 12)])
    for at, bars in ((0, 24), (32, 8)):
        song.drums(at, bars, 0.36, k='X.....x.X.......', x='x.x.X.x.x.x.X.x.')
        song.drums(at, bars, 0.18, s='....x.......x...')
    song.drums(24, 8, 0.3, x='x...x...x...x...')
    return song.save('jogos', 0.085)


def bank():
    """Bank: calma de quem arruma a coleção, com piano elétrico e batida macia."""
    song = Song(84, 24)
    boxes = ['Fmaj7', 'Am7', 'Dm7', 'Bbmaj7', 'Fmaj7', 'Am7', 'Gm7', 'C9']
    sort = ['Bbmaj7', 'C', 'Am7', 'Dm7', 'Gm7', 'C7', 'Fmaj7', 'C9']
    theme = ['C5:1.5 E5:.5 A5:2', 'G5:1.5 E5:.5 C5:2', 'D5:1 F5:1 A5:1 C6:1', 'A5:3 F5:1',
             'C5:1.5 E5:.5 A5:2', 'G5:1 E5:1 C5:1 E5:1', 'F5:1.5 D5:.5 Bb4:1 D5:1', 'E5:3 -:1']
    second = ['D5:1 F5:1 A5:2', 'G5:1.5 E5:.5 C5:2', 'E5:1 G5:1 C6:2', 'A5:1 F5:1 D5:2',
              'Bb5:1.5 A5:.5 G5:1 D5:1', 'E5:1 G5:1 Bb5:2', 'A5:3 G5:1', 'E5:2 G5:2']
    everything = boxes + sort + boxes
    song.melody(bell, theme, 0, 0.3, echo=0.5)
    song.melody(flute, second, 8, 0.27, echo=0.45)
    song.melody(bell, theme, 16, 0.3, echo=0.5)
    song.melody(flute, ['A4:4', 'G4:4', 'F4:4', 'D4:4', 'A4:4', 'G4:4', 'D4:4', 'E4:4'], 16, 0.14, side=-0.35, echo=0.5)
    song.chords(piano, everything, 0, 0.44, hits=((0, 1.4), (1.5, 1.8), (3.5, 0.45)), low=55)
    song.chords(pad, everything, 0, 0.16)
    song.runs(harp, sort, 8, 0.12, [0, 1, 2, 3, 4, 5, 4, 3], 0.5, side=0.3)
    song.bassline(everything, 0, 0.42, [(0, 1.7, 0), (2.5, 0.45, 0), (3, 0.9, 7)])
    song.drums(0, 24, 0.4, k='X.........x.....', h='..x...x...x...x.')
    song.drums(0, 24, 0.26, s='....X.......X...')
    return song.save('bank', 0.08)


def dex():
    """Pokédex: curiosidade de pesquisador, com cordas beliscadas e sininhos."""
    song = Song(120, 32)
    look = ['Cmaj7', 'D', 'Bm7', 'Em7', 'Cmaj7', 'D', 'G', 'G']
    note = ['Am7', 'Bm7', 'Cmaj7', 'D', 'Am7', 'Bm7', 'Cmaj7', 'D']
    theme = ['E5:.5 G5:.5 B5:1 -:.5 A5:.5 G5:1', 'F#5:.5 A5:.5 D6:1 -:.5 A5:.5 F#5:1', 'B5:.5 F#5:.5 D5:1 -:.5 F#5:.5 B5:1', 'G5:.5 B5:.5 E5:2 -:1',
             'E5:.5 G5:.5 C6:1 -:.5 B5:.5 G5:1', 'A5:.5 D6:.5 F#5:1 -:.5 A5:.5 D6:1', 'B5:.5 G5:.5 D5:1 G5:1 A5:1', 'B5:2 -:2']
    second = ['A5:2 E5:1 G5:1', 'F#5:3 D5:1', 'G5:2 E5:1 C6:1', 'B5:1 A5:3', 'C6:2 A5:1 E5:1', 'D6:2 B5:1 F#5:1', 'E6:1.5 D6:.5 C6:1 G5:1', 'A5:2 D6:2']
    everything = look + look + note + look
    song.melody(pluck, theme, 0, 0.5)
    song.melody(pluck, theme, 8, 0.5)
    song.melody(bell, theme, 8, 0.15, side=0.4, up=12, echo=0.5)
    song.melody(flute, second, 16, 0.32, echo=0.4)
    song.melody(pluck, theme, 24, 0.5)
    song.melody(flute, ['G4:4', 'F#4:4', 'D4:4', 'E4:4', 'G4:4', 'A4:4', 'B4:4', 'D5:4'], 24, 0.16, side=-0.3, echo=0.5)
    song.chords(pad, everything, 0, 0.2)
    song.runs(marimba, everything, 0, 0.2, [0, None, 2, 1, None, 3, 2, None, 0, None, 2, 1, None, 3, 4, 2], 0.25, side=-0.3)
    song.runs(harp, note, 16, 0.14, [2, 3, 4, 5, 4, 3, 2, 1], 0.5, side=0.3)
    song.bassline(everything, 0, 0.4, [(0, 0.7, 0), (1.5, 0.45, 0), (2, 0.7, 7), (3, 0.45, 12), (3.5, 0.45, 7)])
    song.drums(0, 32, 0.34, k='X.....x.x.......', h='..x...x...x...x.')
    song.drums(8, 24, 0.2, s='....x.......x...', x='x.x.x.x.x.x.x.x.')
    return song.save('pokedex', 0.08)


if __name__ == '__main__':
    songs = {'abertura': opening, 'start': start, 'jogos': games, 'bank': bank, 'pokedex': dex}
    wanted = sys.argv[1:] or list(songs)
    with ProcessPoolExecutor() as pool:
        for done in [pool.submit(songs[name]) for name in wanted]:
            print(done.result())
