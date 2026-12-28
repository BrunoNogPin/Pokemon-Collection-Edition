import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type CSSProperties, type Ref } from 'react';
import { gameArt } from '../domain/art';
import { playNavigate } from '../domain/audio';
import type { TrainerCard } from '../domain/bridge';
import { orderedGroups, selectedGame, wrap, type ReleaseGroup, type Selection } from '../domain/catalog';
import { groupTexts, useI18n, type TextKey } from '../domain/i18n';
import { WORLD_TEXTS } from '../domain/i18nMap';
import type { AppSettings } from '../domain/settings';
import { loadPlaces, savePlaces } from '../domain/storage';
import { PLACES, placeText } from '../domain/places';
import { labels } from '../domain/placeLabels';
import { ART, camera, coast, HALVES, nextPlace, onRight, placeOnIsle, regionOf, REGION_IDS, REGIONS, shades, travel, type RegionId } from '../domain/world';
import type { PanelHandle } from './BankPanel';
import { Icon } from './Icon';
import { useList } from './useList';
import { MapWalkers } from './MapWalkers';
import { SpeciesIcon } from './PokemonIcon';

type Progress = 'champion' | 'started' | 'ready' | 'missing';
const RANK: Progress[] = ['champion', 'started', 'ready', 'missing'];
const best = (list: Progress[]) => RANK.find(progress => list.includes(progress)) ?? 'missing';
const CARD_LABEL: Record<Progress, TextKey> = { champion: 'mapChampion', started: 'mapContinue', ready: 'mapReady', missing: 'mapMissing' };

const groupsOf = Object.fromEntries(REGION_IDS.map(id => [id, orderedGroups().filter(group => regionOf(group.region) === id)])) as Record<RegionId, ReleaseGroup[]>;
const coasts = Object.fromEntries(REGION_IDS.map(id => [id, coast(id)])) as Record<RegionId, string[]>;
/** Passagem das nuvens: altura, tamanho e duração. */
const CLOUDS: CSSProperties[] = [
  { top: 120, width: 620, height: 210 },
  { top: 480, width: 760, height: 250, animationDuration: '95s', animationDelay: '-50s' },
  { top: 20, width: 480, height: 170, animationDuration: '110s', animationDelay: '-80s' },
];

export interface MapPlace { region: RegionId; zoomed: boolean }

interface MapProps {
  ref: Ref<PanelHandle>;
  settings: AppSettings;
  /** null enquanto os saves são lidos. */
  cards: Record<string, TrainerCard> | null;
  selection: Selection;
  place: MapPlace;
  onPlace: (place: MapPlace) => void;
  onOpenGame: (groupId: string, gameId: string) => void;
}

/** Mapa-múndi: as regiões, o que já foi jogado em cada uma e os lugares famosos. */
export function MapPanel({ ref, settings, cards, selection, place: { region, zoomed }, onPlace, onOpenGame }: MapProps) {
  const { language, t } = useI18n();
  const [roms, setRoms] = useState<Record<string, string>>({});
  const [spotIndex, setSpotIndex] = useState(-1);
  const [visited, setVisited] = useState(loadPlaces);
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight });
  const { theme } = REGIONS[region];
  const spots = PLACES[region];
  const spot = zoomed ? spots[spotIndex] : undefined;
  const groups = groupsOf[region];
  const [row, setRow] = useState(() => Math.max(groups.findIndex(group => group.id === selection.groupId), 0));

  useEffect(() => { void window.launcher?.library(settings.paths).then(({ roms: found }) => setRoms(found), () => setRoms({})); }, [settings.paths]);
  useEffect(() => {
    const resized = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', resized);
    return () => window.removeEventListener('resize', resized);
  }, []);
  const list = useList<HTMLDivElement>(`${region} ${row}`, setRow);

  // Som ao viajar, ao trocar de jogo e ao visitar um lugar (não toca ao abrir).
  const { effects, volume } = settings.audio;
  const heard = useRef('');
  useEffect(() => {
    const current = [region, zoomed, row, spotIndex].join();
    if (heard.current && heard.current !== current && effects) playNavigate(volume);
    heard.current = current;
  }, [region, zoomed, row, spotIndex]);

  const progressOf = useCallback((gameId: string): Progress => {
    const card = cards?.[gameId];
    return card?.champion ? 'champion' : card ? 'started' : roms[gameId] ? 'ready' : 'missing';
  }, [cards, roms]);
  const groupProgress = useCallback((group: ReleaseGroup) => best(group.games.map(game => progressOf(game.id))), [progressOf]);
  const regions = useMemo(() => REGION_IDS.map(id => {
    const progress = best(groupsOf[id].map(groupProgress));
    return { id, name: groupTexts(language, groupsOf[id][0]).region, progress, unvisited: cards !== null && progress !== 'champion' && progress !== 'started' };
  }), [language, groupProgress, cards]);
  const current = regions.find(entry => entry.id === region)!;
  const names = useMemo(() => spots.map((_, index) => placeText(language, region, index).name), [spots, language, region]);
  const placeId = (species: number) => `${region}-${species}`;

  // Ao entrar, a lista começa no jogo já escolhido, no primeiro com save ou no primeiro que a pessoa tem.
  const go = (next: MapPlace) => {
    const list = groupsOf[next.region];
    const chosen = list.findIndex(group => group.id === selection.groupId);
    const played = list.findIndex(group => ['champion', 'started'].includes(groupProgress(group)));
    const owned = list.findIndex(group => groupProgress(group) !== 'missing');
    setRow(chosen >= 0 ? chosen : Math.max(played >= 0 ? played : owned, 0));
    setSpotIndex(-1);
    onPlace(next);
  };
  const visit = (index: number, id = region) => {
    const next = wrap(index, PLACES[id].length);
    setSpotIndex(next);
    const seen = `${id}-${PLACES[id][next].species}`;
    if (visited.includes(seen)) return;
    setVisited([...visited, seen]);
    savePlaces([...visited, seen]);
  };
  // Vale a versão que a pessoa já escolheu, a não ser que só outra dela esteja na coleção.
  const versionOf = (group: ReleaseGroup) => {
    const chosen = selectedGame(group, selection);
    return (progressOf(chosen.id) === 'missing' && group.games.find(game => progressOf(game.id) === groupProgress(group))) || chosen;
  };
  const open = (group: ReleaseGroup) => onOpenGame(group.id, versionOf(group).id);
  // As equipes de todos os saves passeiam juntas, cada uma na região do seu jogo.
  const teams = useMemo(() => REGION_IDS.flatMap(id => groupsOf[id].flatMap(group => group.games)
    .map(game => ({ gameId: game.id, title: game.title.replace('Pokémon ', ''), region: id, party: cards?.[game.id]?.party ?? [] }))).filter(team => team.party.length > 0), [cards]);
  const here = teams.filter(team => team.region === region);

  /** Clicar num Pokémon escolhe o jogo dele na lista da região. */
  const pick = (gameId: string) => {
    const at = groups.findIndex(group => group.games.some(game => game.id === gameId));
    if (zoomed && at >= 0) setRow(at);
  };

  useImperativeHandle(ref, () => ({
    command: command => {
      if (command === 'back') {
        // Sem região aberta, voltar não faz nada: sair do mapa sem querer era fácil demais.
        if (zoomed) go({ region, zoomed: false });
      } else if (!zoomed) {
        if (command === 'confirm') go({ region, zoomed: true });
        if (command === 'left' || command === 'right' || command === 'up' || command === 'down') go({ region: travel(region, command), zoomed: false });
      } else {
        if (command === 'left' || command === 'right' || command === 'up' || command === 'down') visit(nextPlace(region, spotIndex, command));
        if (command === 'boxPrevious') setRow(wrap(row - 1, groups.length));
        if (command === 'boxNext') setRow(wrap(row + 1, groups.length));
        if (command === 'confirm') open(groups[row]);
      }
    },
  }));

  const view = camera(size.width, size.height, region, zoomed, spot);
  const side = onRight(region) ? 'left' : 'right';
  // O tamanho das letras segue o da janela (rem), e o mapa, o da câmera: os nomes se arrumam para esse tanto.
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const zoom = camera(size.width, size.height, region, true, spots[0]).scale / rem;
  const sides = useMemo(() => labels(spots, names, zoom), [spots, names, zoom]);
  const status = current.progress === 'champion' ? 'mapChampion' : current.progress === 'started' ? 'mapStarted' : 'mapUnvisited';
  return (
    <section className="world-map" data-testid="map" data-region={region} data-zoomed={zoomed} data-past={region === 'hisui'} aria-label={t('map')} style={{ '--inverse': 1 / view.scale } as CSSProperties}>
      <div className="world" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }} onClick={() => zoomed && go({ region, zoomed: false })}>
        <div className="world-art">
          <img src="./assets/mapa-mundo.webp" alt="" style={{ left: ART.x, top: ART.y, width: ART.width, height: ART.height }} />
          {regions.filter(({ id, unvisited }) => unvisited && id !== 'hisui').flatMap(({ id }) => shades(id).map(({ name, box: { x, y, width, height } }) => (
            <img key={name} className={`world-shade ${id === region ? 'is-active' : ''}`} src={`./assets/mapa-sombra-${name}.webp`} alt="" style={{ left: x, top: y, width, height }} />
          )))}
        </div>
        <svg className="world-lands" viewBox="0 0 1600 900">
          {REGION_IDS.filter(id => id !== 'hisui').map(id => (
            <g key={id} data-region={id} clipPath={HALVES[id] && `url(#half-${id})`} onClick={event => {
              event.stopPropagation();
              // Sinnoh e Hisui são a mesma terra: o clique fica na que já está escolhida.
              const target = id === 'sinnoh' && region === 'hisui' ? region : id;
              const isle = placeOnIsle(target, Number((event.target as Element).getAttribute('data-shape')));
              if (zoomed && target === region) setSpotIndex(-1);
              else go({ region: target, zoomed: true });
              if (isle >= 0) visit(isle, target);
            }}>
              {HALVES[id] && <clipPath id={`half-${id}`}><path d={HALVES[id]} /></clipPath>}
              {coasts[id].map((path, shape) => <path key={path} data-shape={shape} d={path} />)}
            </g>
          ))}
        </svg>
        <svg className="world-glow" viewBox="0 0 1600 900">
          <g clipPath={HALVES[region] && `url(#half-${region})`}>{coasts[region].map(path => <path key={path} d={path} />)}</g>
        </svg>
        {CLOUDS.map(style => <i key={style.top} className="world-cloud" style={style} />)}
        {teams.length > 0 && <MapWalkers key={teams.map(team => `${team.gameId}:${team.party.map(pokemon => pokemon.species)}`).join()} teams={teams} onPick={pick} />}
        {regions.map(({ id, name, progress, unvisited }) => (
          <button key={id} type="button" tabIndex={-1} className={`world-pin ${id === region ? 'is-active' : ''}`} data-region={id} data-unvisited={unvisited}
            style={{ left: REGIONS[id].pin[0], top: REGIONS[id].pin[1] }} onClick={event => { event.stopPropagation(); go({ region: id, zoomed: true }); }}>
            {progress === 'champion' ? <Icon name="cup" /> : <i data-unvisited={unvisited} />}{name}
          </button>
        ))}
        {spots.map(({ species, kind, x, y }, index) => (
          <button key={placeId(species)} type="button" tabIndex={-1} className={`world-spot ${index === spotIndex ? 'is-active' : ''}`} data-kind={kind} data-label={sides[index]} data-visited={visited.includes(placeId(species))}
            aria-label={names[index]} style={{ left: x, top: y }} onClick={event => { event.stopPropagation(); visit(index); }}><i /><b>{names[index]}</b></button>
        ))}
      </div>
      <div className="world-veil" />

      {zoomed ? (
        <>
          <section className="world-sheet" data-side={side} data-testid="map-sheet" key={region}>
            <header style={{ backgroundImage: `url(./${gameArt(theme).background})` }}>
              <h2>{current.name}</h2>
              <p>{WORLD_TEXTS[language][region]}</p>
              <p>{t('mapPlaces', { count: spots.filter(({ species }) => visited.includes(placeId(species))).length, total: spots.length })}</p>
              <p className="world-key"><i />{t('mapCity')}<i data-kind="spot" />{t('mapFamous')}<i data-visited="true" />{t('mapSeen')}</p>
              {here.length > 0 && <p>{t('mapTeam', { game: here.map(team => team.title).join(', ') })}</p>}
            </header>
            <div className="cards" ref={list}>
              {groups.map((group, index) => {
                const progress = groupProgress(group);
                return (
                  <button key={group.id} type="button" tabIndex={-1} className={`card ${index === row ? 'is-active' : ''}`} data-progress={progress} onClick={() => open(group)}>
                    <span className="world-mascots">{group.games.slice(0, 2).map(game => <img key={game.id} src={gameArt(game.id).mascot} alt="" />)}</span>
                    <span><strong>{group.label}</strong><em>{group.year} · {group.platform}</em></span>
                    <small>{progress === 'champion' && <Icon name="cup" />}{t(CARD_LABEL[progress])}</small>
                  </button>
                );
              })}
            </div>
          </section>
          {spot && (
            <button type="button" tabIndex={-1} className="world-tale" data-side={side === 'left' ? 'right' : 'left'} data-testid="map-tale" key={spot.species} onClick={() => visit(spotIndex + 1)}>
              <SpeciesIcon species={spot.species} name="" />
              <span><strong>{names[spotIndex]}</strong>{placeText(language, region, spotIndex).memory}</span>
              <i aria-hidden="true">›</i>
            </button>
          )}
        </>
      ) : (
        <>
          <ul className="world-legend">
            <li><Icon name="cup" />{t('mapChampion')}</li>
            <li><i />{t('mapStarted')}</li>
            <li><i data-unvisited="true" />{t('mapUnvisited')}</li>
          </ul>
          <div className="world-now" data-testid="map-now">
            <p className="world-mascots">{groups.map(group => <img key={group.id} src={gameArt(group.games[0].id).mascot} alt="" />)}</p>
            <div>
              <h2>{current.name}</h2>
              <p>{WORLD_TEXTS[language][region]} · {t(groups.length === 1 ? 'mapReleaseOne' : 'mapReleases', { count: groups.length })}{cards && ` · ${t(status)}`}</p>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
