# Retratos por capas: el brief para pegarle a ChatGPT — 2026-12-30

Versión para ChatGPT del brief de la Puerta 3
([`2026-09-08-puerta3-lamina-por-capas.md`](2026-09-08-puerta3-lamina-por-capas.md)).
El estilo, los prompts y las medidas son los del brief original, que no cambian. Lo único
que cambia es que acá no se nombran herramientas del repo y se agregan las instrucciones para
trabajar en un chat.

**Antes de arrancar, adjuntale a ChatGPT dos imágenes:**
- `public/portada.webp`, como referencia de estilo;
- uno o dos retratos actuales (`public/arte/p-veterano.webp`, `public/arte/p-social.webp`),
  para que vea el tamaño y el encuadre que ya usa el juego.

---

## Mensaje 1: el contexto (pegar tal cual)

> Vamos a hacer retratos de jugadores para un videojuego de gestión de un club de básquet
> amateur de barrio. El juego **arma cada cara combinando piezas sueltas** (capas)
> superpuestas: una base con la cara, y encima el pelo, la barba y la camiseta. Por eso cada
> pieza tiene que calzar **exactamente** sobre la base: mismo encuadre, misma posición y
> mismo tamaño en todas las imágenes.
>
> Reglas para **todas** las imágenes:
> - Cuadrado de **1024×1024**, **fondo transparente** (PNG con alfa).
> - Cabeza y hombros, **de frente**, centrado.
> - **Ojos en la línea del 42 % del alto** de la imagen y **barbilla en el 72 %**.
> - Estilo: ilustración 2D de película animada, relleno plano sin contorno, dos tonos de
>   sombra por forma como máximo, sin degradados ni textura ni 3D, paleta cálida saturada,
>   caricatura cálida de una persona específica de un club de básquet amateur de barrio,
>   cabeza levemente agrandada. **Mismo estilo que la imagen de referencia adjunta**
>   (la portada).
> - En las piezas (pelo, barba, camiseta), **todo lo que no es la pieza va transparente**.
>
> Primero vamos a hacer una prueba chica para ver si las piezas calzan. Esperá mi
> confirmación entre imagen e imagen.

## Paso 1: la prueba de registro (6 imágenes)

Es para comprobar si las capas calzan antes de hacer el lote entero. Pedí las imágenes de a
una, en este orden.

**1. La base** (`base-ovalada-medio`):

> Hombre adulto de cara ovalada y tono de piel medio, sin pelo y sin barba (cabeza rapada
> lisa para apoyar piezas encima), expresión neutra con la boca cerrada, cuello y hombros con
> una camiseta de básquet lisa gris. Ojos a la altura del 42 % de la imagen, barbilla al 72 %.
> Fondo transparente, 1024×1024.

Cuando la base te guste, **adjuntala de nuevo en cada mensaje siguiente** y decile: "usá esta
base como referencia exacta de posición".

**2 a 4. Tres pelos** (`pelo-rulos`, `pelo-corto`, `pelo-entradas`):

> Solo el pelo de esta misma cabeza (la base adjunta), en la misma posición exacta: rulos
> cortos y tupidos, castaño oscuro, con la línea de nacimiento en la frente donde la tiene la
> referencia. Todo lo demás transparente. 1024×1024.

Para los otros dos, cambiá la descripción por "corto prolijo" y por "con entradas marcadas".

**5 y 6. Dos barbas** (`barba-candado`, `barba-completa`):

> Solo el vello facial de esta misma cara (la base adjunta), en la misma posición exacta:
> candado prolijo castaño oscuro. Todo lo demás transparente. 1024×1024.

Para la otra, cambiá por "barba completa".

**Cómo me lo pasás:** bajá los 6 PNG con esos nombres y subilos al repo en
`public/arte/retrato/prueba/`, o mandámelos por acá. Yo los superpongo en el juego, a los
tamaños en que se ven (24, 48 y 96 px), y te muestro si calzan.

> **Ojo con un riesgo:** a las IA de imágenes les cuesta repetir la posición exacta entre
> imágenes. Si el pelo "flota" o queda corrido, no sigas con el paso 2. El plan B son
> **retratos enteros** (cada jugador una imagen completa) con la camiseta aparte para
> teñirla.

## Paso 2: el lote completo (solo si el paso 1 calza)

Mismas reglas y mismo método: la base `ovalada-medio` va adjunta como referencia en cada pieza.

| Capa | Cuántas | Nombres de archivo |
| --- | --- | --- |
| Base (cara + cuello + hombros con camiseta lisa gris) | 12 | `base-<forma>-<tono>`: formas `ovalada`, `redonda` ("cara redonda y cachetona"), `cuadrada` ("mandíbula cuadrada y cuello ancho"), `alargada` ("cara alargada y fina") × tonos `claro`, `medio`, `oscuro` |
| Expresión (solo ojos, cejas y boca) | 4 | `expresion-neutra`, `expresion-sonrisa` ("sonrisa franca"), `expresion-bronca` ("bronca contenida con el ceño fruncido"), `expresion-cansado` ("cansancio con los párpados caídos") |
| Pelo | 8 | `pelo-rapado`, `pelo-corto`, `pelo-tupido`, `pelo-rulos`, `pelo-despeinado`, `pelo-entradas`, `pelo-pelado` ("pelado con pelo solo a los costados"), `pelo-canoso` ("canoso corto") |
| Barba | 5 | `barba-bigote`, `barba-candado`, `barba-completa`, `barba-desprolija`, `barba-chivita` |
| Camiseta | 2 | `camiseta-lisa`, `camiseta-con-numero` (con el 7 en el pecho). **Color blanco liso**: el juego la tiñe con los colores del club |

Prompt de la expresión:

> Solo los ojos, las cejas y la boca de esta misma cara, en la misma posición exacta, con
> expresión de <…>. Todo lo demás transparente. 1024×1024.

Prompt de la camiseta:

> Solo la camiseta de básquet sobre estos mismos hombros, en la misma posición exacta, color
> blanco liso para teñir después (<sin número / con el número 7 en el pecho>). Todo lo demás
> transparente. 1024×1024.

Son 31 piezas en total, que dan más de 2.500 caras distintas.

## Qué no entra en este lote

- Accesorios (vincha, lentes, aro, curita): van en un segundo lote, si este se aprueba.
- Cuerpo entero.
- Los ocho retratos actuales (`p-*.webp`) siguen en el juego hasta que apruebes el sistema
  nuevo. No se reemplaza nada automáticamente.

## Después

Yo me encargo de convertir los PNG a WebP, de componerlos según la apariencia de cada
jugador y de pintar la camiseta con los colores del club. Antes de reemplazar nada, te
muestro una lámina de 12 caras armadas para que la apruebes. La pregunta para aprobarla:
*¿Quiero pasar muchas horas viendo a estos personajes?*
