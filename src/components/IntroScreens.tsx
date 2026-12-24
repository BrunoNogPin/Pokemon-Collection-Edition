import { useEffect, useState } from 'react';
import { nextStarterIndex, STARTER_ROTATION_MS, starterTrainers } from '../domain/trainers';

export type IntroStep = 'developer' | 'anniversary' | 'disclaimer';
const nextStep: Record<IntroStep, IntroStep | 'start'> = {
  developer: 'anniversary',
  anniversary: 'disclaimer',
  disclaimer: 'start',
};

export function IntroScreens({
  initial,
  reducedMotion,
  onFinish,
}: {
  initial: IntroStep;
  reducedMotion: boolean;
  onFinish: (step: 'start', skipped: boolean) => void;
}) {
  const [step, setStep] = useState<IntroStep | 'start'>(initial);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (step === 'start') {
      onFinish('start', initial !== 'developer');
      return;
    }
    setLeaving(false);
    const duration = reducedMotion ? 450 : 2600;
    const timer = window.setTimeout(() => {
      setLeaving(true);
      window.setTimeout(() => setStep(nextStep[step]), reducedMotion ? 60 : 420);
    }, duration);
    return () => window.clearTimeout(timer);
  }, [step, reducedMotion, initial, onFinish]);

  const skip = () => setStep('start');
  const asset = step === 'developer' ? 'developer.png' : step === 'anniversary' ? 'anniversary.png' : 'pokemon-logo.png';
  return (
    <section className={`intro intro-${step} ${leaving ? 'is-leaving' : ''}`} aria-live="polite" data-testid="intro">
      <img className="intro-asset" src={`assets/${asset}`} alt="" />
      {step === 'developer' && <p className="intro-caption">Apresenta</p>}
      {step === 'anniversary' && <p className="intro-caption">Em comemoração aos 30 anos da franquia</p>}
      {step === 'disclaimer' && (
        <div className="disclaimer">
          <h1>Projeto de fã</h1>
          <p>Esta é uma ferramenta pessoal e não oficial, criada apenas por admiração pela franquia. Não pretende prejudicar nenhum detentor de direitos.</p>
          <p>Não há jogos, BIOS ou keys incluídos. Possua seus próprios jogos e consoles originais para utilizá-los com este launcher.</p>
          <p>Todos os direitos de Pokémon pertencem aos seus respectivos titulares.</p>
        </div>
      )}
      <button className="skip" onClick={skip} type="button">Pular <kbd>Esc</kbd></button>
    </section>
  );
}

export function StartScreen({ reducedMotion, onStart }: { reducedMotion: boolean; onStart: () => void }) {
  const [trainerIndex, setTrainerIndex] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const trainer = starterTrainers[trainerIndex] ?? starterTrainers[0];

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onStart();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onStart]);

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
      <img className="start-logo" src="assets/pokemon-logo.png" alt="Pokémon" />
      <p className="start-edition">Collection Edition</p>
      <img
        key={trainer.id}
        className={`start-trainer ${leaving ? 'is-leaving' : 'is-entering'}`}
        src={trainer.art}
        alt={trainer.name}
        title={`${trainer.name} — ${trainer.games}`}
      />
      <button className="start-button" onClick={onStart} type="button" autoFocus>
        Press Start
      </button>
      <p className="start-copy">2026 BVGLM TECHSOLUTIONS</p>
    </section>
  );
}