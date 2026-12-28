import type { GameState } from '../game/types';
import { DEBUG_FULL_SCOUTING, perceivedLevel, scoutingLevel } from '../game/scouting';
import { divisionOfTeam, horariosVigentes, teamByLegacyRival, teamRoster, worldPlayerName } from '../game/world';
import { loreOf, RASGOS } from '../data/clubLore';
import { ClubLink } from './ClubLink';
import { Ficha, Renglon, Seccion } from './Ficha';
import { Cara, CamisetaDelClub } from './Busto';
import { Jersey } from './ClubProfile';
import { Crest } from './Crest';
import { LeagueLink } from './LeagueLink';
import { WorldPlayerLink } from './WorldPlayerLink';
import { initials, fuerzaContra, rivalDifficulty, rivalStyleInfo, weekLabel } from './helpers';
import { useTeclasModal } from './teclas';
import { listaY } from '../game/nombres';
import { sortedStandings } from '../game/standings';

/** Cómo se ordena el plantel rival: lo que se ve de cada uno, y su puesto. */
const NIVELES = ['figura', 'buen jugador', 'correcto', 'flojo', 'estimación poco confiable'];
const PUESTOS = ['Base', 'Escolta', 'Alero', 'Ala-Pívot', 'Pívot'];
const ordenDe = (lista: string[], valor: string) => {
  const i = lista.indexOf(valor);
  return i < 0 ? lista.length : i;
};

interface Props {
  state: GameState;
  rivalId: string;
  onClose: () => void;
}

/** Ficha de un club rival: cómo juega, cómo viene y el historial contra nosotros. */
export function RivalProfile({ state, rivalId, onClose }: Props) {
  useTeclasModal({ onClose });
  const rival = state.rivals.find((r) => r.id === rivalId);
  if (!rival) return null;

  const style = rivalStyleInfo(rival.style);
  const difficulty = rivalDifficulty(rival, fuerzaContra(state, rival));
  const row = state.standings.find((r) => r.teamId === rival.id);
  const sorted = sortedStandings(state);
  const position = sorted.findIndex((r) => r.teamId === rival.id) + 1;

  const headToHead = state.history.filter((m) => m.rivalId === rival.id);
  const h2hWins = headToHead.filter((m) => m.won).length;

  const team = teamByLegacyRival(state.world, rival.id);
  const division = team ? divisionOfTeam(state.world, team.id) : undefined;
  const league = division ? state.world.leagues.find((l) => l.id === division.leagueId) : undefined;
  const venue = team ? state.world.venues.find((v) => v.id === team.venueId) : undefined;
  const worldClub = team ? state.world.clubs.find((c) => c.id === team.clubId) : undefined;
  const knowledge = scoutingLevel(state, rival.id);
  // Ordenado por lo que se ve, no por el nivel real: con el real, el orden
  // delataba lo que el scouting no sabe ("figura" debajo de dos "buen
  // jugador", dic 2026). Dentro de cada etiqueta, por puesto.
  const roster = team
    ? teamRoster(state.world, team.id)
        .map((p) => ({ p, nivel: perceivedLevel(state, p, knowledge) }))
        .sort((a, b) =>
          DEBUG_FULL_SCOUTING
            ? b.p.level - a.p.level
            : ordenDe(NIVELES, a.nivel) - ordenDe(NIVELES, b.nivel) || ordenDe(PUESTOS, a.p.position) - ordenDe(PUESTOS, b.p.position),
        )
    : [];
  const upcoming = state.schedule
    .map((id, i) => ({ id, week: i + 1 }))
    .filter(
      (x) =>
        x.id === rival.id && x.week >= state.week && !state.history.some((m) => m.week === x.week)
    );

  const lore = loreOf(rival.name);
  const knowsWell = knowledge >= 3 || DEBUG_FULL_SCOUTING;
  const played = row ? row.wins + row.losses : 0;
  const diff = row ? row.pointsFor - row.pointsAgainst : 0;
  const h2hLosses = headToHead.length - h2hWins;
  const proximos = upcoming.length > 0 && state.week <= state.seasonLength
    ? upcoming.map((x) => (x.week === state.week ? 'esta semana' : `la semana ${x.week}`))
    : [];

  /* El rival como héroe: el escudo grande, el nombre en display y la clave
     del partido dicha como en el Tablero («Rival duro. Tiradores: …»). Lo
     que importa de su temporada y del cara a cara va en frases; la planilla
     de la derecha tiene la institución, el plantel y los partidos. */
  const heroe = (
    <>
      <div className="ficha-heroe-texto">
        {worldClub ? (
          <div className="ficha-escudo">
            <Crest seed={worldClub.id} name={worldClub.name} colors={worldClub.colors} founded={worldClub.founded} size={140} />
            <Jersey colors={worldClub.colors} size={48} />
          </div>
        ) : (
          <div className="ficha-emblema" aria-hidden="true">
            <span className="ficha-iniciales">{initials(rival.name)}</span>
          </div>
        )}
        <div className="v1-eyebrow">
          Rival{league ? <> · {league.name}</> : null}{division ? <> · <b>{division.name}</b></> : null}
        </div>
        <h2 className="ficha-nombre">{rival.name}</h2>
        <p className="ficha-clave">
          <b className={difficulty.cls}>{difficulty.label}.</b> {style.label}. {style.desc}
        </p>
        <p className="v1-frase">{style.advice}</p>
        {lore && <p className="v1-frase">{lore.blurb}</p>}
        {row && (
          <p className="v1-frase">
            {played === 0 ? (
              <>Todavía <b>sin fechas jugadas</b> esta temporada.</>
            ) : (
              <>
                Van <b>{position}°</b> de {state.standings.length} con <b>{row.wins}-{row.losses}</b>: {row.pointsFor} a favor y{' '}
                {row.pointsAgainst} en contra (<b className={diff >= 0 ? 'good' : 'bad'}>{diff >= 0 ? '+' : ''}{diff}</b>).
              </>
            )}
          </p>
        )}
        <p className="v1-frase">
          {headToHead.length === 0 ? (
            <>Todavía no nos cruzamos esta temporada.</>
          ) : (
            <>
              Contra nosotros: <b className="good">{h2hWins}</b> victoria{h2hWins !== 1 ? 's' : ''} y{' '}
              <b className="bad">{h2hLosses}</b> derrota{h2hLosses !== 1 ? 's' : ''} nuestras.
            </>
          )}
          {proximos.length > 0 && <> Nos toca <b>{listaY(proximos)}</b>.</>}
        </p>
      </div>
    </>
  );

  return (
    // Los del rival visten su camiseta (P0-20: se ve con las piezas de capas).
    <CamisetaDelClub.Provider value={worldClub?.colors[0]}>
    <Ficha onClose={onClose} label={rival.name} heroe={heroe} clase="ficha-club">
      {team && (
        <Seccion titulo="El club">
          <div className="data-grid">
            <Renglon label="Compite en">
              {league ? <span className="liga-link"><LeagueLink id={league.id}>{league.name}</LeagueLink></span> : '—'} · {division?.name}
              {division ? ` (${division.gameDay} ${horariosVigentes(state.world, division).join(' / ')})` : ''}
            </Renglon>
            <Renglon label="Cancha">{venue ? `${venue.name} (${venue.neighborhood})` : '—'}</Renglon>
            <Renglon label="Delegado">{team.delegate}</Renglon>
            {lore && lore.rasgos.length > 0 && (
              <Renglon label="Se sabe">
                {lore.rasgos.map((r, i) => (
                  <span key={r}>
                    {i > 0 ? ' · ' : ''}
                    <b>{RASGOS[r].label}</b>: {RASGOS[r].desc}
                  </span>
                ))}
              </Renglon>
            )}
            {team.coachName && (
              <Renglon label="DT">
                {team.coachName}{' '}
                <span className="muted">
                  (
                  {team.coachType === 'pago'
                    ? 'DT pago'
                    : team.coachType === 'jugador'
                      ? 'los dirige un jugador'
                      : 'honorario'}
                  )
                </span>
              </Renglon>
            )}
            {worldClub && (
              <Renglon label="Institución">
                <span className="club-link"><ClubLink id={worldClub.id}>Ver la ficha del club →</ClubLink></span>
              </Renglon>
            )}
          </div>
        </Seccion>
      )}

      {roster.length > 0 && (
        <Seccion titulo={`Plantel ${state.world.season.id.replace('s', 'temporada ')}`} extra={`${roster.length} jugadores`}>
          <div className="data-grid ficha-plantel">
            {roster.map(({ p, nivel }) => (
              <Renglon key={p.id} label={p.position}>
                <span className="ficha-persona">
                  <Cara clase="ficha-carita" persona={p} />
                  <span>
                    <WorldPlayerLink id={p.id}>{worldPlayerName(p)}</WorldPlayerLink>{' '}
                    <span className="muted">
                      {nivel}
                      {' · '}{p.age} años
                      {p.injuryWeeks > 0 ? ' · lesionado' : ''}
                      {knowsWell && p.availability.distanceKm > 50 ? ` · ${p.availability.residence}` : ''}
                    </span>
                  </span>
                </span>
              </Renglon>
            ))}
          </div>
        </Seccion>
      )}

      {headToHead.length > 0 && (
        <Seccion titulo="Los cruces de esta temporada">
          <div className="data-grid">
            {headToHead.map((m) => (
              <Renglon key={m.week} label={weekLabel(m.week, state.seasonLength)}>
                <span className={`ficha-resultado ${m.won ? 'good' : 'bad'}`}>
                  {m.forfeit ? 'Forfeit' : `${m.won ? 'G' : 'P'} ${m.scoreFor}-${m.scoreAgainst}`}
                </span>
              </Renglon>
            ))}
          </div>
        </Seccion>
      )}
    </Ficha>
    </CamisetaDelClub.Provider>
  );
}
