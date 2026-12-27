import type { EditedPokemon, MonChange } from './bridge';

/** Páginas do editor, na ordem das abas. */
export const PAGES = ['quick', 'general', 'stats', 'moves', 'more'] as const;
export type EditorPage = (typeof PAGES)[number];

/** Mudanças prontas da aba Rápido. */
export const QUICK = ['level', 'talent', 'training', 'nature', 'shiny', 'moves', 'heal', 'friendship'] as const;
export type Quick = (typeof QUICK)[number];
export const TRAININGS = ['physical', 'special', 'defense', 'guard', 'even'] as const;
export type Training = (typeof TRAININGS)[number];

/** Só há tipos de treino onde a soma tem limite; nos outros jogos, treinar é encher tudo. */
export const splitsTraining = ({ evTotal }: EditedPokemon) => evTotal === 510;

/** O que cada jogo tem: as mudanças prontas que fazem sentido nele. */
export function quickFor({ fields }: EditedPokemon): Quick[] {
  const needs: Partial<Record<Quick, string>> = { nature: 'nature', shiny: 'shiny', friendship: 'friendship' };
  return QUICK.filter(id => !needs[id] || fields.includes(needs[id]!));
}

/** Já está assim? As que não dá para saber pela ficha nunca aparecem prontas. */
export function quickDone(id: Quick, { mon }: EditedPokemon): boolean {
  const { sheet } = mon;
  if (id === 'level') return mon.level === 100;
  if (id === 'talent') return !!sheet && sheet.ivs.every(value => value === sheet.ivMax);
  if (id === 'shiny') return mon.shiny;
  return id === 'friendship' && sheet?.friendship === 255;
}

/** Ordem em que valem juntas: os golpes dependem do nível, e a cura vem por último. */
const ORDER: Quick[] = ['level', 'talent', 'training', 'nature', 'shiny', 'friendship', 'moves', 'heal'];
export function quickChanges(marks: readonly Quick[], training: Training): MonChange[] {
  const changes: Record<Quick, MonChange> = {
    level: { op: 'level', value: 100 }, talent: { op: 'ivs', value: 31 }, training: { op: 'train', text: training }, nature: { op: 'bestNature' },
    shiny: { op: 'shiny', value: 1 }, moves: { op: 'levelMoves' }, heal: { op: 'heal' }, friendship: { op: 'friendship', value: 255 },
  };
  return ORDER.filter(id => marks.includes(id)).map(id => changes[id]);
}

/** Contas do próprio jogo até a 2ª geração: o IV de vida sai dos outros, e os dois especiais são um só. */
export const fixedStat = (format: number, index: number, side: 0 | 1) => (format < 3 && side === 0 && index === 0) || (format === 2 && index === 4);

/** Quanto as setas mudam o treino de cada vez, em cada tipo de jogo. */
export const trainingStep = (max: number) => (max > 1000 ? 4096 : max === 200 ? 10 : max > 200 ? 4 : 1);

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

// Partes que o jogo estranharia, juntas pelo que a pessoa reconhece na tela.
const GROUPS: Record<string, string> = {
  CurrentMove: 'moves', RelearnMove: 'moves', Shiny: 'shiny', PID: 'mix', EC: 'mix', Nature: 'mix', Gender: 'gender', EVs: 'training', AVs: 'training', GVs: 'training', Training: 'training',
  IVs: 'talent', Level: 'level', Ball: 'ball', Form: 'form', Ability: 'ability', HeldItem: 'item', Nickname: 'names', Trainer: 'names', Language: 'names', TrashBytes: 'names',
  Encounter: 'origin', Evolution: 'origin', GameOrigin: 'origin', Geography: 'origin', Memory: 'origin', Handler: 'origin', Egg: 'origin', Fateful: 'origin',
};
export const problemGroups = (problems: readonly string[]) => [...new Set(problems.map(problem => GROUPS[problem] ?? 'other'))];

// Letras do apelido no controle: para cima e para baixo trocam a da casa escolhida.
export const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 -.!?\''];
/** Troca a letra de uma casa; numa casa nova, começa em A (ou a, depois da primeira). */
export function turnLetter(text: string, place: number, step: number): string {
  const letters = [...text];
  const now = LETTERS.indexOf(letters[place]);
  letters[place] = now < 0 ? LETTERS[place === 0 ? 0 : 26] : LETTERS[(now + step + LETTERS.length) % LETTERS.length];
  return letters.join('');
}
