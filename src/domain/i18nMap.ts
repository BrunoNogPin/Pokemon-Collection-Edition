import type { Language } from './settings';
import type { RegionId } from './world';

// Textos da aba Mapa: [português, inglês, espanhol, japonês].
const TABLE = {
  map: ['Mapa', 'Map', 'Mapa', 'マップ'],
  mapChampion: ['Campeão', 'Champion', 'Campeón', 'チャンピオン'],
  mapStarted: ['Jornada começada', 'Journey started', 'Viaje empezado', '冒険中'],
  mapUnvisited: ['Ainda não jogada', 'Not played yet', 'Aún sin jugar', 'まだ遊んでいない'],
  mapContinue: ['Continuar', 'Continue', 'Continuar', 'つづきから'],
  mapReady: ['Jogar', 'Play', 'Jugar', 'あそぶ'],
  mapMissing: ['Não adicionado', 'Not added', 'No añadido', '未追加'],
  mapReleaseOne: ['{count} lançamento', '{count} release', '{count} lanzamiento', '{count}作品'],
  mapReleases: ['{count} lançamentos', '{count} releases', '{count} lanzamientos', '{count}作品'],
  mapPlaces: ['Lugares vistos neste mapa: {count}/{total}', 'Places seen on this map: {count}/{total}', 'Lugares vistos en este mapa: {count}/{total}', 'このマップで見た場所：{count}/{total}'],
  mapCity: ['Cidade', 'City', 'Ciudad', '街'],
  mapFamous: ['Lugar famoso', 'Famous place', 'Lugar famoso', '名所'],
  mapSeen: ['Já visto', 'Seen', 'Ya visto', '見た'],
  mapTeam: ['Passeando: equipe de {game}', 'Out for a walk: {game} team', 'De paseo: equipo de {game}', 'おさんぽ中：{game}の手持ち'],
  hintTravel: ['Viajar', 'Travel', 'Viajar', '移動'],
  hintRegion: ['Ver a região', 'View region', 'Ver la región', '地方を見る'],
  hintPlaces: ['Lugares', 'Places', 'Lugares', '名所'],
  hintMapGames: ['Jogos', 'Games', 'Juegos', 'ゲーム'],
  hintGoGame: ['Ir para o jogo', 'Go to game', 'Ir al juego', 'ゲームへ'],
  hintWorld: ['Voltar ao mundo', 'Back to world', 'Volver al mundo', '世界へもどる'],
};

type Key = keyof typeof TABLE;
const column = (index: number) => Object.fromEntries(Object.entries(TABLE).map(([key, texts]) => [key, texts[index]])) as Record<Key, string>;
export const MAP_TEXTS = { 'pt-BR': column(0), en: column(1), es: column(2), ja: column(3) };

/** De onde cada região veio. */
export const WORLD_TEXTS: Record<Language, Record<RegionId, string>> = {
  'pt-BR': {
    kanto: 'Inspirada na região de Tóquio, Japão',
    johto: 'Inspirada em Quioto e Osaka, Japão',
    hoenn: 'Inspirada em Kyushu, Japão',
    sinnoh: 'Inspirada em Hokkaido, Japão',
    hisui: 'A Sinnoh do passado',
    unova: 'Inspirada em Nova York, Estados Unidos',
    kalos: 'Inspirada na França',
    alola: 'Inspirada no Havaí, Estados Unidos',
    galar: 'Inspirada no Reino Unido',
    paldea: 'Inspirada na Espanha e em Portugal',
  },
  en: {
    kanto: 'Inspired by the Tokyo area, Japan',
    johto: 'Inspired by Kyoto and Osaka, Japan',
    hoenn: 'Inspired by Kyushu, Japan',
    sinnoh: 'Inspired by Hokkaido, Japan',
    hisui: 'The Sinnoh of the past',
    unova: 'Inspired by New York, United States',
    kalos: 'Inspired by France',
    alola: 'Inspired by Hawaii, United States',
    galar: 'Inspired by the United Kingdom',
    paldea: 'Inspired by Spain and Portugal',
  },
  es: {
    kanto: 'Inspirada en la zona de Tokio, Japón',
    johto: 'Inspirada en Kioto y Osaka, Japón',
    hoenn: 'Inspirada en Kyushu, Japón',
    sinnoh: 'Inspirada en Hokkaido, Japón',
    hisui: 'La Sinnoh del pasado',
    unova: 'Inspirada en Nueva York, Estados Unidos',
    kalos: 'Inspirada en Francia',
    alola: 'Inspirada en Hawái, Estados Unidos',
    galar: 'Inspirada en el Reino Unido',
    paldea: 'Inspirada en España y Portugal',
  },
  ja: {
    kanto: 'モデル：関東地方（日本）',
    johto: 'モデル：京都・大阪（日本）',
    hoenn: 'モデル：九州（日本）',
    sinnoh: 'モデル：北海道（日本）',
    hisui: '遠い昔のシンオウ',
    unova: 'モデル：ニューヨーク（アメリカ）',
    kalos: 'モデル：フランス',
    alola: 'モデル：ハワイ（アメリカ）',
    galar: 'モデル：イギリス',
    paldea: 'モデル：スペイン・ポルトガル',
  },
};
