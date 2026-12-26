// El menú de Opciones (P0-22 del plan de la V1.0, dic 2026): se abre desde la
// barra de arriba (temporada y pretemporada) y desde la portada. Es de la
// máquina, no de la partida: ver ./opciones.ts.

import { useEffect, useRef } from 'react';
import { Icon } from './Icon';
import {
  alternarPantallaCompleta,
  escapeQuedaEnElJuego,
  guardarOpciones,
  menosMovimiento,
  pantallaCompletaDisponible,
  useOpciones,
  usePantallaCompleta,
} from './opciones';
import { useTeclasModal } from './teclas';
import './modales.css';

interface Props {
  onClose: () => void;
  /** En una partida: volver al menú (pasa por la confirmación de siempre). En la portada no va. */
  onSalir?: () => void;
}

/** Un interruptor de la planilla: el nombre, qué hace y el botón con su estado. */
function Interruptor({
  titulo,
  bajada,
  on,
  disabled,
  onClick,
}: {
  titulo: string;
  bajada: string;
  on: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <div className="opc-fila">
      <div className="opc-texto">
        <span className="opc-titulo">{titulo}</span>
        <span className="opc-bajada">{bajada}</span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={titulo}
        className={`opc-switch${on ? ' on' : ''}`}
        disabled={disabled}
        onClick={onClick}
      >
        <span className="opc-switch-perilla" />
        <span className="opc-switch-txt">{on ? 'Sí' : 'No'}</span>
      </button>
    </div>
  );
}

const ATAJOS: Array<[string, string]> = [
  ['1 a 7', 'Las secciones de la barra de arriba (en la pretemporada, sus partes)'],
  ['Esc', 'Cierra la ficha abierta; en la temporada, vuelve al Tablero'],
  ['Espacio', 'El botón naranja para seguir (jugar o pausar el cuarto, pasar de semana) donde no hay nada que elegir'],
  ['1, 2, 3', 'Eligen la opción de un evento o una incidencia'],
  ['Enter', 'Confirma un diálogo que no borra nada'],
];

export function OpcionesModal({ onClose, onSalir }: Props) {
  useTeclasModal({ onClose });
  useOpciones(); // re-renderiza al cambiar
  const completa = usePantallaCompleta();
  const puedeCompleta = pantallaCompletaDisponible();
  const menos = menosMovimiento();
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => caja.current?.focus(), []);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal opciones"
        ref={caja}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Opciones"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="confirmar-cabeza">
          <Icon name="ajustes" size={24} />
          <h2>Opciones</h2>
        </div>

        <div className="opc-planilla">
          <Interruptor
            titulo="Pantalla completa"
            bajada={
              puedeCompleta
                ? escapeQuedaEnElJuego()
                  ? 'El juego ocupa toda la pantalla. Esc sigue siendo del juego: para dejarla, mantené Esc apretada.'
                  : 'El juego ocupa toda la pantalla. Esc también la deja.'
                : 'Este navegador no deja ponerla desde el juego.'
            }
            on={completa}
            disabled={!puedeCompleta}
            onClick={alternarPantallaCompleta}
          />
          <Interruptor
            titulo="Menos movimiento"
            bajada="Sin animaciones: el marcador salta al número y el cuarto aparece jugado, sin correr el reloj."
            on={menos}
            onClick={() => guardarOpciones({ menosMovimiento: !menos })}
          />
        </div>

        <h3 className="opc-sub">Teclado</h3>
        <dl className="opc-atajos">
          {ATAJOS.map(([k, v]) => (
            <div key={k} className="opc-atajo">
              <dt>
                <kbd>{k}</kbd>
              </dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>

        <div className="confirmar-botones">
          <button className="primary" onClick={onClose}>
            Listo
          </button>
          {onSalir && (
            <button
              className="ghost opc-salir"
              onClick={() => {
                onClose();
                onSalir();
              }}
            >
              <Icon name="salir" size={16} />
              Volver al menú
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
