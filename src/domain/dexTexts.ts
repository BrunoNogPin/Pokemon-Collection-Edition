import { useEffect, useState } from 'react';
import { catalog } from './catalog';
import type { Language } from './settings';

/** genus: categoria por espécie ("Mouse Pokémon"); texts: por espécie, cada descrição com os jogos que a usam, separados por espaço. */
interface DexTexts { genus: Record<string, string>; texts: Record<string, [games: string, text: string][]> }
export interface Flavor { games: string; text: string }

// Como texto, para o TypeScript não analisar arquivos de mais de 1 MB. Só o idioma em uso é carregado.
const FILES: Record<Language, () => Promise<DexTexts>> = {
  'pt-BR': async () => {
    const [texts, names] = await Promise.all([FILES.en(), import('../data/dex/genus-pt.json?raw')]);
    const portuguese: Record<string, string> = JSON.parse(names.default);
    return { ...texts, genus: Object.fromEntries(Object.entries(texts.genus).map(([species, name]) => [species, portuguese[name] ?? name])) };
  },
  en: async () => JSON.parse((await import('../data/dex/en.json?raw')).default),
  es: async () => JSON.parse((await import('../data/dex/es.json?raw')).default),
  ja: async () => JSON.parse((await import('../data/dex/ja.json?raw')).default),
};
const loaded = new Map<Language, Promise<DexTexts>>();

/** Categorias e descrições no idioma; null enquanto carregam. */
export function useDexTexts(language: Language): DexTexts | null {
  const [texts, setTexts] = useState<DexTexts | null>(null);
  useEffect(() => {
    let current = true;
    if (!loaded.has(language)) loaded.set(language, FILES[language]());
    loaded.get(language)!.then(next => { if (current) setTexts(next); }, error => { loaded.delete(language); console.error(error); });
    return () => { current = false; };
  }, [language]);
  return texts;
}

const games = catalog.flatMap(group => group.games);
const NEWEST = games.map(game => game.id).reverse();
const versionOf = new Map(games.map(game => [game.id, game.version]));

/** Descrições de uma espécie: primeiro as dos jogos em first, na ordem dada, e depois as outras, da mais nova para a mais antiga. */
export function flavorsOf(texts: DexTexts, species: number, first: readonly string[] = []): Flavor[] {
  const order = [...new Set([...first, ...NEWEST])];
  return (texts.texts[species] ?? [])
    .map(([list, text]) => ({ ids: list.split(' '), text }))
    .map(({ ids, text }) => ({ text, at: Math.min(...ids.map(id => order.indexOf(id))), games: ids.map(id => versionOf.get(id) ?? id).join(' · ') }))
    .sort((a, b) => a.at - b.at)
    .map(({ games: label, text }) => ({ games: label, text }));
}
