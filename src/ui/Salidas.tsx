import { Fragment, type ReactNode } from 'react';
import type { GameState, Player } from '../game/types';
import { comoSalio, salidasDeLaTemporada } from '../game/timeline';
import { PlayerLink } from './PlayerLink';

/*
 * Las salidas de la temporada, dichas igual en el Plantel, El club e Historia
 * (dic 2026). Antes el Plantel listaba "Se fueron del club: …" con los cinco
 * que no confirmaron en la pretemporada, mientras El club e Historia decían
 * "nadie se fue esta temporada" (contaban sólo los que se van con la
 * temporada en juego). Ahora las tres separan lo mismo, con la misma marca.
 */

/** Los pedazos de la frase, en el orden en que pesan: el que se fue, el que no siguió, el de prueba, el que se retiró. */
function partes(state: GameState, b: (n: number, cls?: string) => ReactNode): ReactNode[] {
  const { seFueron, noSiguieron, aPrueba, seRetiraron, deBaja } = salidasDeLaTemporada(state);
  const out: ReactNode[] = [];
  if (seFueron.length) {
    out.push(
      <>
        {seFueron.length === 1 ? 'se fue ' : 'se fueron '}
        {b(seFueron.length, 'bad')} con la temporada en juego
      </>
    );
  }
  if (noSiguieron.length) {
    out.push(
      <>
        {b(noSiguieron.length)} {noSiguieron.length === 1 ? 'no siguió' : 'no siguieron'} después de la pretemporada
      </>
    );
  }
  if (aPrueba.length) {
    out.push(
      <>
        {aPrueba.length === 1 ? (
          <>{b(1)} que vino a prueba no quedó</>
        ) : (
          <>{b(aPrueba.length)} que vinieron a prueba no quedaron</>
        )}
      </>
    );
  }
  // Dic 2026: el que colgó las zapatillas iba entre los que "no siguieron",
  // mientras la crónica y el verano ya decían que se retiró.
  if (seRetiraron.length) {
    out.push(
      <>
        {b(seRetiraron.length)} {seRetiraron.length === 1 ? 'colgó' : 'colgaron'} las zapatillas
      </>
    );
  }
  if (deBaja.length) {
    out.push(
      <>
        a {b(deBaja.length)} le{deBaja.length === 1 ? '' : 's'} diste la baja
      </>
    );
  }
  return out;
}

/** Une con comas y una "y" final. */
function unir(items: ReactNode[]): ReactNode {
  return items.map((it, i) => (
    <Fragment key={i}>
      {i > 0 && (i === items.length - 1 ? ' y ' : ', ')}
      {it}
    </Fragment>
  ));
}

/**
 * El remate de "En el plantel hay N…": "; se fue 1 con la temporada en juego y
 * 5 no siguieron después de la pretemporada." o " y nadie se fue esta temporada."
 */
export function FraseSalidas({ state, marcarMalas = false }: { state: GameState; marcarMalas?: boolean }) {
  const p = partes(state, (n, cls) => <b className={marcarMalas ? cls : undefined}>{n}</b>);
  if (p.length === 0) return <> y nadie se fue esta temporada.</>;
  return <>; {unir(p)}.</>;
}

/** La etiqueta del que ya no está, según cómo se fue (la ficha la pone en rojo). */
export function etiquetaDeSalida(p: Player): string {
  const como = comoSalio(p);
  return como === 'no_siguio' ? 'No siguió en el club' : como === 'retiro' ? 'Colgó las zapatillas' : como === 'prueba' ? 'No quedó tras la prueba' : como === 'baja' ? 'Le diste la baja' : 'Se fue del club';
}

/** Cuándo se fue: "en la pretemporada de la temporada 2", "en la fecha 5 de la temporada 1". Sin la marca (saves viejos), nada. */
export function cuandoSeFue(p: Player): string | null {
  if (!p.salida) return null;
  const { season, week } = p.salida;
  return week === 0 ? `en la pretemporada de la temporada ${season}` : `en la semana ${week} de la temporada ${season}`;
}

function Nombres({ players }: { players: Player[] }) {
  return (
    <>
      {players.map((p, i) => (
        <span key={p.id}>
          {i > 0 && (i === players.length - 1 ? ' y ' : ', ')}
          <PlayerLink id={p.id}>{p.name}</PlayerLink>
        </span>
      ))}
    </>
  );
}

/** Quiénes se fueron esta temporada, con nombre y separados por cómo (para el Plantel). */
export function ListaSalidas({ state, className }: { state: GameState; className?: string }) {
  const { seFueron, noSiguieron, aPrueba, seRetiraron, deBaja } = salidasDeLaTemporada(state);
  const grupos: { titulo: string; players: Player[] }[] = [
    { titulo: seFueron.length === 1 ? 'Se fue con la temporada en juego' : 'Se fueron con la temporada en juego', players: seFueron },
    { titulo: noSiguieron.length === 1 ? 'No siguió después de la pretemporada' : 'No siguieron después de la pretemporada', players: noSiguieron },
    { titulo: aPrueba.length === 1 ? 'Vino a prueba y no quedó' : 'Vinieron a prueba y no quedaron', players: aPrueba },
    { titulo: seRetiraron.length === 1 ? 'Colgó las zapatillas' : 'Colgaron las zapatillas', players: seRetiraron },
    { titulo: deBaja.length === 1 ? 'Le diste la baja' : 'Les diste la baja', players: deBaja },
  ].filter((g) => g.players.length > 0);
  return (
    <>
      {grupos.map((g) => (
        <p key={g.titulo} className={className}>
          {g.titulo}: <Nombres players={g.players} />.
        </p>
      ))}
    </>
  );
}
