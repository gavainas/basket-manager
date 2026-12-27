// Etapa 5 · Informe (UI V1, sep 2026 — design/UI_V1_GUIA.md y la lámina 05,
// cuadro 20 «Postpartido», de design/arte/referencias/). Nació junto al
// Tablero aprobado, así que se lee en el mismo orden:
//
// 1. El RESULTADO es el héroe, sin caja, sobre la escena (el vestuario si
//    ganamos, la derrota si perdimos): la palabra, los escudos y el marcador
//    grandes, los cuartos en una línea y el resumen como frase. A la derecha,
//    la FIGURA del partido como persona: el busto de pie, sus números y lo que
//    dijo.
// 2. EL VESTUARIO: el plantel de pie sobre el parquet con cómo quedó cada uno
//    escrito debajo, y lo que se escuchó (primero lo que preocupa).
// 3. Dos planillas: la del partido (nuestros números, con el total del equipo,
//    y los goleadores de ellos en una frase) y «Lo que dejó el partido», la
//    protagonista con cinta: los momentos clave numerados, por qué salió así
//    y las consecuencias.
//
// El único naranja es seguir, en el pie.

import { useContext, useState } from 'react';
import type { Nota, PlayerEmotion } from '../../game/types';
import { clubGamesPlayed, clubPosition, clubRecord } from '../../game/match';
import { clubByLegacyId, USER_CLUB_ID } from '../../game/world';
import { lecturaDelCruce } from '../../game/playoffs';
import { cortoEnPlantel } from '../../game/nombres';
import { ES_CANASTA_DECISIVA } from '../../game/relato';
import { Busto, Cara, FilaDePie, type PersonaDePie } from '../Busto';
import { Crest } from '../Crest';
import { Icon, ICONO_NOTA, TextoConIcono } from '../Icon';
import { textoNota, tipoNota } from '../../game/notas';
import { OpenProfileContext, PlayerLink } from '../PlayerLink';
import { RivalLink } from '../RivalLink';
import { WorldPlayerLink } from '../WorldPlayerLink';
import { Tip } from '../Tip';
import { POS_CORTA, weekLabel } from '../helpers';
import { useEspacio } from '../teclas';
import type { Props } from './comun';
import './informe.css';

/** Cómo se pinta cada emoción: bien, a mirar, mal o nada (neutra). */
function tonoDe(e: PlayerEmotion): 'good' | 'warn' | 'bad' | null {
  if (e === 'euforico' || e === 'orgulloso' || e === 'contento') return 'good';
  if (e === 'molesto_minutos') return 'bad';
  if (e === 'frustrado' || e === 'decepcionado' || e === 'lesionado') return 'warn';
  return null;
}
/** El orden en que se escucha al vestuario: primero lo que preocupa, después la euforia. */
const PESO: Record<PlayerEmotion, number> = {
  molesto_minutos: 0, lesionado: 1, frustrado: 1, decepcionado: 1, euforico: 2, orgulloso: 2, indiferente: 3, conforme: 3, contento: 4,
};
/** El estado debajo de cada uno en la fila: una o dos palabras (el texto entero va en su voz). */
const CORTO: Record<PlayerEmotion, string> = {
  euforico: 'Eufórico', orgulloso: 'Orgulloso', contento: 'Contento', conforme: 'Conforme',
  indiferente: 'Indiferente', frustrado: 'Frustrado', molesto_minutos: 'Con bronca', decepcionado: 'Decepcionado',
  lesionado: 'Lesionado',
};

/** En la fila entra el apodo si lo tiene, y si no el apellido (como en el Tablero). */

/** Cuántos momentos clave se ven antes de "ver todos", y cuántas voces del vestuario. */
/**
 * Un momento clave con su cuándo como rótulo ("3ER CUARTO", "LA PREVIA") y no
 * como "3er cuarto: …": cuando la frase ya tenía sus dos puntos quedaba
 * "3er cuarto: Dejaste que se calienten: el equipo sale a morder" (dic 2026).
 */
const CUANDO = /^(La previa|1er cuarto|2do cuarto|3er cuarto|4to cuarto|Suplementario): (.+)$/;
function MomentoClave({ momento }: { momento: Nota }) {
  const m = CUANDO.exec(textoNota(momento));
  // La nota con tipo (la lesión, la roja…) lleva su ícono de línea, como en
  // el relato (dic 2026; desde P1-12 el tipo viaja como dato).
  if (!m) return <span><TextoConIcono text={momento} /></span>;
  const tipo = tipoNota(momento);
  const resto = m[2].charAt(0).toUpperCase() + m[2].slice(1);
  return (
    <span>
      <span className="inf-cuando">{m[1]}</span>{' '}
      {tipo && (
        <span className="txt-ico">
          <Icon name={ICONO_NOTA[tipo]} size={13} />
        </span>
      )}
      {resto}
    </span>
  );
}

const MOMENTOS_A_LA_VISTA = 5;
const VOCES_A_LA_VISTA = 3;

export function MatchResultPanel({ state, dispatch }: Props) {
  useEspacio(() => dispatch({ type: 'NEXT_WEEK' }));
  const [todosLosMomentos, setTodosLosMomentos] = useState(false);
  const [todasLasVoces, setTodasLasVoces] = useState(false);
  const open = useContext(OpenProfileContext);
  const m = state.lastMatch;
  if (!m) return null;

  /* Para qué sirvió ganar: la tabla, contada acá. Antes había que salir a la
     Liga para saber si el partido movió algo. Sólo en fase regular: en
     playoffs la tabla está congelada. Al apretar "Ver el informe" la tabla ya
     se actualizó con este partido, así que la posición es la de después. */
  const jugadas = clubGamesPlayed(state);
  const rec = clubRecord(state);
  const tablaLinea =
    m.forfeit || jugadas === 0 || state.week > state.seasonLength
      ? null
      : `En la tabla quedamos ${clubPosition(state)}° de ${state.standings.length} (${rec.wins}-${rec.losses}), con ${
          state.seasonLength - jugadas === 0
            ? 'la fase regular terminada'
            : `${state.seasonLength - jugadas} ${state.seasonLength - jugadas === 1 ? 'fecha' : 'fechas'} por jugar`
        }.`;
  const nextLabel =
    state.week < state.seasonLength
      ? `Avanzar a la semana ${state.week + 1} →`
      : state.week === state.seasonLength
        ? 'Cerrar la fase regular →'
        : state.week === state.seasonLength + 1
          ? // "Después de las semifinales" no decía a dónde: ganada se va a la
            // final; perdida, la otra final se simula y se cierra el año.
            m.won
            ? 'A la final →'
            : 'Cerrar la temporada →'
          : 'Cerrar la temporada →';

  const userClub = state.world.clubs.find((c) => c.id === USER_CLUB_ID);
  const rivalClub = clubByLegacyId(state.world, m.rivalId);
  const escudo = (club: typeof userClub, size: number) =>
    club ? <Crest seed={club.id} name={club.name} colors={club.colors} founded={club.founded} size={size} /> : null;
  // En playoffs el partido se jugaba algo: la final ganada es "¡Campeones!", y
  // cada cruce dice qué dejó (a la final, afuera, la copa que se escapó).
  const cruce = m.forfeit ? null : lecturaDelCruce(state, m.week, m.won);
  const veredicto = m.forfeit ? 'Forfeit' : (cruce?.veredicto ?? (m.won ? 'Victoria' : 'Derrota'));
  const tono = m.forfeit ? 'bad' : m.won ? 'good' : 'bad';

  // La figura: la persona, sus números del partido y lo que dijo al salir.
  const box = m.box ?? [];
  const figura = m.mvpId ? state.players.find((p) => p.id === m.mvpId) : undefined;
  const lineaFigura = box.find((l) => l.playerId === m.mvpId) ?? box.find((l) => l.mvp);
  const animoFigura = (m.moods ?? []).find((x) => x.playerId === m.mvpId);

  // El total del equipo: la suma de la planilla (no se inventa nada).
  const total = box.reduce((t, l) => ({ pts: t.pts + l.points, reb: t.reb + l.rebounds, ast: t.ast + l.assists }), { pts: 0, reb: 0, ast: 0 });
  const rivalTitulares = (m.rivalBox ?? []).filter((l) => l.starter);
  const rivalBanco = (m.rivalBox ?? []).filter((l) => !l.starter);

  // El vestuario: de pie, en el orden de la planilla; los que no jugaron, al final.
  const moods = m.moods ?? [];
  const byId = new Map(state.players.map((p) => [p.id, p]));
  const nombresDelPlantel = state.players.filter((x) => !x.leftClub).map((x) => x.name);
  const personas: PersonaDePie[] = moods.map((mood) => {
    const t = tonoDe(mood.emotion);
    const p = byId.get(mood.playerId);
    return {
      id: mood.playerId,
      nombre: cortoEnPlantel(mood.name, nombresDelPlantel),
      personality: p?.personality,
      sub: t ? undefined : CORTO[mood.emotion],
      estado: t ? { cls: t, label: CORTO[mood.emotion] } : null,
      title: `${mood.name} — ${mood.label}: ${mood.text}`,
      onClick: () => open(mood.playerId),
    };
  });
  // Lo que se escuchó: primero lo que preocupa, después la euforia.
  // La figura ya habló arriba: va última.
  const peso = (x: (typeof moods)[number]) => (x.playerId === m.mvpId ? 9 : PESO[x.emotion]);
  const voces = [...moods].sort((a, b) => peso(a) - peso(b));
  const vocesVisibles = todasLasVoces ? voces : voces.slice(0, VOCES_A_LA_VISTA);
  // La canasta que definió un partido parejo (nov 2026) es del 4to cuarto y caía detrás
  // de "+ N momentos más": plegado, se ve igual, en el último lugar con su número.
  const conNumero = m.highlights.map((h, i) => ({ h, n: i + 1 }));
  const decisiva = conNumero.find((x) => ES_CANASTA_DECISIVA.test(textoNota(x.h)));
  const momentos = todosLosMomentos
    ? conNumero
    : decisiva && decisiva.n > MOMENTOS_A_LA_VISTA
      ? [...conNumero.slice(0, MOMENTOS_A_LA_VISTA - 1), decisiva]
      : conNumero.slice(0, MOMENTOS_A_LA_VISTA);

  return (
    <div className="informe-pantalla informe-v1">
      {/* ---------- 1. El resultado y la figura ---------- */}
      <section className={`inf-hero${figura ? '' : ' sin-figura'}`} aria-label="El resultado">
        <div className="inf-resultado v1-hero">
          <div className="v1-eyebrow">
            {cruce ? (
              <>Final del partido · <b>{cruce.etapa}</b></>
            ) : (
              <>
                Final del partido · <b>{weekLabel(m.week, state.seasonLength).replace('Semana', 'Fecha')}</b>
                {' · '}{m.week <= state.seasonLength ? 'Fase regular' : 'Playoffs'}
              </>
            )}
          </div>
          <h2 className={`inf-veredicto ${tono}`}>{veredicto}</h2>
          <div className="inf-versus">
            <div className="inf-equipo">
              {escudo(userClub, 72)}
              <span className="inf-nombre">{state.club.name}</span>
            </div>
            <div className="inf-marcador">
              <span className={m.won ? '' : 'abajo'}>{m.scoreFor}</span>
              <i>–</i>
              <span className={m.won ? 'abajo' : ''}>{m.scoreAgainst}</span>
            </div>
            <div className="inf-equipo rival">
              {escudo(rivalClub, 72)}
              <span className="inf-nombre"><RivalLink id={m.rivalId}>{m.rivalName}</RivalLink></span>
            </div>
          </div>
          {m.quarters.length > 0 && (
            <div className="inf-cuartos" title="Parciales por cuarto (nosotros-ellos)">
              {m.quarters.map((q, i) => {
                // Con dos suplementarios se leía "PR 8-8 · PR 8-12": ahora PR1 y PR2,
                // y el nombre entero (el del partido en vivo) en el title.
                const varios = m.quarters.length > 5;
                const sup = i - 3;
                return (
                  <span key={i} title={i < 4 ? undefined : sup === 1 ? 'Suplementario' : `${sup}° suplementario`}>
                    <b>{i < 4 ? `Q${i + 1}` : varios ? `PR${sup}` : 'PR'}</b> {q.for}-{q.against}
                  </span>
                );
              })}
            </div>
          )}
          <p className="v1-frase inf-resumen">
            {cruce && <b className={`inf-cruce ${tono}`}>{cruce.linea} </b>}
            <b className={tono}>{m.summary}</b>
            {tablaLinea && <> {tablaLinea}</>}
            {/* La clave más pesada del "por qué", arriba (dic 2026): el porqué
                entero queda en "Lo que dejó el partido", debajo del pliegue, y
                el que no bajaba se quedaba sin saber por qué ganó o perdió. */}
            {m.reasons.length > 0 && (
              <span className="inf-clave">
                {' '}
                <span className="inf-clave-k">La clave</span> {m.reasons[0]}
              </span>
            )}
          </p>
        </div>

        {figura && m.mvpId && (
          <div className="inf-figura v1-hero">
            <div className="inf-figura-persona" aria-hidden="true">
              <Busto seed={figura.id} personality={figura.personality} />
              <span className="inf-figura-piso" />
            </div>
            <div className="inf-figura-txt">
              <div className="v1-eyebrow">Figura del partido</div>
              <div className="inf-figura-nombre"><PlayerLink id={m.mvpId}>{m.mvpName ?? figura.name}</PlayerLink></div>
              <div className="inf-figura-puesto">{figura.position}</div>
              {lineaFigura && (
                <div className="inf-figura-numeros">
                  <span><b>{lineaFigura.points}</b> pts</span>
                  <span><b>{lineaFigura.rebounds}</b> reb</span>
                  <span><b>{lineaFigura.assists}</b> ast</span>
                  <span><b>{lineaFigura.minutes}&apos;</b> min</span>
                </div>
              )}
              {lineaFigura?.comment && <p className="inf-figura-nota">{lineaFigura.comment}</p>}
              {animoFigura && <p className="inf-figura-dijo">{animoFigura.text}</p>}
            </div>
          </div>
        )}
      </section>

      {/* ---------- 2. El vestuario ---------- */}
      {(moods.length > 0 || m.lockerRoom.length > 0) && (
        <section className="inf-vestuario" aria-label="El vestuario">
          <div className="inf-vestuario-cab v1-hero">
            <h3 className="inf-tit">El vestuario</h3>
            {m.lockerRoom.length > 0 && <p className="v1-frase">{m.lockerRoom.join(' ')}</p>}
          </div>
          {personas.length > 0 && <FilaDePie personas={personas} compacta />}
          {voces.length > 0 && (
            <div className="inf-voces">
              {vocesVisibles.map((mood) => {
                const p = byId.get(mood.playerId);
                const t = tonoDe(mood.emotion);
                return (
                  <div key={mood.playerId} className={`inf-voz ${t ?? ''}`}>
                    <Cara clase="inf-cara" persona={{ id: mood.playerId, personality: p?.personality }} />
                    <span className="inf-voz-txt">
                      <b><PlayerLink id={mood.playerId}>{mood.name}</PlayerLink> <span className={`inf-voz-est ${t ?? ''}`}>{mood.label}</span></b>
                      <span>{mood.text}</span>
                    </span>
                  </div>
                );
              })}
              {voces.length > VOCES_A_LA_VISTA && (
                <button className="inf-mas inf-voces-mas" onClick={() => setTodasLasVoces(!todasLasVoces)}>
                  {todasLasVoces ? 'Ver menos' : `Escuchar a todos (${voces.length})`}
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {/* ---------- 3. La planilla y lo que dejó el partido ---------- */}
      <div className={`inf-cuerpo${box.length === 0 ? ' sin-planilla' : ''}`}>
        {box.length > 0 && (
          <section className="inf-planilla v1-planilla" aria-label="Planilla del partido">
            <h3 className="inf-tit">La planilla</h3>
            <table className="inf-tabla">
              <thead>
                <tr>
                  <th>Jugador</th>
                  <th className="num">Min</th>
                  <th className="num">Pts</th>
                  <th className="num">Reb</th>
                  <th className="num">Ast</th>
                  <th className="num">Nota</th>
                </tr>
              </thead>
              <tbody>
                {box.map((line) => (
                  <tr key={line.playerId} className={line.mvp ? 'mvp' : ''}>
                    <td>
                      <PlayerLink id={line.playerId}>{line.name}</PlayerLink>
                      {line.mvp && <span className="inf-est">Figura</span>}
                    </td>
                    <td className="num">{line.minutes}&apos;</td>
                    <td className="num fuerte">{line.points}</td>
                    <td className="num">{line.rebounds}</td>
                    <td className="num">{line.assists}</td>
                    <td className="num">{line.comment ? <Tip text={line.comment}>{line.rating}/10</Tip> : `${line.rating}/10`}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Equipo</td>
                  <td className="num" />
                  <td className="num fuerte">{total.pts}</td>
                  <td className="num">{total.reb}</td>
                  <td className="num">{total.ast}</td>
                  <td className="num" />
                </tr>
              </tfoot>
            </table>
            {/* La planilla de ellos (sep 2026): quién nos anotó, dicho como
                frase. Los del banco figuran sin puntos: el motor reparte los
                del rival entre su quinteto. */}
            {rivalTitulares.length > 0 && (
              <p className="v1-frase inf-ellos">
                <RivalLink id={m.rivalId}>{m.rivalName}</RivalLink> ({m.scoreAgainst}):{' '}
                {rivalTitulares.map((l, i) => (
                  <span key={l.playerId}>
                    {i > 0 && ' · '}
                    <span className="inf-pos">{POS_CORTA[l.position]}</span> <WorldPlayerLink id={l.playerId}>{l.name}</WorldPlayerLink> <b>{l.points}</b>
                  </span>
                ))}
                .
                {rivalBanco.length > 0 && (
                  <>
                    {' '}Del banco:{' '}
                    {rivalBanco.map((l, i) => (
                      <span key={l.playerId}>
                        {i > 0 && ', '}
                        <WorldPlayerLink id={l.playerId}>{l.name}</WorldPlayerLink>
                      </span>
                    ))}
                    .
                  </>
                )}
              </p>
            )}
          </section>
        )}

        <section className="inf-dejo v1-planilla" aria-label="Lo que dejó el partido">
          <i className="v1-cinta a" /><i className="v1-cinta b" />
          <h3 className="v1-mano">Lo que dejó el partido <span>{m.won ? 'para no olvidar' : 'para aprender'}</span></h3>
          {m.highlights.length > 0 && (
            <div className="inf-bloque">
              <div className="inf-k">Momentos clave</div>
              <ol className="inf-momentos">
                {momentos.map(({ h, n }) => (
                  <li key={n}>
                    <span className="inf-nro">{n}</span>
                    <MomentoClave momento={h} />
                  </li>
                ))}
              </ol>
              {m.highlights.length > MOMENTOS_A_LA_VISTA && (
                <button className="inf-mas" onClick={() => setTodosLosMomentos(!todosLosMomentos)}>
                  {todosLosMomentos ? 'Ver menos' : m.highlights.length - MOMENTOS_A_LA_VISTA === 1 ? '+ 1 momento más' : `+ ${m.highlights.length - MOMENTOS_A_LA_VISTA} momentos más`}
                </button>
              )}
            </div>
          )}
          {m.reasons.length > 0 && (
            <div className="inf-bloque">
              <div className="inf-k">Por qué</div>
              <p className="inf-parrafo">{m.reasons.join(' ')}</p>
            </div>
          )}
          {m.effects.length > 0 && (
            <div className="inf-bloque">
              <div className="inf-k">Consecuencias</div>
              <ul className="inf-lista">
                {m.effects.map((e, i) => (
                  <li key={i}>
                    <TextoConIcono text={e} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      {/* El botón de seguir se pega abajo mientras el informe scrollea; a la
          derecha, como en las demás etapas de la semana. */}
      <div className="pie-fijo">
        <div className="confirm-bar inf-pie">
          <span className="hint">
            <b>Espacio</b> también avanza.
          </span>
          <button className="primary v1-cta" onClick={() => dispatch({ type: 'NEXT_WEEK' })}>
            {nextLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
