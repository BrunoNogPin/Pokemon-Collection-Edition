import { useEffect, useImperativeHandle, useState, type Ref } from 'react';
import { useI18n } from '../domain/i18n';
import { nextStarterIndex, STARTER_ROTATION_MS, starterTrainers } from '../domain/trainers';

export type IntroStep = 'developer' | 'anniversary' | 'disclaimer';
const nextStep: Record<IntroStep, IntroStep | 'start'> = {
  developer: 'anniversary',
  anniversary: 'disclaimer',
  disclaimer: 'start',
};

export interface IntroHandle { next: () => void }

export function IntroScreens({
  ref,
  initial,
  reducedMotion,
  onFinish,
}: {
  /** Qualquer tecla, botão ou clique passa para a próxima tela. */
  ref: Ref<IntroHandle>;
  initial: IntroStep;
  reducedMotion: boolean;
  onFinish: () => void;
}) {
  const [step, setStep] = useState<IntroStep | 'start'>(initial);
  const [leaving, setLeaving] = useState(false);
  const { t } = useI18n();

  useEffect(() => {
    if (step === 'start') {
      onFinish();
      return;
    }
    setLeaving(false);
    const duration = reducedMotion ? 450 : 2600;
    const fade = window.setTimeout(() => setLeaving(true), duration);
    const timer = window.setTimeout(() => setStep(nextStep[step]), duration + (reducedMotion ? 60 : 420));
    return () => { window.clearTimeout(fade); window.clearTimeout(timer); };
  }, [step, reducedMotion, onFinish]);

  const next = () => setStep(current => (current === 'start' ? current : nextStep[current]));
  useImperativeHandle(ref, () => ({ next }));
  const asset = step === 'developer' ? 'developer.webp' : step === 'anniversary' ? 'anniversary.webp' : 'pokemon-logo.webp';
  return (
    <section className={`intro intro-${step} ${leaving ? 'is-leaving' : ''}`} aria-live="polite" data-testid="intro" onClick={next}>
      <img className="intro-asset" src={`assets/${asset}`} alt="" />
      {step === 'developer' && <p className="intro-caption">{t('presents')}</p>}
      {step === 'anniversary' && <p className="intro-caption">{t('anniversary')}</p>}
      {step === 'disclaimer' && (
        <div className="disclaimer">
          <h1>{t('fanTitle')}</h1>
          <p>{t('fanText1')}</p>
          <p>{t('fanText2')}</p>
          <p>{t('fanText3')}</p>
        </div>
      )}
    </section>
  );
}

export function StartScreen({ reducedMotion, onStart }: { reducedMotion: boolean; onStart: () => void }) {
  const [trainerIndex, setTrainerIndex] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const trainer = starterTrainers[trainerIndex] ?? starterTrainers[0];

  // Carrossel de protagonistas: a cada 5s sai pela esquerda e o próximo entra pela direita.
  useEffect(() => {
    if (reducedMotion) return;
    const timer = window.setInterval(() => {
      setLeaving(true);
      window.setTimeout(() => {
        setTrainerIndex(current => nextStarterIndex(current));
        setLeaving(false);
      }, 380);
    }, STARTER_ROTATION_MS);
    return () => window.clearInterval(timer);
  }, [reducedMotion]);

  return (
    <section className={`start ${reducedMotion ? 'no-motion' : ''}`} data-testid="start-screen">
      <img className="start-logo" src="assets/pokemon-logo.webp" alt="Pokémon" />
      <p className="start-edition">Collection Edition</p>
      <div className="start-stage">
        <img
          key={trainer.id}
          className={`start-trainer ${trainer.pixelArt ? 'is-pixel' : ''} ${leaving ? 'is-leaving' : 'is-entering'}`}
          src={trainer.art}
          alt={trainer.name}
          title={`${trainer.name} — ${trainer.games}`}
        />
      </div>
      <button className="start-button" onClick={onStart} type="button" autoFocus>
        Press Start
      </button>
      <p className="start-copy">2026 BVGLM TECHSOLUTIONS</p>
    </section>
  );
}