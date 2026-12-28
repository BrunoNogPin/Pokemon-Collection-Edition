import forms from './formIcons.json';

const LAST_ICON = 1025;

/** Formas com desenho próprio; "f" é a fêmea. */
export const drawnForms = (species: number): string[] => (forms as Record<string, string[]>)[species] ?? [];

/** Arquivo do ícone em public/sprites, sem extensão. A forma sem desenho próprio usa o da espécie. */
export function iconName({ species, form, shiny, egg }: { species: number; form?: string | null; shiny?: boolean; egg?: boolean }): string {
  if (egg) return 'egg';
  if (species > LAST_ICON) return 'unknown';
  const drawn = form && (forms as Record<string, string[]>)[species]?.includes(form);
  return `${shiny ? 'shiny/' : ''}${species}${drawn ? `-${form}` : ''}`;
}
