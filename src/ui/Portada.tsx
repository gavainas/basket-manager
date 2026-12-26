// La portada del juego: el menú central sobre la ilustración del asado.
//
// Composición aprobada por Gabi (design/arte/fuentes/portada-menu-central/README.md):
// la ilustración original a pantalla completa con un velo encima, el título
// centrado arriba, los dos accesos grandes en el medio —la carpeta con el
// disquete para continuar, la pizarra con la pelota para empezar— y el
// archivador, más chico, para gestionar la partida. Las etiquetas son texto
// HTML, no parte de la imagen; los íconos van sin contenedor.
//
// UI V1 (sep 2026): la composición se queda; lo que cambia es el idioma. El
// velo pasa del marrón al azul noche del Tablero, el título y las etiquetas a
// la tiza, y el naranja deja de ser un subrayado que aparece al pasar el mouse
// para ser el único botón de la pantalla: el acceso que corresponde (seguir la
// partida guardada o, si no hay, empezar una). El segundo paso es una planilla
// azul noche como las del juego, no un panel marrón aparte.
//
// "Nueva partida" abre un segundo paso con las tres modalidades (la Carrera y
// las dos del club en marcha) y el selector de faltas y lesiones. La Carrera
// sigue yendo a sus tres escenas.

import { useEffect, useRef, useState } from 'react';
import type { AbsenceDifficulty } from '../game/types';
import type { CrestChoice } from '../game/crest';
import {
  backupInfo,
  clearSave,
  exportFileName,
  exportSave,
  importSave,
  loadGame,
  readSave,
  restoreBackup,
  saveStatus,
  type BackupReason,
  type SaveStatus,
} from '../persistence/storage';
import type { GameState } from '../game/types';
import { Icon, type IconName } from './Icon';
import { urlArte } from '../arte/manifiesto';
import { CareerSetup, Diferida } from './diferidas';
import type { ConfirmRequest } from './ConfirmDialog';
import { weekLabel } from './helpers';
import './portada.css';

/**
 * Qué partida es la guardada, en una línea: "Atlético El Parque · Temporada 1
 * · Semana 6 de 9". Antes la portada decía sólo "Hay una partida guardada" y
 * había que entrar para saber de qué club y en qué punto estaba.
 */
function resumenDe(s: GameState): string {
  const donde =
    s.phase === 'preseason' || s.phase === 'preseasonEnd'
      ? 'pretemporada'
      : s.phase === 'seasonEnd'
        ? 'cierre de la temporada'
        : s.phase === 'gameOver'
          ? 'partida terminada'
          : `${weekLabel(s.week, s.seasonLength)}${s.week <= s.seasonLength ? ` de ${s.seasonLength}` : ''}`;
  return `${s.club.name} · Temporada ${s.seasonNumber} · ${donde}`;
}

/**
 * Por qué no se puede seguir la partida guardada, en corto (la nota del
 * acceso) y en largo (el panel de gestión, con qué hacer).
 */
const PROBLEMA: Record<Exclude<SaveStatus, 'none' | 'ok'>, { corto: string; largo: string }> = {
  old: {
    corto: 'La partida guardada es de una versión muy vieja',
    largo:
      'La partida guardada es de una versión muy vieja del juego, de antes de lo que esta versión sabe convertir. No se va a cargar, pero podés bajarla a un archivo antes de empezar otra.',
  },
  future: {
    corto: 'La partida guardada es de una versión más nueva: recargá la página',
    largo:
      'La partida guardada es de una versión más nueva del juego que esta (pasa cuando el navegador quedó con la versión anterior). Recargá la página para bajar la última y seguirla. No empieces otra acá: la pisarías.',
  },
  broken: {
    corto: 'La partida guardada está dañada',
    largo:
      'La partida guardada está dañada y no se puede leer. Si hay un respaldo, se puede recuperar desde acá; si no, podés bajar el archivo para que lo revisen.',
  },
};

/** Por qué no se pudo cargar un archivo. */
const ARCHIVO_MALO: Record<Exclude<SaveStatus, 'none' | 'ok'>, string> = {
  old: 'Ese archivo es de una versión muy vieja del juego.',
  future: 'Ese archivo es de una versión más nueva del juego: recargá la página y probá otra vez.',
  broken: 'Ese archivo no es una partida del juego, o está dañado.',
};

const MOTIVO_RESPALDO: Record<BackupReason, string> = {
  migracion: 'antes de pasarla a esta versión',
  nueva: 'antes de empezar otra partida',
  borrado: 'antes de borrarla',
  importacion: 'antes de cargar un archivo',
  recuperacion: 'antes de recuperar el respaldo anterior',
};

function fechaCorta(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'sin fecha';
  return d.toLocaleString('es-UY', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
}

/** Baja un texto como archivo .json sin pasar por ningún servidor. */
function descargar(nombre: string, texto: string) {
  const url = URL.createObjectURL(new Blob([texto], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}



export const DIFFICULTY_INFO: Record<AbsenceDifficulty, { label: string; desc: string }> = {
  facil: { label: 'Fácil', desc: 'Casi siempre están todos, hay un colchón en la caja y los comercios se animan.' },
  medio: { label: 'Medio', desc: 'La vida pasa: enfermos, viajes, algún lesionado y una caja justa.' },
  dificil: { label: 'Difícil', desc: 'Cada semana falta gente, la caja arranca corta y los imprevistos llueven.' },
};

type Modalidad = 'carrera' | 'pretemporada' | 'directa';

const MODALIDADES: { id: Modalidad; icon: IconName; categoria: string; titulo: string; descripcion: string }[] = [
  { id: 'carrera', icon: 'gimnasio', categoria: 'Carrera · el club desde cero', titulo: 'Fundar tu club',
    descripcion: 'Sin plantel, con una libreta de amigos. Ocho en cuatro semanas o no hay temporada.' },
  { id: 'pretemporada', icon: 'plantel', categoria: 'Club en marcha · Atlético El Parque', titulo: 'Armar el plantel en la pretemporada',
    descripcion: 'Renovaciones, mercado y elección de liga antes de la primera fecha.' },
  { id: 'directa', icon: 'pelota', categoria: 'Club en marcha · Atlético El Parque', titulo: 'Partida directa',
    descripcion: 'Plantel ya armado: a la primera semana.' },
];

type Paso = 'inicio' | 'nueva' | 'gestionar';

interface Props {
  /** La ilustración de fondo (`public/portada.webp`, armada con BASE_URL). */
  portada: string;
  /** Con qué paso abre: 'nueva' cuando se viene de "Empezar de cero" en un cierre. */
  pasoInicial?: 'inicio' | 'nueva';
  onNew:(difficulty: AbsenceDifficulty) => void;
  onNewPreseason: (difficulty: AbsenceDifficulty) => void;
  onNewCareer: (difficulty: AbsenceDifficulty, clubName: string, colors: [string, string], crest: CrestChoice) => void;
  onContinue: () => void;
  ask: (req: ConfirmRequest) => void;
}

export function Portada({ portada, pasoInicial = 'inicio', onNew, onNewPreseason, onNewCareer, onContinue, ask }: Props) {
  const [, forceRender] = useState(0);
  const [difficulty, setDifficulty] = useState<AbsenceDifficulty>('medio');
  const [paso, setPaso] = useState<Paso>(pasoInicial);
  const [carrera, setCarrera] = useState(false);
  const [modalidad, setModalidad] = useState<Modalidad>('carrera');
  const nuevaTitulo = useRef<HTMLHeadingElement>(null);
  const archivo = useRef<HTMLInputElement>(null);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);

  useEffect(() => {
    if (paso === 'nueva' && !carrera) nuevaTitulo.current?.focus();
  }, [paso, carrera]);
  // El aviso de la última gestión no sobrevive a salir del panel.
  useEffect(() => setMensaje(null), [paso]);

  const comenzar = () => {
    if (modalidad === 'carrera') setCarrera(true);
    else if (modalidad === 'pretemporada') onNewPreseason(difficulty);
    else onNew(difficulty);
  };
  const status = saveStatus();
  const saved = status === 'ok';
  const guardada = saved ? loadGame() : null;
  const resumen = guardada ? resumenDe(guardada) : null;
  // Una partida que terminó (quiebra o plantel desintegrado) se puede abrir
  // para ver el cierre, pero lo que toca es empezar otra: el naranja va ahí.
  const terminada = guardada?.phase === 'gameOver';
  const continuarEsPrincipal = saved && !terminada;
  const respaldo = paso === 'gestionar' ? backupInfo() : null;

  // Escape vuelve al menú central desde cualquiera de los dos pasos.
  useEffect(() => {
    if (paso === 'inicio') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPaso('inicio');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paso]);

  if (carrera) {
    return (
      <Diferida>
        <CareerSetup
          difficulty={difficulty}
          portada={portada}
          onStart={(n, c, e) => onNewCareer(difficulty, n, c, e)}
          onBack={() => setCarrera(false)}
        />
      </Diferida>
    );
  }

  return (
    <div className={`portada-v1${paso === 'inicio' ? '' : ' en-paso'}${paso === 'nueva' ? ' nueva-partida' : ''}`}>
      {/* La ilustración original, intacta, a sangre. El velo es una capa aparte
          para ajustar el contraste sin tocar la imagen. */}
      <div className="pv1-fondo" style={{ backgroundImage: `url(${portada})` }} role="img" aria-label="Asado en la cantina del club" />
      <div className="pv1-velo" />

      <div className="pv1-contenido">
        {/* El título es texto: todavía no hay logo (ver el README del lote). */}
        <h1 className="pv1-titulo">
          <span className="pv1-t1">Básquet</span>
          <span className="pv1-t2">Manager</span>
          <span className="pv1-t3">Amateur</span>
        </h1>

        {paso === 'inicio' && (
          <>
            <div className="pv1-accesos">
              {/* El único naranja de la portada es el acceso que toca: seguir
                  la partida guardada, o empezar una si no hay. */}
              <button
                className={`pv1-acceso${continuarEsPrincipal ? ' principal' : ''}`}
                disabled={!saved}
                aria-disabled={!saved}
                title={terminada ? 'Ver cómo terminó la partida guardada' : saved ? 'Seguir la partida guardada' : 'No hay ninguna partida guardada'}
                onClick={onContinue}
              >
                <img src={urlArte('portada-continuar')} alt="" draggable={false} />
                <span className="pv1-etiqueta">Continuar partida</span>
                <span className="pv1-nota">
                  {saved
                    ? (resumen ?? 'La partida guardada')
                    : status !== 'none'
                      ? PROBLEMA[status].corto
                      : 'Sin partida guardada'}
                </span>
              </button>
              <button
                className={`pv1-acceso${continuarEsPrincipal ? '' : ' principal'}`}
                title="Empezar un club nuevo o el de siempre"
                onClick={() => setPaso('nueva')}
              >
                <img src={urlArte('portada-nueva-partida')} alt="" draggable={false} />
                <span className="pv1-etiqueta">Nueva partida</span>
                <span className="pv1-nota">Fundar un club o tomar uno en marcha</span>
              </button>
            </div>
            <button className="pv1-acceso pv1-acceso-chico" title="Bajar, cargar, recuperar o borrar la partida guardada" onClick={() => setPaso('gestionar')}>
              <img src={urlArte('portada-gestionar')} alt="" draggable={false} />
              <span className="pv1-etiqueta">Gestionar partida</span>
            </button>
          </>
        )}

        {paso === 'nueva' && (
          <section className="np-panel" aria-labelledby="pv1-nueva-t">
            <header className="np-cabecera">
              <h2 id="pv1-nueva-t" ref={nuevaTitulo} tabIndex={-1}>Nueva partida</h2>
              <p>Elegí cómo empezar la historia de tu club.</p>
            </header>
            <fieldset className="np-modos">
              <legend className="np-solo-lector">Modalidad de partida</legend>
              {MODALIDADES.map((modo) => (
                <label key={modo.id} className={`np-modo${modalidad === modo.id ? ' seleccionado' : ''}`}>
                  <input type="radio" name="modalidad" value={modo.id} checked={modalidad === modo.id}
                    onChange={() => setModalidad(modo.id)} aria-describedby={`np-desc-${modo.id}`} />
                  <span className="np-marca" aria-hidden="true">{modalidad === modo.id ? '✓' : ''}</span>
                  <span className="np-icono" aria-hidden="true"><Icon name={modo.icon} size={48} /></span>
                  <span className="np-categoria">{modo.categoria}</span>
                  <span className="np-titulo">{modo.titulo}</span>
                  <span className="np-descripcion" id={`np-desc-${modo.id}`}>{modo.descripcion}</span>
                </label>
              ))}
            </fieldset>
            <div className="np-ajustes">
              <fieldset className="np-dificultad" aria-describedby="np-dif-desc">
                <legend>Dificultad</legend>
                <span className="np-dificultad-nota">Faltas, lesiones y caja</span>
                <div className="np-dif-opciones">
                  {(Object.keys(DIFFICULTY_INFO) as AbsenceDifficulty[]).map((d) => (
                    <label key={d} className={difficulty === d ? 'on' : ''}>
                      <input type="radio" name="dificultad" value={d} checked={difficulty === d}
                        onChange={() => setDifficulty(d)} />
                      <span>{DIFFICULTY_INFO[d].label}</span>
                    </label>
                  ))}
                </div>
                <p id="np-dif-desc" aria-live="polite">{DIFFICULTY_INFO[difficulty].desc}</p>
              </fieldset>
              <button className="np-comenzar" onClick={comenzar}>
                Comenzar partida <span aria-hidden="true">→</span>
              </button>
            </div>
            {status !== 'none' && (
              <p className="pv1-aviso">
                {status === 'future'
                  ? 'Hay una partida guardada de una versión más nueva: recargá la página antes de empezar otra.'
                  : status !== 'ok'
                    ? 'Hay una partida guardada que esta versión no puede leer: si empezás una nueva, queda sólo en el respaldo.'
                    : 'Hay una partida guardada: empezar una nueva la sobrescribe (se pide confirmación y queda un respaldo).'}
              </p>
            )}
            <button className="pv1-volver" onClick={() => setPaso('inicio')}>
              ← Volver <kbd>Esc</kbd>
            </button>
          </section>
        )}

        {paso === 'gestionar' && (
          <section className="pv1-panel v1-planilla" role="dialog" aria-labelledby="pv1-gestionar-t">
            <header className="pv1-panel-cab">
              <h2 id="pv1-gestionar-t">Gestionar partida</h2>
              <span>El juego guarda solo</span>
            </header>
            <p className="pv1-panel-p">
              {status === 'ok'
                ? <>Hay una partida guardada: <b>{resumen ?? 'la de siempre'}</b>. El juego guarda solo, en este navegador, cada vez que pasa algo.</>
                : status !== 'none'
                  ? PROBLEMA[status].largo
                  : 'No hay ninguna partida guardada en este navegador.'}
            </p>
            <div className="pv1-gestion-acciones">
              {status !== 'none' && (
                <button
                  title="Bajar la partida guardada a un archivo .json, para llevarla a otro navegador o guardarla aparte"
                  onClick={() => {
                    const texto = exportSave();
                    if (texto) descargar(exportFileName(loadGame()), texto);
                  }}
                >
                  Bajar a un archivo
                </button>
              )}
              <button
                title="Cargar una partida desde un archivo .json bajado antes"
                onClick={() => archivo.current?.click()}
              >
                Cargar desde un archivo
              </button>
              <input
                ref={archivo}
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  const fallo = (texto: string) => setMensaje({ ok: false, texto: `${texto} No se cambió nada.` });
                  f.text().then(
                    (texto) => {
                      // Primero se mira el archivo: uno malo no pide confirmar nada.
                      const leido = readSave(texto);
                      if (!leido.ok) {
                        fallo(ARCHIVO_MALO[leido.problem]);
                        return;
                      }
                      const cargar = () => {
                        const r = importSave(texto);
                        if (r.ok) setMensaje({ ok: true, texto: `Cargada: ${resumenDe(r.state)}. Ya podés continuarla.` });
                        else if (r.problem === 'storage') fallo('El navegador no dejó guardarla (¿sin espacio o en modo privado?).');
                        else fallo(ARCHIVO_MALO[r.problem]);
                        forceRender((n) => n + 1);
                      };
                      if (status === 'none') cargar();
                      else
                        ask({
                          title: 'Cargar la partida del archivo',
                          message: `Se carga ${resumenDe(leido.state)}. La partida guardada ahora pasa al respaldo, y desde acá se puede recuperar.`,
                          confirmLabel: 'Cargar',
                          onConfirm: cargar,
                        });
                    },
                    () => fallo('No se pudo leer el archivo.'),
                  );
                }}
              />
              {status !== 'none' && (
                <button
                  className="danger"
                  onClick={() =>
                    ask({
                      title: 'Borrar la partida guardada',
                      message: 'Se van el club, el plantel y toda su historia. Queda en el respaldo hasta que otra cosa lo pise.',
                      confirmLabel: 'Borrar',
                      danger: true,
                      onConfirm: () => {
                        if (clearSave()) {
                          setMensaje({ ok: true, texto: 'Partida borrada. Quedó en el respaldo.' });
                          forceRender((n) => n + 1);
                          return;
                        }
                        // Sin lugar para el respaldo, no se borra sin preguntar otra vez.
                        ask({
                          title: 'No se pudo hacer el respaldo',
                          message:
                            'El navegador no dejó guardar el respaldo (¿sin espacio o en modo privado?). Si la borrás igual, se pierde sin vuelta. Para conservarla, bajala antes a un archivo.',
                          confirmLabel: 'Borrar sin respaldo',
                          danger: true,
                          onConfirm: () => {
                            setMensaje(
                              clearSave({ sinRespaldo: true })
                                ? { ok: true, texto: 'Partida borrada, sin respaldo.' }
                                : { ok: false, texto: 'El navegador no dejó borrarla.' },
                            );
                            forceRender((n) => n + 1);
                          },
                        });
                      },
                    })
                  }
                >
                  Borrar partida guardada
                </button>
              )}
            </div>
            {respaldo && (
              <div className="pv1-respaldo">
                <span className="pv1-respaldo-k">Respaldo</span>
                <p>
                  {respaldo.state ? <b>{resumenDe(respaldo.state)}</b> : <b>Una partida que esta versión no puede leer</b>}
                  {' '}· guardado el {fechaCorta(respaldo.fecha)}, {MOTIVO_RESPALDO[respaldo.motivo]}.
                </p>
                {respaldo.status === 'ok' && (
                  <button
                    onClick={() =>
                      ask({
                        title: 'Recuperar el respaldo',
                        message:
                          status === 'none'
                            ? 'El respaldo vuelve a ser la partida guardada.'
                            : 'El respaldo vuelve a ser la partida guardada, y la de ahora pasa al respaldo: se puede volver atrás.',
                        confirmLabel: 'Recuperar',
                        onConfirm: () => {
                          setMensaje(
                            restoreBackup()
                              ? { ok: true, texto: 'Respaldo recuperado. Ya podés continuarlo.' }
                              : { ok: false, texto: 'No se pudo recuperar el respaldo.' },
                          );
                          forceRender((n) => n + 1);
                        },
                      })
                    }
                  >
                    Recuperar respaldo
                  </button>
                )}
              </div>
            )}
            {mensaje && (
              <p className={`pv1-gestion-msj${mensaje.ok ? '' : ' mal'}`} role="status">
                {mensaje.texto}
              </p>
            )}
            <button className="pv1-volver" onClick={() => setPaso('inicio')}>
              ← Volver <kbd>Esc</kbd>
            </button>
          </section>
        )}

        <p className="pv1-version">
          Versión {__COMMIT_HASH__} ·{' '}
          {new Date(__COMMIT_DATE__).toLocaleString('es-UY', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          })}
        </p>
      </div>
    </div>
  );
}
