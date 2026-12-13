import React from 'react';
import ReactDOM from 'react-dom/client';

// Tipografía empaquetada, no del sistema: el juego va a Steam y no puede
// depender de lo que tenga instalada cada PC. Barlow y Barlow Condensed son SIL
// OFL y viajan con el build (ver --font-ui y --font-display en styles.css).
// Solo el subconjunto latino, solo los pesos que usa el CSS: 700 existe en
// las dos porque botones, chips y <strong> piden negrita y sin el archivo el
// navegador la inventa engrosando la 600.
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
// La voz manuscrita (Art Bible §6), sólo 700: títulos de planilla y notas.
import '@fontsource/caveat/latin-700.css';

// Las hojas globales van ANTES que App: así el CSS propio de cada pantalla
// (importado desde su componente) llega después en la cascada y la pisa sin
// pelear por especificidad.
import './styles.css';
import './ui/v1.css';
import App from './App';
import { aplicarOpciones } from './ui/opciones';

// Las Opciones (menos movimiento) se aplican antes del primer cuadro.
aplicarOpciones();

const root = ReactDOM.createRoot(document.getElementById('root')!);

/**
 * Las dos pantallas de validación (`/#retratos` y `/#escudos`, ver
 * design/AVATAR_SYSTEM.md y design/SISTEMA_VISUAL.md) se eligen acá y no
 * adentro de App, por dos razones:
 *
 * - **Se cargan sólo si se piden.** Con `import()` quedan en su propio chunk:
 *   son pantallas de desarrollo y no tienen por qué viajar en el bundle que
 *   descarga el que entra a jugar.
 * - **Adentro de App eran un `return` condicional antes de la mitad de los
 *   hooks**: si el hash cambiaba en caliente, el orden de hooks cambiaba y
 *   React lo hubiera cortado. Acá no hay hooks de por medio.
 */
const galerias: Record<string, () => Promise<() => React.JSX.Element>> = {
  '#retratos': () => import('./ui/AvatarGallery').then((m) => m.AvatarGallery),
  '#escudos': () => import('./ui/CrestGallery').then((m) => m.CrestGallery),
};

/* Cambiar el hash no vuelve a ejecutar esto, así que escribir `#retratos` en
   la barra y dar Enter no hacía nada (tampoco antes, cuando la decisión vivía
   en App: el hash no dispara un render). El juego no usa el hash para nada
   más, así que recargar es la respuesta simple y predecible. */
window.addEventListener('hashchange', () => window.location.reload());

const abrirGaleria = galerias[window.location.hash];
if (abrirGaleria) {
  abrirGaleria().then((Galeria) => {
    root.render(
      <React.StrictMode>
        <Galeria />
      </React.StrictMode>
    );
  });
} else {
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}
