import type { TramoTrayectoria } from '../game/types';
import { temporadasDelTramo } from '../game/trayectoria';
import { motivoEnFrase } from '../game/motivoSalida';
import { decimal } from './helpers';
import { Seccion } from './Ficha';

/*
 * La trayectoria en la ficha (dic 2026): un renglón por club, lo más nuevo
 * arriba, con tu club marcado. Lo de tu club sale de la planilla (con su
 * número); lo de afuera es una estimación del mundo y se muestra redonda y con
 * "≈". La sección es corta a propósito (la ficha no scrollea por adentro más
 * de lo que ya scrollea): hasta seis tramos y "y N clubes más".
 */

const MAX_TRAMOS = 6;

function Numeros({ t }: { t: TramoTrayectoria }) {
  if (!t.pj) return <><td className="num dim">—</td><td className="num dim">—</td></>;
  const pts = t.pts ?? 0;
  if (t.tuClub) {
    return (
      <>
        <td className="num">{t.pj}</td>
        <td className="num fuerte">{decimal(pts / t.pj)}</td>
      </>
    );
  }
  // Del mundo simulado no hay planilla: cuántos partidos más o menos, y la
  // media redonda. Los partidos contra nosotros sí son de verdad.
  return (
    <>
      <td className="num dim">≈{Math.round(t.pj / 5) * 5 || t.pj}</td>
      <td className="num">≈{Math.round(pts / t.pj)}</td>
    </>
  );
}

/** "Se fue en la T4: no se bancaba a Fulano." (el tramo cerrado en tu club, con su motivo). */
function notaDeSalida(t: TramoTrayectoria): string | null {
  if (!t.tuClub || t.hasta === undefined || !t.motivo) return null;
  const frase = motivoEnFrase(t);
  if (!frase) return null;
  return t.motivo === 'retiro' ? `Colgó las zapatillas después de la T${t.hasta}.` : `Se fue después de la T${t.hasta}: ${frase}.`;
}

export interface TramoConNota extends TramoTrayectoria {
  /** Una línea debajo del club (por qué se fue de tu club, por ejemplo). */
  nota?: string;
}

export function TrayectoriaSeccion({ tramos, vacio, enPerfil = false }: { tramos: TramoConNota[]; vacio?: string; enPerfil?: boolean }) {
  if (tramos.length === 0) {
    return vacio ? (
      <Seccion titulo="Trayectoria">
        <p className="ficha-nada">{vacio}</p>
      </Seccion>
    ) : null;
  }
  // En el perfil del mercado (más chico) entran menos renglones.
  const visibles = tramos.slice(0, enPerfil ? 4 : MAX_TRAMOS);
  const resto = tramos.length - visibles.length;
  const titulos = tramos.reduce((n, t) => n + (t.titulos?.length ?? 0), 0);
  const clubes = new Set(tramos.map((t) => t.club)).size;
  const extra = [
    `${clubes} ${clubes === 1 ? 'club' : 'clubes'}`,
    titulos > 0 ? `${titulos} ${titulos === 1 ? 'título' : 'títulos'}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const tabla = (
    <>
      <table className="ficha-tabla ficha-trayectoria">
        <thead>
          <tr>
            <th>Temporadas</th>
            <th>Club</th>
            <th className="num">PJ</th>
            <th className="num">Prom.</th>
            <th>Títulos</th>
          </tr>
        </thead>
        <tbody>
          {visibles.map((t, i) => (
            <tr key={i} className={t.tuClub ? 'tuyo' : undefined}>
              <td className="dim">{temporadasDelTramo(t)}</td>
              <td>
                {t.club}
                {t.tuClub && <span className="tray-tuyo"> · tu club</span>}
                {t.vs && t.vs[0] > 0 && (
                  <small className="tray-nota">
                    Contra nosotros: {t.vs[1] === 0 ? 'no nos anotó' : `${t.vs[1]} ${t.vs[1] === 1 ? 'punto' : 'puntos'}`} en{' '}
                    {t.vs[0] === 1 ? 'un partido' : `${t.vs[0]} partidos`}
                  </small>
                )}
                {(t.nota ?? notaDeSalida(t)) && <small className="tray-nota">{t.nota ?? notaDeSalida(t)}</small>}
              </td>
              <Numeros t={t} />
              <td className="tray-titulos">{t.titulos && t.titulos.length > 0 ? t.titulos.join(' · ') : <span className="dim">—</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {resto > 0 && (
        <p className="ficha-nota">
          Y antes, {resto === 1 ? 'un paso más' : `${resto} pasos más`}, de cuando arrancaba.
        </p>
      )}
    </>
  );
  if (enPerfil) {
    return (
      <>
        <h4 className="profile-subtitle">
          Trayectoria <span className="muted">· {extra}</span>
        </h4>
        {tabla}
      </>
    );
  }
  return (
    <Seccion titulo="Trayectoria" extra={extra}>
      {tabla}
    </Seccion>
  );
}
