import { useI18n } from '../domain/i18n';
import type { Language } from '../domain/settings';

const COLORS = ['#9a9a80', '#c0392f', '#8f86e0', '#9d44a0', '#c9a64a', '#a8944a', '#92a424', '#6b5a96', '#8d8dab', '#e8743b', '#4f86e8', '#5fae49', '#d9b11e', '#e8557f', '#5bb5b5', '#6a3be0', '#5d4a3f', '#d97fa4'];
const NAMES: Record<Language, string> = {
  'pt-BR': 'Normal,Lutador,Voador,Venenoso,Terra,Pedra,Inseto,Fantasma,Aço,Fogo,Água,Planta,Elétrico,Psíquico,Gelo,Dragão,Sombrio,Fada',
  en: 'Normal,Fighting,Flying,Poison,Ground,Rock,Bug,Ghost,Steel,Fire,Water,Grass,Electric,Psychic,Ice,Dragon,Dark,Fairy',
  es: 'Normal,Lucha,Volador,Veneno,Tierra,Roca,Bicho,Fantasma,Acero,Fuego,Agua,Planta,Eléctrico,Psíquico,Hielo,Dragón,Siniestro,Hada',
  ja: 'ノーマル,かくとう,ひこう,どく,じめん,いわ,むし,ゴースト,はがね,ほのお,みず,くさ,でんき,エスパー,こおり,ドラゴン,あく,フェアリー',
};

export const typeNames = (language: Language) => NAMES[language].split(',');

export function TypeBadge({ type, note }: { type: number; note?: string }) {
  const { language } = useI18n();
  return <span className="type-badge" style={{ background: COLORS[type] }}>{typeNames(language)[type]}{note && <b>{note}</b>}</span>;
}
