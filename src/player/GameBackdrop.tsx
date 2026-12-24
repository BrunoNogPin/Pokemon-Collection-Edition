import { useEffect, useRef, type RefObject } from 'react';

const REFRESH_MS = 66;

/** Preenche as laterais com o próprio jogo, ampliado e desfocado. */
export function GameBackdrop({ game, active }: { game: RefObject<HTMLCanvasElement | null>; active: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context || !active) return;
    let frame = 0;
    let last = 0;
    const draw = (now: number) => {
      frame = window.requestAnimationFrame(draw);
      if (now - last < REFRESH_MS || !game.current) return;
      last = now;
      // Poucos pixels bastam e custam quase nada; mistura com o quadro anterior para não piscar.
      context.globalAlpha = 0.35;
      context.drawImage(game.current, 0, 0, context.canvas.width, context.canvas.height);
    };
    frame = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(frame);
  }, [game, active]);
  return <canvas ref={canvas} className="game-backdrop" width={40} height={36} aria-hidden="true" />;
}
