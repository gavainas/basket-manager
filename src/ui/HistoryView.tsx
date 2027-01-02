import { useContext, useState } from 'react';
import type { GameState, TimelineEvent, TimelineKind } from '../game/types';
import { QUE_LOS_ALIMENTA } from '../game/evaluation';
import { activePlayers } from '../game/match';
import { timelineNewestFirst } from '../game/timeline';
import { USER_CLUB_ID } from '../game/world';
import { Crest } from './Crest';
import { FilaDePie, type PersonaDePie } from './Busto';
import { Icon, type IconName } from './Icon';
import { OpenProfileContext } from './PlayerLink';
import { decimal, formatMoney, POS_CORTA, weekShort } from './helpers';
import { largoDeTemporada } from './Timeline';
import { apodoOApellido } from '../game/nombres';
import { Planilla, plural, RenglonNoticia } from './bloqueD';
import { FraseSalidas } from './Salidas';
import { Ranking, type Row } from './RankingsView';
import { carinoDelBarrio, estatusDelClub, hayEmpateEnElCorte, historicosDelClub, loSocial, topHistorico, type Historico } from '../game/historicos';
import './club.css';
import './liga.css';

const KIND_ICONS: Record<TimelineKind, IconName> = {
  llegada: 'plantel',
  partido: 'estrella',
  lesion: 'enfermeria',
  ausencia: 'cruz',
  animo: 'animo',
  social: 'asado',
  hito: 'liga',
  salida: 'salir',
};

/** En la fila entra el apodo si lo tiene, y si no el apellido (nombres.ts, como en el Tablero). */
const shortName = apodoOApellido;

/**
 * Cuándo pasó cada momento de la historia, en largo: la misma regla que
 * `fechaCorta` (timeline.ts). Las semanas de playoffs y el cierre se leían
 * "Semana 10" o "Semana 12" como si fueran fechas más de la liga.
 */
function cuandoLargo(week: number, seasonLength: number): string {
  if (week === 0) return 'Pretemporada';
  if (week <= seasonLength) return `Semana ${week}`;
  if (week === seasonLength + 1) return 'Semifinales';
  if (week === seasonLength + 2) return 'Final';
  return 'Cierre';
}

/** La historia del club por temporada, de la más nueva a la más vieja. */
function porTemporada(events: TimelineEvent[]): [number, TimelineEvent[]][] {
  const grupos = new Map<number, TimelineEvent[]>();
  for (const e of timelineNewestFirst(events)) grupos.set(e.season, [...(grupos.get(e.season) ?? []), e]);
  return [...grupos.entries()];
}

/**
 * Historia (UI V1): lo que el club ya vivió. No es una lista de datos sino el
 * archivo del club: el héroe con el escudo y los años, las figuras de la
 * temporada de pie, la vitrina con cada temporada cerrada como una placa, la
 * historia del club como una línea de tiempo (la planilla protagonista) y la
 * crónica de la temporada al lado.
 */
/** "T2–T7 · se retiró": de cuándo a cuándo estuvo, y cómo se fue si ya no está. */
const COMO_SE_FUE: Record<NonNullable<Historico['salida']>, string> = {
  retiro: 'se retiró',
  baja: 'le diste la baja',
  se_fue: 'se fue',
  no_siguio: 'no siguió',
  prueba: 'a prueba',
};

function subHistorico(h: Historico): string | undefined {
  // El que se fue y volvió: "T1–T5" escondía las temporadas que jugó afuera.
  const volvio = h.temp < h.hasta - h.desde + 1;
  const tramo = (h.desde === h.hasta ? `T${h.desde}` : `T${h.desde}–T${h.hasta}`) + (volvio ? ' · fue y volvió' : '');
  if (h.sigue) return h.temp > 1 ? `${tramo} · sigue` : undefined;
  return `${tramo} · ${h.salida ? COMO_SE_FUE[h.salida] : 'ya no está'}`;
}

/**
 * Los históricos del club (dic 2026): los que más jugaron, más anotaron y más
 * asados comieron con la camiseta del club, estén o no. Los rankings de la
 * Liga son del plantel de hoy; éstos, de toda la historia.
 */
function Historicos({ state }: { state: GameState }) {
  const lista = historicosDelClub(state);
  const filas = (valor: (h: Historico) => number, fmt: (v: number, h: Historico) => string): Row[] =>
    topHistorico(lista, valor).map((h) => ({ id: h.id, name: h.name, value: fmt(valor(h), h), sub: subHistorico(h), fuera: !h.sigue }));
  const vacio = 'Se llena jugando: acá queda todo el que pase por el club.';
  // Todos empatados (la primera temporada, "1 temp." cada uno): no hay a quién poner primero.
  const vacioDe = (valor: (h: Historico) => number, siNo = vacio, desempate = 'jugando') =>
    hayEmpateEnElCorte(lista, valor) ? `Por ahora están todos parejos: se desempata ${desempate}.` : siNo;
  return (
    <Planilla titulo="Los históricos" nota="de toda la historia del club" className="hi-historicos">
      <div className="lg-rk-grilla c5">
        <Ranking
          title="El más querido del barrio"
          icon="corazon"
          /* Sin títulos ni planilla (Gabi): los años, la racha y la vida de
             grupo. El valor es su escalón; abajo, de qué salió. */
          rows={topHistorico(lista, carinoDelBarrio).map((h) => ({
            id: h.id,
            name: h.name,
            value: estatusDelClub(h)?.corto ?? `${h.temp} temp.`,
            sub:
              [
                subHistorico(h),
                estatusDelClub(h) && `${h.temp} temp.`,
                loSocial(h) > 0 && plural(loSocial(h), 'asado o movida', 'asados y movidas'),
              ]
                .filter(Boolean)
                .join(' · ') || undefined,
            fuera: !h.sigue,
          }))}
          empty={vacioDe(carinoDelBarrio, vacio, 'con los años y los asados')}
        />
        <Ranking
          title="Más temporadas seguidas"
          icon="reloj"
          rows={filas((h) => h.racha ?? 0, (v) => `${v} temp.`)}
          empty={vacioDe((h) => h.racha ?? 0, vacio, 'con los años')}
        />
        <Ranking title="Más partidos" icon="cancha" rows={filas((h) => h.pj, (v) => `${v} PJ`)} empty={vacioDe((h) => h.pj)} />
        <Ranking
          title="Más puntos"
          icon="tiradores"
          rows={filas((h) => h.pts, (v, h) => `${v} pts${h.pj >= 5 ? ` · ${decimal(v / h.pj)}` : ''}`)}
          empty={vacioDe((h) => h.pts)}
        />
        <Ranking title="Más rebotes" icon="interior" rows={filas((h) => h.reb, (v) => `${v} reb`)} empty={vacioDe((h) => h.reb)} />
        <Ranking title="Más asistencias" icon="social" rows={filas((h) => h.ast, (v) => `${v} ast`)} empty={vacioDe((h) => h.ast)} />
        <Ranking title="Más veces figura" icon="estrella" rows={filas((h) => h.mvp, (v) => `${v} ${v === 1 ? 'vez' : 'veces'}`)} empty={vacioDe((h) => h.mvp)} />
        <Ranking
          title="Más temporadas"
          icon="agenda"
          rows={filas((h) => h.temp, (v) => `${v} temp.`)}
          empty={vacioDe((h) => h.temp, vacio, 'con los años')}
        />
        <Ranking
          title="Más títulos"
          icon="liga"
          rows={filas((h) => h.titulos, (v) => plural(v, 'título', 'títulos'))}
          empty={vacioDe((h) => h.titulos, 'Todavía no hay vuelta olímpica: el primero que la dé, queda acá.', 'con la próxima vuelta')}
        />
        <Ranking
          title="Más asados"
          icon="asado"
          rows={filas((h) => h.asados, (v) => plural(v, 'asado', 'asados'))}
          empty={vacioDe((h) => h.asados, 'Todavía no hubo asado del plantel. ¿Qué esperan?', 'en el próximo asado')}
        />
      </div>
    </Planilla>
  );
}

/** Cuántas noticias muestra la crónica antes de "ver las anteriores". */
const CRONICA_VISIBLE = 15;

export function HistoryView({ state }: { state: GameState }) {
  const open = useContext(OpenProfileContext);
  const [todaLaCronica, setTodaLaCronica] = useState(false);
  const largo = largoDeTemporada(state);
  const userClub = state.world.clubs.find((c) => c.id === USER_CLUB_ID);

  // Ranking de MVP de la temporada en curso.
  const mvpCounts = new Map<string, number>();
  for (const m of state.history) {
    if (m.mvpId) mvpCounts.set(m.mvpId, (mvpCounts.get(m.mvpId) ?? 0) + 1);
  }
  const mvpRanking = [...mvpCounts.entries()]
    .map(([id, count]) => ({ player: state.players.find((p) => p.id === id), count }))
    .filter((x) => x.player)
    .sort((a, b) => b.count - a.count);
  const figuras: PersonaDePie[] = mvpRanking.slice(0, 6).map(({ player, count }) => ({
    id: player!.id,
    nombre: shortName(player!.name),
    personality: player!.personality,
    sub: POS_CORTA[player!.position],
    estado: { cls: 'good', label: count === 1 ? '1 vez figura' : `${count} veces figura` },
    fuera: !!player!.leftClub,
    title: `${player!.name} — ${count === 1 ? 'una vez' : `${count} veces`} figura del partido`,
    onClick: () => open(player!.id),
  }));

  const pasadas = state.pastSeasons;
  const ascensos = pasadas.filter((ps) => ps.moved?.kind === 'ascenso').length;
  const descensos = pasadas.filter((ps) => ps.moved?.kind === 'descenso').length;
  const plantel = activePlayers(state.players).length;

  return (
    <div className="historia">
      <section className="hi-hero v1-hero" aria-label="El club">
        <div className="v1-eyebrow">
          La historia del club{userClub && <> · fundado en <b>{userClub.founded}</b></>}
        </div>
        <div className="hi-club">
          {userClub && (
            <Crest seed={userClub.id} name={userClub.name} colors={userClub.colors} founded={userClub.founded} size={92} />
          )}
          <div>
            <h2 className="v1-titulo">{state.club.name}</h2>
            <div className="hi-temporada">
              Temporada {state.seasonNumber}
              <span> · en juego</span>
            </div>
          </div>
        </div>
        <p className="v1-frase hi-frase">
          {pasadas.length === 0 ? (
            <>Es la primera temporada: la vitrina se llena cuando termine. </>
          ) : (
            <>
              <b>{plural(pasadas.length, 'temporada cerrada', 'temporadas cerradas')}</b>
              {ascensos > 0 && <>, <b className="good">{plural(ascensos, 'ascenso', 'ascensos')}</b></>}
              {descensos > 0 && <>, <b className="bad">{plural(descensos, 'descenso', 'descensos')}</b></>}.{' '}
            </>
          )}
          En el plantel hay <b>{plantel}</b>
          <FraseSalidas state={state} />
        </p>
      </section>

      <section className="hi-figuras" aria-label="Las figuras de la temporada">
        <div className="v1-eyebrow hi-figuras-tit">
          Las figuras · <b>temporada {state.seasonNumber}</b>
        </div>
        {figuras.length > 0 ? (
          <FilaDePie personas={figuras} />
        ) : (
          <p className="v1-frase">Todavía no hubo figura del partido: aparecen después de la primera fecha.</p>
        )}
      </section>

      {pasadas.length > 0 && (
        <Planilla titulo="La vitrina" nota={plural(pasadas.length, 'temporada', 'temporadas')} className="hi-vitrina">
          <div className="hi-placas">
            {[...pasadas].reverse().map((ps) => (
              <article className="hi-placa" key={ps.season}>
                <div className="hi-placa-t">Temporada {ps.season}</div>
                <div className="hi-placa-pos">
                  {ps.position}°<span>{ps.record}</span>
                </div>
                <div className="hi-placa-outcome">{ps.outcome}</div>
                {/* Los saves de antes no traen la categoría: no se inventa. */}
                {ps.division && <div className="hi-placa-div">{ps.division}</div>}
                {ps.figura && <div className="hi-placa-div">Figura del año: <b>{ps.figura}</b></div>}
                <div className="hi-placa-pie">
                  {ps.moved && (
                    <span className={`v1-est ${ps.moved.kind === 'ascenso' ? 'good' : 'bad'}`}>
                      {ps.moved.kind === 'ascenso' ? `↑ subió a la ${ps.moved.to}` : `↓ bajó a la ${ps.moved.to}`}
                    </span>
                  )}
                  <span className="hi-placa-caja">
                    caja final <b className={ps.money < 0 ? 'bad' : undefined}>{formatMoney(ps.money)}</b>
                  </span>
                </div>
              </article>
            ))}
          </div>
        </Planilla>
      )}

      <Historicos state={state} />

      <Planilla mano titulo="Lo que vivimos" nota="la historia del club" className="hi-archivo">
        {state.clubTimeline.length === 0 ? (
          <p className="bd-vacio">La historia del club se está escribiendo: jugá y van a llegar los momentos.</p>
        ) : (
          porTemporada(state.clubTimeline).map(([season, events]) => (
            <div className="hi-tramo" key={season}>
              <h4 className="hi-tramo-tit">Temporada {season}</h4>
              <ol className="hi-linea">
                {events.map((e, i) => (
                  <li key={i} className={`hi-hito k-${e.kind}`}>
                    <span className="hi-hito-ico">
                      <Icon name={KIND_ICONS[e.kind]} size={13} />
                    </span>
                    <span className="hi-hito-cuando">{cuandoLargo(e.week, largo(e.season))}</span>
                    <span className="hi-hito-txt">{e.text}</span>
                  </li>
                ))}
              </ol>
            </div>
          ))
        )}
        <h4 className="bd-sub hi-momentos-tit">Para contar en el asado</h4>
        {state.memorableMoments.length === 0 ? (
          <p className="bd-vacio">
            {/* Los momentos son de la temporada en curso: en la T2 decía "todavía no
                pasó nada" con un título de la T1 en la línea de tiempo de al lado. */}
            {state.pastSeasons.length > 0 ? 'Esta temporada todavía' : 'Todavía'} no pasó nada digno de contar en el asado. Las historias salen de {QUE_LOS_ALIMENTA}
          </p>
        ) : (
          <ul className="hi-momentos">
            {state.memorableMoments.map((m, i) => (
              <li key={i} className="v1-renglon">
                {m}
              </li>
            ))}
          </ul>
        )}
      </Planilla>

      <Planilla titulo={`La crónica de la temporada ${state.seasonNumber}`} nota={state.news.length > 0 ? plural(state.news.length, 'noticia', 'noticias') : undefined} className="hi-cronica">
        {state.news.length === 0 ? (
          <p className="bd-vacio">Sin novedades todavía.</p>
        ) : (
          <ul className="ec-lista">
            {(todaLaCronica ? state.news : state.news.slice(0, CRONICA_VISIBLE)).map((n, i) => (
              <RenglonNoticia key={i} n={n} semana={weekShort(n.week, state.seasonLength)} />
            ))}
          </ul>
        )}
        {state.news.length > CRONICA_VISIBLE && (
          <button className="hi-mas" onClick={() => setTodaLaCronica(!todaLaCronica)}>
            {todaLaCronica
              ? 'Ver sólo las últimas'
              : `+ ${plural(state.news.length - CRONICA_VISIBLE, 'noticia anterior', 'noticias anteriores')}`}
          </button>
        )}
      </Planilla>
    </div>
  );
}
