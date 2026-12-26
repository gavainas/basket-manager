import { useState } from 'react';
import { CLUB_COLORS, CLUB_COLOR_NAMES as NOMBRE_COLORES, clubConEseNombre } from '../data/worldData';
import { fondoArte, type IdArte } from '../arte/manifiesto';
import { BALANCE } from '../game/balance';
import type { AbsenceDifficulty } from '../game/types';
import { USER_CLUB_ID } from '../game/world';
import { crestFromSeed, variantesDeEscudo, type CrestChoice } from '../game/crest';
import { Crest } from './Crest';
import './carrera.css';

/**
 * La entrada del modo Carrera (T3 del diagnóstico de septiembre): la historia
 * primero, en tres escenas con el arte que ya está aprobado (la derrota, el
 * bar, la cancha desde la tribuna), y de ahí sale la creación: le ponés
 * nombre y colores al club (el escudo procedural ya sale de eso), y arrancás
 * sin plantel. No se generó ningún asset nuevo: las escenas son las cabeceras
 * y el fondo que el juego ya usa (ver public/arte/LEEME.md).
 *
 * UI V1 (sep 2026): las escenas son de videojuego —la imagen a sangre, el
 * texto abajo a la izquierda sobre un velo azul noche, un solo botón naranja
 * para seguir— y la fundación pasa en el gimnasio vacío que va a ser del
 * club: a la izquierda, sin caja, el escudo y el nombre que se van armando;
 * a la derecha, el acta de fundación como planilla con cinta.
 */

const NOMBRES_SUGERIDOS = [
  'Club Atlético Los Cruzados',
  'Los Amigos del Parque',
  'Deportivo La Esquina',
  'Unión de la Cuadra',
  'Club Social El Aro',
  'Bohemios del Sur',
  'Atlético Media Cancha',
];

/** Las tres escenas de la intro: imagen ya aprobada, encuadre y texto. */
const ESCENAS: { art: IdArte; pos: string; titulo: string; texto: string[] }[] = [
  {
    art: 'cab-derrota',
    pos: 'center 40%',
    titulo: 'Un martes a las once de la noche',
    texto: [
      'Era un partido que no importaba. Fecha 7, ustedes ya afuera de todo, el rival con seis jugadores y un delegado que quería irse a dormir.',
      'Bajaste a defender, plantaste el pie, y la rodilla hizo un ruido que todavía escuchás. Cruzados. Los dos.',
    ],
  },
  {
    art: 'cab-bar',
    pos: 'center 34%',
    titulo: 'Dos años sin pisar una cancha',
    texto: [
      'La rodilla volvió, más o menos. Vos no. Un día te diste cuenta de que hacía dos años que no pisabas un gimnasio, ni para mirar.',
      'Hasta que un jueves, en el bar, el del laburo te dijo lo que vos venías pensando sin decirlo: "¿Y si armamos algo? Vos ponés la cabeza, nosotros las piernas".',
    ],
  },
  {
    art: 'fondo-gimnasio',
    pos: 'center 55%',
    titulo: 'Una libreta con nombres',
    texto: [
      'No tenés equipo. Tenés amigos: el del laburo, tu primo, el que jugaba con vos antes de la rodilla, el pibe del edificio. Una libreta, una pelota, y cuatro semanas.',
      `La liga pide ${BALANCE.preseason.minPlayers} fichas para inscribir un club. Con siete no hay temporada. Fichar es pedir un favor, y del segundo en adelante te van a preguntar quién más va.`,
    ],
  },
];

interface Props {
  difficulty: AbsenceDifficulty;
  onStart: (clubName: string, colors: [string, string], crest: CrestChoice) => void;
  onBack: () => void;
  /** La portada del menú (la fundación pasa en el gimnasio; se conserva por la firma). */
  portada: string;
}

export function CareerSetup({ difficulty, onStart, onBack }: Props) {
  const [paso, setPaso] = useState(0);
  const [name, setName] = useState('');
  const [colorIdx, setColorIdx] = useState(1);
  const [sugerido] = useState(() => NOMBRES_SUGERIDOS[Math.floor(Math.random() * NOMBRES_SUGERIDOS.length)]);
  const colors = CLUB_COLORS[colorIdx] ?? CLUB_COLORS[0];
  // El escudo (P1-07): seis variantes por tanda; "Otros escudos" pasa a la
  // siguiente. La primera de la tanda 0 es el escudo de siempre, así que el
  // que no toca nada funda con el mismo escudo que antes.
  const [tanda, setTanda] = useState(0);
  const [escudoIdx, setEscudoIdx] = useState(0);
  const variantes = variantesDeEscudo(USER_CLUB_ID, tanda);
  const escudo = variantes[escudoIdx] ?? variantes[0];
  const nombre = name.trim() || sugerido;
  // Un club del mundo ya se llama así: no se puede fundar con ese nombre.
  const repetido = clubConEseNombre(nombre);

  // Las tres escenas de la historia, a pantalla completa.
  if (paso < ESCENAS.length) {
    const e = ESCENAS[paso];
    const ultima = paso === ESCENAS.length - 1;
    return (
      <div className="carrera-v1 cv1-escena">
        <div className="cv1-img" style={{ backgroundImage: fondoArte(e.art), backgroundPosition: e.pos }} />
        <div className="cv1-velo" />
        <div className="cv1-texto v1-hero">
          <div className="v1-eyebrow">
            Carrera · el club desde cero · <b>{paso + 1} de {ESCENAS.length}</b>
          </div>
          <div className="cv1-puntos" aria-hidden="true">
            {ESCENAS.map((_, i) => (
              <i key={i} className={i === paso ? 'on' : i < paso ? 'hecho' : ''} />
            ))}
          </div>
          <h1 className="v1-titulo">{e.titulo}</h1>
          {e.texto.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
          <div className="cv1-botones">
            <button className="primary v1-cta" onClick={() => setPaso(paso + 1)} autoFocus>
              {ultima ? 'Fundar el club →' : 'Seguir →'}
            </button>
            {!ultima && (
              <button className="cv1-ghost" onClick={() => setPaso(ESCENAS.length)}>
                Saltar la historia
              </button>
            )}
            <button className="cv1-ghost" onClick={onBack}>
              Volver al menú
            </button>
          </div>
        </div>
      </div>
    );
  }

  // La fundación: el club que se va armando a la izquierda, el acta a la derecha.
  const dificultad = difficulty === 'facil' ? 'Fácil' : difficulty === 'dificil' ? 'Difícil' : 'Medio';
  return (
    <div className="carrera-v1 cv1-fundacion">
      <div className="cv1-img" style={{ backgroundImage: fondoArte('fondo-gimnasio'), backgroundPosition: 'center 55%' }} />
      <div className="cv1-velo" />

      <div className="cv1-fund-grid">
        <section className="cv1-fund-hero v1-hero" aria-label="El club">
          <div className="v1-eyebrow">
            Carrera · <b>el club desde cero</b>
          </div>
          <h1 className="v1-titulo">Fundá el club</h1>
          <div className="cv1-club">
            <Crest seed={USER_CLUB_ID} name={nombre} colors={colors} founded={2025} size={148} design={disenio(escudo, nombre)} />
            <div>
              <div className="cv1-club-nombre">{nombre}</div>
              <div className="cv1-club-sub">
                {NOMBRE_COLORES[colorIdx] ?? 'Sus colores'} · sin plantel todavía
              </div>
            </div>
          </div>
          <p className="v1-frase cv1-frase">
            {/* La caja de verdad, con la dificultad (dic 2026: decía $200 también
                en Fácil, que arranca con $320). Con lo que se va en la
                pretemporada no llega a la ficha en ninguna. */}
            Arrancás con <b>${BALANCE.carrera.startingMoney + BALANCE.absenceDifficulty[difficulty].cajaExtra}</b> que juntaron
            entre todos: con lo que se va en la pretemporada, no alcanza para la ficha de la liga. O te la fían, o jugás en la
            plaza. Necesitás{' '}
            <b>
              {BALANCE.preseason.minPlayers} en {BALANCE.preseason.weeks} semanas
            </b>
            . El mercado de fichajes de verdad llega el año que viene, si el club llega.
          </p>
        </section>

        <section className="cv1-acta v1-planilla" aria-label="El acta de fundación">
          <i className="v1-cinta a" />
          <i className="v1-cinta b" />
          <h2 className="v1-mano">
            El acta <span>de fundación</span>
          </h2>

          <label className="cv1-campo">
            <span className="cv1-k">Nombre del club</span>
            <input
              type="text"
              maxLength={40}
              placeholder={sugerido}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
            {repetido ? (
              <span className="cv1-ayuda cv1-error" role="alert">
                Ya hay un club que se llama {repetido}: elegí otro nombre.
              </span>
            ) : (
              <span className="cv1-ayuda">El escudo saca las iniciales del nombre: dos o tres palabras con carácter.</span>
            )}
          </label>

          <div className="cv1-campo">
            <span className="cv1-k">Colores</span>
            <div className="cv1-colores">
              {CLUB_COLORS.map((c, i) => (
                <button
                  key={i}
                  type="button"
                  className={`cv1-color${i === colorIdx ? ' on' : ''}`}
                  title={NOMBRE_COLORES[i]}
                  aria-label={NOMBRE_COLORES[i]}
                  aria-pressed={i === colorIdx}
                  onClick={() => setColorIdx(i)}
                  style={{ background: `linear-gradient(135deg, ${c[0]} 50%, ${c[1]} 50%)` }}
                />
              ))}
            </div>
            <span className="cv1-ayuda">{NOMBRE_COLORES[colorIdx] ?? ''}</span>
          </div>

          <div className="cv1-campo">
            <span className="cv1-k">Escudo</span>
            <div className="cv1-escudos" role="radiogroup" aria-label="Escudo del club">
              {variantes.map((v, i) => (
                <button
                  key={`${tanda}-${i}`}
                  type="button"
                  role="radio"
                  className={`cv1-escudo${i === escudoIdx ? ' on' : ''}`}
                  aria-checked={i === escudoIdx}
                  aria-label={`Escudo ${i + 1}: ${describirEscudo(v)}`}
                  title={describirEscudo(v)}
                  onClick={() => setEscudoIdx(i)}
                >
                  <Crest seed={USER_CLUB_ID} name={nombre} colors={colors} founded={2025} size={46} design={disenio(v, nombre)} />
                </button>
              ))}
              <button
                type="button"
                className="cv1-escudo cv1-escudo-otros"
                title="Otra tanda de seis escudos"
                onClick={() => {
                  setTanda(tanda + 1);
                  setEscudoIdx(0);
                }}
              >
                Otros
                <br />
                escudos
              </button>
            </div>
            <span className="cv1-ayuda">{describirEscudo(escudo)}. Las iniciales salen del nombre.</span>
          </div>

          <p className="cv1-dificultad cv1-ayuda">
            Dificultad (faltas, lesiones y caja): <b>{dificultad}</b> (se elige en el menú).
          </p>

          <div className="cv1-acta-pie">
            <button className="primary v1-cta" disabled={!!repetido} onClick={() => !repetido && onStart(nombre, colors, escudo)}>
              Fundar {nombre} →
            </button>
            <div className="cv1-acta-otros">
              <button className="cv1-ghost" onClick={() => setPaso(0)}>
                Volver a la historia
              </button>
              <button className="cv1-ghost" onClick={onBack}>
                Menú
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

const SILUETAS = ['Escudo español', 'Escudo con punta', 'Redondo', 'Rombo', 'Banderín'];
const PARTICIONES = ['liso', 'con palo', 'con faja', 'cuartelado', 'con banda', 'con chevrón'];
const FIGURAS = ['', ', con pelota', ', con estrella', ', con aro', ', con laurel'];

/** "Rombo con faja, con estrella": para el título y el lector de pantalla. */
function describirEscudo(e: CrestChoice): string {
  return `${SILUETAS[e.shape] ?? 'Escudo'} ${PARTICIONES[e.partition] ?? ''}${FIGURAS[e.charge] ?? ''}`;
}

/** El diseño completo de una variante, tal como lo va a dibujar el juego (iniciales y estrellas incluidas). */
function disenio(e: CrestChoice, nombre: string) {
  return crestFromSeed(USER_CLUB_ID, nombre, 2025, e);
}
