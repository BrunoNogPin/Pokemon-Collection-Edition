import type { Look, Tone } from './theme';
import type { TradeAnswer, TradeNotice, TradeView } from './trade';
import type { AppSettings, Language, PadLayout } from './settings';

export interface EngineInfo {
  id: string;
  name: string;
  version: string;
  license: string;
  sizeMb: number;
  source: string;
  installed: boolean;
}

export interface LauncherError { code?: string; message: string; engineId?: string; engine?: string; sizeMb?: number; version?: string }
export type Result = { ok: true; engine?: string; resumed?: boolean } | { ok: false; error: LauncherError };

export interface PokemonInfo {
  index: number; species: number; name: string; nickname: string; level: number;
  shiny: boolean; egg: boolean; item: string | null; trainer: string;
  /** Número da forma no jogo, ou "f" quando a fêmea tem outro desenho. */
  form?: string | null;
  // Só na leitura das caixas
  nature?: string | null; ability?: string | null; moves?: MoveSlot[] | null; gender?: number; types?: number[] | null;
  // Só na equipe do Companion
  hp?: number | null; maxHp?: number | null; status?: string | null;
  sheet?: MonSheetData | null;
}
export interface MoveSlot { name: string; type: number; pp: number; maxPp: number; id: number }
/** Resto da ficha, na leitura das caixas e do Companion. */
export interface MonSheetData {
  /** PS, Ataque, Defesa, Atq. Esp., Def. Esp. e Velocidade; na 1ª geração são cinco, com um só Especial. */
  stats: number[];
  /** Atributo que a natureza aumenta e o que ela reduz. */
  up: number | null; down: number | null;
  /** expNext é 0 no nível máximo. */
  exp: number; expLevel: number; expNext: number;
  trainerId: string; abilityId: number; ball: string | null;
  metDate: string | null; metPlace: string | null; metLevel: number; hatched: boolean;
  /** Frase de personalidade; o texto não existe em português na biblioteca. */
  trait: number | null; traitText: string | null;
  /** Geração em que ele está guardado. Ivs e evs seguem a ordem de stats; evKind é o nome do esforço no jogo (EV, AV ou EL). */
  format: number; ivs: number[]; ivMax: number; evs: number[]; evKind: string;
  /** Jogo em que foi encontrado; language é o código da franquia (1 japonês, 2 inglês…). hiddenPower e tera são tipos. */
  game: string | null; language: number; friendship: number | null; hiddenPower: number | null; tera: number | null;
  ribbons: number; event: boolean; alpha: boolean;
}
/** Painel do menu de pausa. live: lido do jogo aberto; senão, do último save. */
export interface CompanionData {
  live: boolean; playing: boolean; trainer: string; money: number; maxMoney?: number; badges: number | null; location: string | null;
  party: PokemonInfo[]; bag: { type: string; items: BagItem[] }[]; boxes: PokemonBox[];
  caught: number[]; seen: number[];
}
/** id só vem com os cheats permitidos, nos itens que podem mudar; a lista traz também os que faltam, com 0. */
export interface BagItem { name: string; count: number; id: number; max: number }
export interface WantedItem { type: string; id: number; count: number }
export type GiveResult = { ok: true; changed: number; full: number } | { ok: false; error: string };
/** named: caixa do launcher que ganhou nome; as outras só têm o número. */
export interface PokemonBox { name: string; size: number; mons: PokemonInfo[]; named?: boolean }
export interface TrainerCard {
  generation: number; trainer: string; trainerId: string; playTime: string; money: number;
  /** Alola em diante não tem insígnias legíveis. */
  badges: number | null;
  caught: number; seen: number; party: PokemonInfo[]; stored: number; currentBox: number;
  /** Última entrada do Hall da Fama; equipe vazia quando o save só informa a vitória. note: de onde a equipe veio quando o save não a guarda inteira. */
  champion?: { wins: number | null; team: PokemonInfo[]; story?: boolean; note?: 'today' | 'ribbon' | null } | null;
}
/** No lugar do id de um jogo: as caixas do próprio launcher. */
export const LAUNCHER_BOXES = 'launcher';
/** nameMax: letras que cabem no nome de uma caixa; 0 se o jogo não deixa mudar. */
export interface SavedBoxes { party?: PokemonInfo[]; boxes: PokemonBox[]; nameMax?: number; money?: number; maxMoney?: number }
export interface MoveWarning { code: string; detail: string | null; pokemon?: string | null }
/** Caixa -1 é a equipe. Vários de uma vez saem sempre do mesmo jogo. */
export interface MoveRequest {
  paths: AppSettings['paths'];
  language: Language;
  from: { gameId: string; slots: { box: number; index: number; species: number }[] };
  /** index -1: a primeira vaga. Num lugar ocupado do mesmo jogo, os dois trocam. */
  to: { gameId: string; box: number; index: number };
  /** Sem isto, uma troca que muda o Pokémon volta com asking e nada é gravado. */
  confirmed: boolean;
  /** Trapaça: o original fica onde está. */
  copy?: boolean;
}
export type BoxOrder = 'number' | 'name' | 'met';
/** Mudanças nas caixas de um jogo ou do launcher. No sort, box -1 são todas. */
export type BoxesRequest = { paths: AppSettings['paths']; language: Language; gameId: string } & (
  | { kind: 'rename'; box: number; name: string } | { kind: 'sort'; box: number; by: BoxOrder }
  | { kind: 'release'; slots: { box: number; index: number; species: number }[] } | { kind: 'money'; money: number });
export type SaveResult = {
  ok: true; replaced?: boolean;
  placed?: { name: string; box: number; index: number }[]; swapped?: string | null; adapted?: boolean; warnings?: MoveWarning[]; asking?: boolean;
  /** Caixas já atualizadas, por gameId. */
  boxes?: Record<string, SavedBoxes>;
} | { ok: false; error: string; detail?: string | null; games?: string[] };
/** Uma mudança no editor. index: qual atributo ou golpe. */
export interface MonChange { op: string; value?: number; index?: number; text?: string }
/** Rascunho do editor: nada foi gravado. fields: o que dá para mudar neste jogo; problems: o que ele estranharia. */
export interface EditedPokemon {
  draft: string; mon: PokemonInfo; fields: string[]; form: number; formName: string | null; nicknamed: boolean;
  nature: number; item: number; ball: number; evMax: number; evTotal: number; nameMax: number; legal: boolean; problems: string[];
}
export interface MonChoice { id: number; name: string; types: number[] | null; note: string | null; ok: boolean; up: number | null; down: number | null }
/** species 0: casa vazia. madeFor: nas caixas do launcher, o jogo de um Pokémon novo. */
export interface EditRequest { paths: AppSettings['paths']; language: Language; gameId: string; box: number; index: number; species: number; madeFor?: string; draft?: string }
type Answer<T> = ({ ok: true } & T) | { ok: false; error: string; detail?: string | null };
export interface SaveRequest { paths: AppSettings['paths']; language: Language; gameId: string }

export interface DexEvolution { species: number; name: string; method: string; level: number; item: string | null }
export interface DexEntry {
  version: string; species: number; name: string; types: number[]; stats: number[];
  evolutions: DexEvolution[]; from: DexEvolution | null;
  places: { location: string; min: number; max: number; method: string }[];
  moves: { level: number; move: string }[];
  forms?: DexForm[] | null;
}
/** Uma forma e os jogos em que ela existe. */
export interface DexForm { form: number; name: string; types: number[]; stats: number[]; height: number; weight: number; games: string[] }
export interface DexOverview {
  /** Tipos, altura (cm), peso (100 g) e atributos atuais. */
  species: { species: number; name: string; types: number[]; height: number; weight: number; stats?: number[] }[];
  registered: number[]; caught: Record<string, number[]>; seen: Record<string, number[]>;
  /** Por geração, só quem tinha outros tipos nela. */
  oldTypes: Record<string, Record<string, number[]>>;
  /** Só quem tem mais de uma. */
  forms?: Record<string, DexForm[]>;
}

export interface PrepareProgress { gameId: string; percent?: number; done?: boolean; error?: boolean; version?: string }

/** API exposta pelo preload; não existe quando a interface roda no navegador. */
export interface LauncherBridge {
  listMusic: () => Promise<string[]>;
  readMusic: (name: string) => Promise<Uint8Array<ArrayBuffer> | null>;
  openMusicFolder: () => Promise<boolean>;
  toggleFullscreen: () => Promise<boolean>;
  /** A tela cheia mudou, no launcher ou dentro de um jogo. */
  onFullscreen: (listener: (value: boolean) => void) => () => void;
  /** Fecha o launcher. */
  quit: () => Promise<void>;
  /** O que mostrar no Discord; null não mostra nada. */
  presence: (activity: { id: string; details: string; state: string; since: number | null } | null) => Promise<void>;
  applyWindow: (graphics: AppSettings['graphics']) => Promise<boolean>;
  chooseRom: (request: { gameId: string; paths: AppSettings['paths'] }) => Promise<{ file: string } | { error: string; version?: string } | null>;
  chooseFolder: () => Promise<string | null>;
  chooseProgram: () => Promise<string | null>;
  openRomsFolder: () => Promise<boolean>;
  openSavesFolder: (paths: AppSettings['paths']) => Promise<boolean>;
  trainers: (request: Omit<SaveRequest, 'gameId'>) => Promise<Record<string, TrainerCard>>;
  boxes: (request: SaveRequest) => Promise<SavedBoxes | null>;
  movePokemon: (request: MoveRequest) => Promise<SaveResult>;
  editPokemon: (request: EditRequest & { changes: MonChange[] }) => Promise<Answer<EditedPokemon>>;
  pokemonChoices: (request: EditRequest & { kind: string }) => Promise<Answer<{ choices: MonChoice[] }>>;
  editBoxes: (request: BoxesRequest) => Promise<SaveResult>;
  keepPokemon: (request: EditRequest) => Promise<SaveResult>;
  /** Trocas pela internet; a ligação é criada no primeiro pedido e só existe se a pessoa a ligou. */
  trade?: (request: Omit<SaveRequest, 'gameId'> & { action: string; options?: object }) => Promise<TradeAnswer>;
  onTrade?: (listener: (event: { kind: 'view'; value: TradeView } | { kind: 'boxes' } | { kind: 'notice'; value: TradeNotice }) => void) => () => void;
  dex: (request: Omit<SaveRequest, 'gameId'>) => Promise<DexOverview | null>;
  /** Ficha de um Pokémon em cada jogo pedido, por gameId. */
  guide: (request: { language: Language; gameIds: string[]; species: number }) => Promise<Record<string, DexEntry> | null>;
  /** null: o usuário cancelou a escolha do arquivo. */
  importSave: (request: SaveRequest) => Promise<SaveResult | null>;
  /** wideGameBoy: há um jogo de Game Boy que abre em tela larga. unprepared: jogos em que falta instalar o motor ou o preparo único. folders: onde o launcher lê os jogos e os saves. */
  library: (paths: AppSettings['paths']) => Promise<{ engines: EngineInfo[]; roms: Record<string, string>; wideGameBoy?: boolean; unprepared?: string[]; folders?: { roms: string; saves: string } }>;
  installEngine: (engineId: string) => Promise<Result>;
  launchGame: (request: { gameId: string; paths: AppSettings['paths']; language: Language; padLayout: PadLayout; pad: boolean; uiSize: number; look: Look; tone: Tone; fullscreen: boolean; quickResume: boolean; wideGameBoy: boolean; cheats: boolean; fresh: boolean }) => Promise<Result>;
  /** Jogos que voltariam de onde pararam. */
  resumable: (paths: AppSettings['paths']) => Promise<string[]>;
  /** Monta um jogo de 3DS (só na primeira vez); false se já há outro sendo montado. */
  prepareGame: (request: Omit<SaveRequest, 'language'> & { padLayout: PadLayout; notice: { done: string; failed: string } }) => Promise<boolean>;
  onPrepareProgress: (listener: (progress: PrepareProgress) => void) => () => void;
  /** Fecharam a janela com um jogo em preparo: a tela pergunta antes. */
  onAskLeave: (listener: () => void) => () => void;
  onGameClosed: (listener: (info: { engine: string; code: number | null }) => void) => () => void;
}

declare global {
  interface Window { launcher?: LauncherBridge }
}
