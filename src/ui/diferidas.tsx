import { Component, lazy, Suspense, type ReactNode } from 'react';

/**
 * Las pantallas que no hacen falta para abrir la portada viajan en su propio
 * chunk (P1-13, dic 2026): la pretemporada, sus dos cierres, el partido en
 * vivo y la fundación de la Carrera. El motor (el reducer y `src/game/`) sigue
 * en el chunk principal: partirlo es otra decisión, ver `design/BUNDLE.md`.
 *
 * Para que pasar de una pantalla a otra no muestre un cuadro vacío mientras
 * baja el chunk, `precargarPantallas` las pide todas apenas la portada está en
 * pantalla: cuando el jugador elige, ya están en memoria.
 */
const cargar = {
  pretemporada: () => import('./PreseasonView'),
  cierrePretemporada: () => import('./PreseasonEndScreen'),
  cierreTemporada: () => import('./SeasonEndScreen'),
  partido: () => import('./PartidoVivo'),
  fundacion: () => import('./CareerSetup'),
};

const RECARGO = 'basket-manager-recarga-chunk';

/**
 * Si el chunk no baja (en la web, un deploy nuevo borra los de la versión
 * anterior y una pestaña vieja los pide igual), se recarga la página una vez:
 * la partida está guardada y vuelve en la versión nueva. Si ya se recargó y
 * sigue fallando, el error sigue su curso.
 */
function conRecarga<T>(carga: Promise<T>): Promise<T> {
  return carga.then(
    (m) => {
      try {
        sessionStorage.removeItem(RECARGO);
      } catch {
        /* sin sessionStorage no hay nada que limpiar */
      }
      return m;
    },
    (err) => {
      let yaRecargo = true;
      try {
        yaRecargo = sessionStorage.getItem(RECARGO) === '1';
        if (!yaRecargo) sessionStorage.setItem(RECARGO, '1');
      } catch {
        /* sin sessionStorage, mejor no arriesgar un bucle de recargas */
      }
      if (!yaRecargo) {
        window.location.reload();
        return new Promise<T>(() => {});
      }
      throw err;
    }
  );
}

export const PreseasonView = lazy(() => conRecarga(cargar.pretemporada()).then((m) => ({ default: m.PreseasonView })));
export const PreseasonEndScreen = lazy(() => conRecarga(cargar.cierrePretemporada()).then((m) => ({ default: m.PreseasonEndScreen })));
export const SeasonEndScreen = lazy(() => conRecarga(cargar.cierreTemporada()).then((m) => ({ default: m.SeasonEndScreen })));
export const PartidoVivo = lazy(() => conRecarga(cargar.partido()).then((m) => ({ default: m.PartidoVivo })));
export const CareerSetup = lazy(() => conRecarga(cargar.fundacion()).then((m) => ({ default: m.CareerSetup })));

/**
 * La pantalla diferida con su red: mientras baja, nada (la precarga hace que
 * casi nunca se note); si no baja ni recargando, un aviso con qué hacer en vez
 * de la pantalla vacía.
 */
export function Diferida({ children }: { children: ReactNode }) {
  return (
    <SinChunk>
      <Suspense fallback={null}>{children}</Suspense>
    </SinChunk>
  );
}

class SinChunk extends Component<{ children: ReactNode }, { fallo: boolean }> {
  state = { fallo: false };

  static getDerivedStateFromError(): { fallo: boolean } {
    return { fallo: true };
  }

  render() {
    if (!this.state.fallo) return this.props.children;
    return (
      <div className="pantalla-sin-chunk" role="alert">
        <h2>No se pudo cargar esta pantalla</h2>
        <p>Puede ser la conexión o una versión nueva del juego recién publicada. La partida está guardada: al recargar, sigue donde estaba.</p>
        <button onClick={() => window.location.reload()}>Recargar</button>
      </div>
    );
  }
}

let precargadas = false;

/**
 * Pide todos los chunks diferidos una sola vez, sin esperar ni romper si falla
 * la red (sin recargar: eso lo decide la pantalla cuando de verdad la necesita).
 */
export function precargarPantallas(): void {
  if (precargadas) return;
  precargadas = true;
  for (const f of Object.values(cargar)) f().catch(() => {});
}
