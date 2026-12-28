import type { Place } from './places';

export type LabelSide = 'below' | 'above' | 'right' | 'left' | 'none';
type Box = [x0: number, y0: number, x1: number, y1: number];

/** Largura do nome em rem: letras do japonês são quadradas. */
const widthOf = (name: string) => [...name].reduce((sum, letter) => sum + (letter > '⺀' ? 1.3 : 0.7), 1.2);
const cross = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/** De que lado do ponto cabe cada nome, sem cobrir outro ponto nem outro nome; "none" se não couber de nenhum. zoom: rem por unidade do mapa. */
export function labels(places: readonly Place[], names: readonly string[], zoom: number): LabelSide[] {
  const dots = places.map(({ x, y }): Box => [x * zoom - 1, y * zoom - 1, x * zoom + 1, y * zoom + 1]);
  const taken: Box[] = [];
  return places.map((place, index) => {
    const [x, y, width] = [place.x * zoom, place.y * zoom, widthOf(names[index])];
    const sides: [LabelSide, Box][] = [
      ['below', [x - width / 2, y + 1.1, x + width / 2, y + 2.9]],
      ['above', [x - width / 2, y - 2.9, x + width / 2, y - 1.1]],
      ['right', [x + 1.2, y - 0.9, x + 1.2 + width, y + 0.9]],
      ['left', [x - 1.2 - width, y - 0.9, x - 1.2, y + 0.9]],
    ];
    const fit = sides.find(([, box]) => !taken.some(other => cross(box, other)) && !dots.some((dot, other) => other !== index && cross(box, dot)));
    if (!fit) return 'none';
    taken.push(fit[1]);
    return fit[0];
  });
}
