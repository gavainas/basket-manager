import { useState } from 'react';
import { APPEARANCE_VARIANTS } from '../game/appearance';
import type { Personality } from '../game/types';
import { usarCapasDePrueba } from '../arte/capasDePrueba';
import { CLUB_COLORS } from '../data/worldData';
import { Avatar } from './Avatar';
import { Busto } from './Busto';

// Pantalla de validación del generador de retratos (solo desarrollo).
// Se abre navegando a /#retratos — no es accesible desde el juego.

const NAMES = [
  'El Colo', 'Marcos', 'Tuli', 'Gordo Dani', 'Seba', 'El Profe',
  'Nico', 'Tano', 'Lucho', 'El Ruso', 'Fede', 'Chino',
  'Pablo', 'El Flaco', 'Maxi', 'Turco', 'Agus', 'Beto',
  'Damián', 'El Pela', 'Gonza', 'Negro Ale', 'Rama', 'Doctor',
  'Cristian', 'El Pibe', 'Mati', 'Vasco', 'Leo', 'El Mudo',
  'Javi', 'Peti', 'Emi', 'Don Osvaldo', 'Kevin', 'El Primo',
];

const JERSEYS = ['#f08c2e', '#4ea8de', '#3ddc84', '#d95d5d', '#9d6fd6', '#e0c14e'];

const ARQUETIPOS: Personality[] = ['competitivo', 'cumplidor', 'leal', 'mercenario', 'protagonista', 'social', 'talentoso_informal', 'veterano'];

// La galería es la mesa de prueba del retrato por capas (P0-20): acá las capas
// de prueba hechas en código van siempre prendidas.
usarCapasDePrueba();

export function AvatarGallery() {
  const [batch, setBatch] = useState(0);

  const combos = Object.values(APPEARANCE_VARIANTS).reduce((acc, n) => acc * n, 1);
  const players = NAMES.map((name, i) => ({
    name,
    seed: `retrato-${batch}-${i}`,
    age: 18 + ((i * 7 + batch * 5) % 27) + (i % 9 === 0 ? 8 : 0),
    jersey: JERSEYS[i % JERSEYS.length],
  }));

  return (
    <div className="app-shell">
      <div className="topbar">
        <span className="club-name">🏀 Retratos — validación del generador</span>
        <div className="spacer" />
        <button onClick={() => setBatch((b) => b + 1)}>Otra tanda</button>
        <button onClick={() => { window.location.hash = ''; window.location.reload(); }}>Volver al juego</button>
      </div>

      <p className="muted">
        {NAMES.length} jugadores derivados de seeds distintas. Mismo encuadre, edad sesgando canas,
        calvicie y arrugas. Combinaciones teóricas del sistema: ~{combos.toExponential(1).replace('e+', ' × 10^')}.
      </p>

      <h2 className="section-title">Capas: la camiseta del club (prueba hecha en código)</h2>
      <p className="muted">
        Los ocho retratos de arquetipo con la capa de camiseta de prueba (un polígono en SVG teñido en modo color), en
        dos clubes. Con el arte de capas, la camiseta es una máscara de cada retrato y calza; esto sólo prueba que la
        receta tiñe por club. En el juego se prende con <code>?capas=prueba</code> en la URL.
      </p>
      {[0, 1].map((i) => (
        <div key={i} className="size-row" style={{ alignItems: 'flex-end' }}>
          {ARQUETIPOS.map((a) => (
            <div key={a} style={{ textAlign: 'center' }}>
              <Busto seed={`capas-${a}`} personality={a} camiseta={CLUB_COLORS[i][0]} />
              <div className="muted">{a.replace('_informal', '')}</div>
            </div>
          ))}
        </div>
      ))}

      <h2 className="section-title">Lectura en distintos tamaños</h2>
      <div className="size-row">
        {[24, 32, 42, 64, 96].map((s) => (
          <div key={s} style={{ textAlign: 'center' }}>
            <div className="avatar" style={{ width: s, height: s }}>
              <Avatar seed={`retrato-${batch}-0`} age={34} size={s} />
            </div>
            <div className="muted">{s}px</div>
          </div>
        ))}
      </div>

      <h2 className="section-title">Tanda {batch + 1}</h2>
      <div className="gallery-grid">
        {players.map((p) => (
          <div key={p.seed} className="gallery-tile">
            <div className="avatar">
              <Avatar seed={p.seed} age={p.age} jersey={p.jersey} title={p.name} />
            </div>
            <div className="g-name">{p.name}</div>
            <div className="g-age">{p.age} años</div>
          </div>
        ))}
      </div>
    </div>
  );
}
