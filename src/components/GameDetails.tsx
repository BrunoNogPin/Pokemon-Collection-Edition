import { kindLabels, type ReleaseGroup, type Game } from '../domain/catalog';

export function GameDetails({ group, game }: { group: ReleaseGroup; game: Game }) {
  return (
    <aside className="details" data-testid="details">
      <p className="eyebrow">{kindLabels[group.kind] ?? group.kind} · Geração {group.generation}</p>
      <h2>{game.title}</h2>
      <dl>
        <div><dt>Região</dt><dd>{group.region}</dd></div>
        <div><dt>Plataforma</dt><dd>{group.platform}</dd></div>
        <div><dt>Lançamento</dt><dd>{group.year}</dd></div>
        <div><dt>Desenvolvimento</dt><dd>{group.developer}</dd></div>
      </dl>
      <p className="synopsis">{group.synopsis}</p>
      <div className="credits">
        <p className="credits-label">Créditos</p>
        <p>{group.credits}</p>
      </div>
    </aside>
  );
}