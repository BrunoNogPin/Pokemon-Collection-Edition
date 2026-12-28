import type { CSSProperties } from 'react';

/** Cores de cada jogo: [painel, item escolhido, seta]. O texto do escolhido é sempre escuro. */
export const THEMES: Record<string, readonly [panel: string, pick: string, cursor: string]> = {
  launcher: ['#0f2826', '#f2c14e', '#f4f1e8'],
  red: ['#4a1512', '#ff8a78', '#ffd75e'], green: ['#12381d', '#86d492', '#ffd75e'], blue: ['#10294f', '#7db8f5', '#ffd75e'],
  yellow: ['#43340a', '#ffd34d', '#ff8a5c'],
  gold: ['#40300e', '#f3c355', '#ff9d6b'], silver: ['#232c3b', '#c3d3ea', '#8fb6ff'], crystal: ['#0d3640', '#76dbe4', '#e3a8ff'],
  ruby: ['#4a1313', '#ff7f72', '#ffd166'], sapphire: ['#12235a', '#82a6ff', '#ffd166'], emerald: ['#0b3a2d', '#4bd6a0', '#ffd548'],
  firered: ['#43190f', '#ff9a5c', '#ffe07a'], leafgreen: ['#1b3a16', '#9ada86', '#ffe07a'],
  diamond: ['#14304d', '#9ccdf7', '#f5b6d6'], pearl: ['#44233d', '#f3b5e0', '#9ccdf7'], platinum: ['#2a2a2e', '#d3d0c2', '#ff7a68'],
  heartgold: ['#42300c', '#f6c35a', '#ff8d5c'], soulsilver: ['#212c3e', '#bfd2ee', '#7fa8ff'],
  black: ['#191b20', '#e4ebe9', '#ff7038'], white: ['#2b3442', '#f7f9fc', '#55b4ff'],
  black2: ['#0f2833', '#8fd6f2', '#ff9a5a'], white2: ['#3d1f12', '#ffb78c', '#ffffff'],
  x: ['#0f2c4d', '#7fc8f5', '#f5d76a'], y: ['#47141f', '#ff8b96', '#b0c4ff'],
  'omega-ruby': ['#4d1010', '#ff7a66', '#ffd166'], 'alpha-sapphire': ['#0f2360', '#7fa6ff', '#ffd166'],
  sun: ['#45290a', '#ffb84d', '#fff0b0'], moon: ['#2a1c4d', '#bfa4f7', '#9fe0ff'],
  'ultra-sun': ['#4a2106', '#ffa64a', '#fff0b0'], 'ultra-moon': ['#251649', '#b89cff', '#8fe3ff'],
  'lets-go-pikachu': ['#43340a', '#ffd84d', '#ff7a5c'], 'lets-go-eevee': ['#3b2715', '#e6bd8a', '#ffe9c4'],
  sword: ['#0d2f42', '#6fcff0', '#ff8fb0'], shield: ['#451530', '#f58fb3', '#7fd8ff'],
  'brilliant-diamond': ['#123052', '#a3d3ff', '#f5b6d6'], 'shining-pearl': ['#4a2340', '#ffbde6', '#a3d3ff'],
  'legends-arceus': ['#26331a', '#c7e0a8', '#f5d98a'],
  scarlet: ['#4a1712', '#ff8a6b', '#ffd75e'], violet: ['#2b1b52', '#bfa3ff', '#6fe6f0'],
  'legends-za': ['#0d3a34', '#7fe0c2', '#ffd75e'],
};

/** Famílias de telas (skins.css): o desenho dos painéis de cada geração. */
export const SKINS = {
  gb: ['red', 'green', 'blue'],
  gbc: ['yellow', 'gold', 'silver', 'crystal'],
  gba: ['ruby', 'sapphire', 'emerald', 'firered', 'leafgreen'],
  ds4: ['diamond', 'pearl', 'platinum', 'heartgold', 'soulsilver'],
  ds5: ['black', 'white', 'black2', 'white2'],
  ctr6: ['x', 'y', 'omega-ruby', 'alpha-sapphire'],
  gen7: ['sun', 'moon', 'ultra-sun', 'ultra-moon'],
  letsgo: ['lets-go-pikachu', 'lets-go-eevee'],
  gen8: ['sword', 'shield'],
  bdsp: ['brilliant-diamond', 'shining-pearl'],
  arceus: ['legends-arceus'],
  gen9: ['scarlet', 'violet'],
  za: ['legends-za'],
} as const satisfies Record<string, readonly string[]>;
export type Skin = keyof typeof SKINS;
const isSkin = (value: unknown): value is Skin => typeof value === 'string' && Object.hasOwn(SKINS, value);
/** Tema escolhido: o que muda com o jogo, o clássico do launcher ou o desenho de uma geração, com as cores de cada jogo. */
export type Look = 'dynamic' | 'classic' | Skin;
export const LOOKS: readonly Look[] = ['dynamic', 'classic', ...Object.keys(SKINS) as Skin[]];
export const isLook = (value: unknown): value is Look => value === 'dynamic' || value === 'classic' || isSkin(value);

export type Tone = 'light' | 'dark';
/** Temas que nasceram escuros, de antes de existir a escolha. */
export const wasDark = (look: Look) => ['classic', 'ds5', 'gen9', 'za'].includes(look);
export const skinOf = (gameId = 'launcher') => (Object.keys(SKINS) as Skin[]).find(skin => (SKINS[skin] as readonly string[]).includes(gameId)) ?? 'home';

/** Quase brancos no escolhido: somem no painel claro, e lá usam a cor da seta. */
const PALE = ['black', 'white'];

let current: Look = 'dynamic';
let currentTone: Tone = 'light';

/** Cores e desenho de um jogo, para o elemento que envolve a tela dele; sem jogo, os do launcher. */
export function themed(gameId = 'launcher', look = current) {
  const [panel, pick, cursor] = THEMES[gameId] ?? THEMES.launcher;
  // O Clássico escuro é o de ui.css, sem desenho próprio; o claro é um tema como os outros.
  const skin = isSkin(look) ? look : look === 'classic' ? 'classic' : skinOf(gameId);
  return { style: { '--panel': panel, '--pick': currentTone === 'light' && PALE.includes(gameId) ? cursor : pick, '--cursor': cursor } as CSSProperties, 'data-skin': skin, 'data-tone': currentTone };
}

/** Tema da página toda; vale para o que for desenhado depois. */
export function applyLook(look: Look = 'dynamic', tone: Tone = 'light') {
  current = look;
  currentTone = tone;
  document.documentElement.dataset.look = look === 'classic' && tone === 'dark' ? 'classic' : 'games';
}

/** Nomes dos temas fixos, iguais em todos os idiomas. */
export const SKIN_NAMES: Record<Skin, string> = {
  gb: 'Game Boy', gbc: 'Game Boy Color', gba: 'Game Boy Advance', ds4: 'Sinnoh · Johto', ds5: 'Unova', ctr6: 'Kalos · Hoenn (3DS)', gen7: 'Alola',
  letsgo: 'Let’s Go', gen8: 'Galar', bdsp: 'Brilliant Diamond · Shining Pearl', arceus: 'Legends: Arceus', gen9: 'Paldea', za: 'Legends: Z-A',
};
