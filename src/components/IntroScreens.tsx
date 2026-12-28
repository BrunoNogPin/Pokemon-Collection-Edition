import { useEffect, useImperativeHandle, useLayoutEffect, useState, type CSSProperties, type Ref } from 'react';
import { useI18n } from '../domain/i18n';
import { loadStarter, saveStarter } from '../domain/storage';
import { shuffleStarters, STARTER_ROTATION_MS, type StarterTrainer } from '../domain/trainers';

export type IntroStep = 'developer' | 'anniversary' | 'disclaimer';
const nextStep: Record<IntroStep, IntroStep | 'start'> = { developer: 'anniversary', anniversary: 'disclaimer', disclaimer: 'start' };
/** O aviso fica mais tempo: é o único com texto para ler. */
const STEP_MS: Record<IntroStep, number> = { developer: 3000, anniversary: 3000, disclaimer: 5200 };
const LEAVE_MS = 400;
const TURN_MS = 360;

export interface IntroHandle { next: () => void }

interface OpeningProps {
  /** Só existe nas telas antes do Start: qualquer tecla, botão ou clique passa para a próxima. */
  ref: Ref<IntroHandle>;
  screen: IntroStep | 'start';
  reducedMotion: boolean;
  onFinish: () => void;
  onStart: () => void;
}

/** A abertura inteira, do estúdio ao Press Start, sobre a região do treinador sorteado. */
export function Opening({ ref, screen, reducedMotion, onFinish, onStart }: OpeningProps) {
  const [step, setStep] = useState(screen);
  const [{ order, at, first }, setTurn] = useState(() => ({ order: shuffleStarters(loadStarter()), at: 0, first: true }));
  const [leaving, setLeaving] = useState(false);
  const trainer = order[at];
  /** O cenário de antes some enquanto o novo aparece por cima. */
  const [scenes, setScenes] = useState<StarterTrainer[]>([trainer]);
  useEffect(() => { setScenes(current => (current.at(-1) === trainer ? current : [...current.slice(-1), trainer])); }, [trainer]);

  // Antes de a tela aparecer: um Enter apertado nesse instante já é da tela de Start.
  useLayoutEffect(() => { if (step === 'start' && screen !== 'start') onFinish(); }, [step, screen, onFinish]);
  useEffect(() => { if (step === 'start') saveStarter(trainer.id); }, [step, trainer]);

  // A cada 5 s sai pela esquerda e o próximo entra pela direita, com a região dele.
  useEffect(() => {
    if (step !== 'start') return;
    const upcoming = order[at + 1];
    if (upcoming) for (const file of [upcoming.art, upcoming.scene]) new Image().src = file;
    const leave = window.setTimeout(() => setLeaving(true), STARTER_ROTATION_MS);
    const turn = window.setTimeout(() => {
      setLeaving(false);
      setTurn(upcoming ? { order, at: at + 1, first: false } : { order: shuffleStarters(trainer.id), at: 0, first: false });
    }, STARTER_ROTATION_MS + (reducedMotion ? 0 : TURN_MS));
    return () => { window.clearTimeout(leave); window.clearTimeout(turn); };
  }, [step, order, at, reducedMotion]);

  return (
    <div className={`opening ${reducedMotion ? 'is-still' : ''}`} data-step={step}>
      {scenes.map(entry => <img key={entry.id} className={`opening-scene ${entry === trainer ? '' : 'is-old'}`} src={entry.scene} alt="" />)}
      <div className="opening-veil" />
      {step === 'start'
        ? <StartScreen trainer={trainer} first={first} leaving={leaving} onStart={onStart} />
        : <IntroCard key={step} ref={ref} step={step} reducedMotion={reducedMotion} onNext={() => setStep(nextStep[step])} />}
    </div>
  );
}

function IntroCard({ ref, step, reducedMotion, onNext }: { ref: Ref<IntroHandle>; step: IntroStep; reducedMotion: boolean; onNext: () => void }) {
  const { t } = useI18n();
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const duration = reducedMotion ? 450 : STEP_MS[step];
    const fade = window.setTimeout(() => setLeaving(true), duration);
    const timer = window.setTimeout(onNext, duration + (reducedMotion ? 60 : LEAVE_MS));
    return () => { window.clearTimeout(fade); window.clearTimeout(timer); };
  }, []);
  useImperativeHandle(ref, () => ({ next: onNext }));
  return (
    <section className={`intro intro-${step} ${leaving ? 'is-leaving' : ''}`} aria-live="polite" data-testid="intro" onClick={onNext}>
      {step === 'disclaimer' ? (
        <div className="disclaimer">
          <h1>{t('fanTitle')}</h1>
          <p>{t('fanText1')}</p>
          <p>{t('fanText2')}</p>
          <p>{t('fanText3')}</p>
        </div>
      ) : (
        <>
          <img className="intro-mark" src={`assets/${step}.webp`} alt="" />
          <p className="intro-caption">{t(step === 'developer' ? 'presents' : 'anniversary')}</p>
          <i className="intro-line" />
        </>
      )}
      <p className="intro-skip"><kbd>{t('anyKey')}</kbd>{t('skip')}</p>
    </section>
  );
}

function StartScreen({ trainer, first, leaving, onStart }: { trainer: StarterTrainer; first: boolean; leaving: boolean; onStart: () => void }) {
  return (
    <section className="start" data-testid="start-screen">
      <img className="start-logo" src="assets/pokemon-logo.webp" alt="Pokémon" />
      <p className="start-edition">Collection Edition</p>
      <i className="start-floor" />
      <div key={trainer.id} className={`start-trainer ${first ? 'is-first' : ''} ${leaving ? 'is-leaving' : ''}`} style={{ '--tall': trainer.height } as CSSProperties}>
        <img className={trainer.pixelArt ? 'is-pixel' : ''} src={trainer.art} alt={trainer.name} title={`${trainer.name} — ${trainer.games}`} />
      </div>
      <button className="start-button" onClick={onStart} type="button" autoFocus>Press Start</button>
      <p className="start-copy">2026 BVGLM TECHSOLUTIONS</p>
    </section>
  );
}
