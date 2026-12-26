/** Quanto cabe na tela, em rem: marca em <html data-fit> as faixas que o CSS usa para se rearrumar. */
const WIDTHS = { medium: 100, small: 78 };
const LOW = 60;

export function measureFit() {
  const root = document.documentElement;
  const rem = parseFloat(getComputedStyle(root).fontSize);
  const width = window.innerWidth / rem;
  root.dataset.fit = [width <= WIDTHS.medium && 'medium', width <= WIDTHS.small && 'small', window.innerHeight / rem <= LOW && 'low'].filter(Boolean).join(' ');
}
window.addEventListener('resize', measureFit);

/** Aplica o tamanho escolhido nas Configurações, em %. */
export function applyScale(size = 100) {
  document.documentElement.style.setProperty('--ui-scale', String(size / 100));
  measureFit();
}
