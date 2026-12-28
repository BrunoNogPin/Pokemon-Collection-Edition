import type { PadSnapshot } from './input';

const DEAD = 0.25;
const SPEED = 1.2; // alturas de tela por segundo com o analógico no fim do curso, ao começar
const GROWTH = 1.6; // quanto a velocidade cresce a cada segundo sem soltar
const FASTEST = 6;
const FOLLOW_MS = 50;

/** Quanto rolar, em pixels, com o analógico direito nesta posição. held: há quantos ms ele está para o mesmo lado. */
export function stickScroll(pads: readonly PadSnapshot[], height: number, elapsed: number, held = 0): number {
  // Inclinado mais para o lado do que para cima ou para baixo não rola.
  const tilt = pads.filter(pad => Math.abs(pad.axes[3] ?? 0) >= Math.abs(pad.axes[2] ?? 0)).map(pad => pad.axes[3] ?? 0).find(value => Math.abs(value) > DEAD);
  if (tilt === undefined) return 0;
  const speed = SPEED * Math.min(FASTEST, 1 + GROWTH * held / 1000);
  return Math.sign(tilt) * ((Math.abs(tilt) - DEAD) / (1 - DEAD)) ** 2 * speed * height * elapsed / 1000;
}

const scrolls = (element: Element) => element.scrollHeight > element.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(element).overflowY);

/** A lista que a roda do mouse moveria: a do item escolhido ou, se ela couber inteira, a maior da tela da frente. */
function target(): Element | null {
  const front = [...document.querySelectorAll('[role="dialog"], .menu')].at(-1) ?? document.querySelector('.editor') ?? document.querySelector('.bank-side.is-current') ?? document.body;
  // Uma ficha aberta para ler: é ela que rola.
  const reading = front.querySelector('[data-reading]');
  if (reading) return reading;
  for (let element = [...front.querySelectorAll('.is-active')].at(-1)?.parentElement; element && element !== document.body; element = element.parentElement) if (scrolls(element)) return element;
  const area = (element: Element) => element.clientWidth * element.clientHeight;
  return [...front.querySelectorAll('*')].filter(element => element.clientHeight > 0 && scrolls(element)).sort((one, other) => area(other) - area(one))[0] ?? null;
}

/** Evento que o item recebe quando a seleção deve passar para ele. */
export const FOLLOW = 'follow';
export const ITEMS = '.row, .slot, .card, .editor-field, .editor-stat, [role="option"]';

interface Box { top: number; bottom: number; left: number; right: number }
const middle = ({ top, bottom, left, right }: Box) => ({ x: (left + right) / 2, y: (top + bottom) / 2 });

/** Entre os que estão inteiros à vista, o mais perto da altura pedida e, na mesma linha, da mesma coluna. -1 se nenhum. */
export function nearest(boxes: readonly Box[], view: Box, x: number, y: number): number {
  let [best, score] = [-1, Infinity];
  boxes.forEach((box, index) => {
    if (box.bottom <= box.top || box.top < view.top - 1 || box.bottom > view.bottom + 1) return;
    const at = middle(box);
    const distance = Math.round(Math.abs(at.y - y)) * 10000 + Math.abs(at.x - x);
    if (distance < score) [best, score] = [index, distance];
  });
  return best;
}

let scrolling = false;
/** Deixa o escolhido à vista. Com o analógico rolando, é a seleção que segue a lista, e não o contrário. */
export function reveal(element: Element | null | undefined) {
  if (!scrolling) element?.scrollIntoView({ block: 'nearest' });
}

/** Rola a lista em uso com o analógico direito, levando a seleção junto. Chamada a cada quadro. */
export function createStickScroller() {
  let list: Element | null = null;
  let before = 0;
  let started = 0;
  let side = 0;
  let followed = 0;
  /** Onde a seleção estava na tela ao começar: é ali que ela continua. null se ela está fora desta lista. */
  let anchor: { x: number; y: number } | null = null;

  const follow = () => {
    if (!list || !anchor) return;
    const items = [...list.querySelectorAll(ITEMS)];
    const { x, y } = list.getBoundingClientRect();
    const index = nearest(items.map(item => item.getBoundingClientRect()), list.getBoundingClientRect(), x + anchor.x, y + anchor.y);
    if (index >= 0 && !items[index].classList.contains('is-active')) items[index].dispatchEvent(new CustomEvent(FOLLOW, { bubbles: true }));
  };

  return (pads: readonly PadSnapshot[], now: number) => {
    const elapsed = Math.min(50, now - before);
    before = now;
    const amount = stickScroll(pads, window.innerHeight, elapsed, now - started);
    if (!amount) {
      if (list) follow();
      [list, side, scrolling, started] = [null, 0, false, now];
      return false;
    }
    if (Math.sign(amount) !== side) [side, started] = [Math.sign(amount), now];
    if (!list) {
      list = target();
      const active = list && [...list.querySelectorAll('.is-active')].at(-1);
      anchor = null;
      if (list && active?.matches(ITEMS)) {
        const view = list.getBoundingClientRect();
        const at = middle(active.getBoundingClientRect());
        anchor = { x: at.x - view.left, y: Math.min(view.height, Math.max(0, at.y - view.top)) };
      }
    }
    if (!list) return true;
    scrolling = true;
    // O navegador guarda a posição em frações de pixel; behavior evita a animação do CSS a cada quadro.
    list.scrollBy({ top: amount, behavior: 'instant' });
    // No fim da lista, quem anda é a seleção, até o primeiro ou o último.
    const ended = amount > 0 ? list.scrollTop + list.clientHeight >= list.scrollHeight - 1 : list.scrollTop <= 1;
    if (anchor && ended) anchor.y = Math.min(list.clientHeight, Math.max(0, anchor.y + amount));
    if (now - followed >= FOLLOW_MS) { followed = now; follow(); }
    return true;
  };
}
