import type { PadSnapshot } from './input';

const DEAD = 0.25;
const SPEED = 1.6; // alturas de tela por segundo com o analógico no fim do curso

/** Quanto rolar, em pixels, com o analógico direito nesta posição. */
export function stickScroll(pads: readonly PadSnapshot[], height: number, elapsed: number): number {
  const tilt = pads.map(pad => pad.axes[3] ?? 0).find(value => Math.abs(value) > DEAD);
  if (tilt === undefined) return 0;
  return Math.sign(tilt) * ((Math.abs(tilt) - DEAD) / (1 - DEAD)) ** 2 * SPEED * height * elapsed / 1000;
}

const scrolls = (element: Element) => element.scrollHeight > element.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(element).overflowY);

/** A lista que a roda do mouse moveria: a do item escolhido ou, se ela couber inteira, a maior da tela da frente. */
function target(): Element | null {
  const front = [...document.querySelectorAll('[role="dialog"], .menu')].at(-1) ?? document.body;
  for (let element = [...front.querySelectorAll('.is-active')].at(-1)?.parentElement; element && element !== document.body; element = element.parentElement) if (scrolls(element)) return element;
  const area = (element: Element) => element.clientWidth * element.clientHeight;
  return [...front.querySelectorAll('*')].filter(element => element.clientHeight > 0 && scrolls(element)).sort((one, other) => area(other) - area(one))[0] ?? null;
}

/** Rola a lista em uso com o analógico direito. Chamada a cada quadro. */
export function createStickScroller() {
  let list: Element | null = null;
  let before = 0;
  return (pads: readonly PadSnapshot[], now: number) => {
    const elapsed = Math.min(50, now - before);
    before = now;
    const amount = stickScroll(pads, window.innerHeight, elapsed);
    if (!amount) { list = null; return false; }
    list ??= target();
    // O navegador guarda a posição em frações de pixel; behavior evita a animação do CSS a cada quadro.
    list?.scrollBy({ top: amount, behavior: 'instant' });
    return true;
  };
}
