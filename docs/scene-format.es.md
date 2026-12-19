# Formato de escena `pmcd.scene/1`

[English](scene-format.md)

Una escena son datos, no código. Describís personajes, formas, texto, animación, cámara y sonido en JSON; un programa fijo la valida y la dibuja. La entrada no puede contener HTML, CSS, expresiones ni direcciones. Los campos desconocidos se rechazan.

Los nombres de los campos están en español.

```bash
node bin/pmcd.mjs validate examples/quickstart/scene-horizontal.json --project examples/quickstart
node bin/pmcd.mjs render   scene-horizontal.json --project examples/quickstart --stills 1,7
node bin/pmcd.mjs render   scene-horizontal.json --project examples/quickstart
```

Las rutas de escena se resuelven contra la carpeta del proyecto (`--project`, `PMCD_ROOT` o la carpeta actual).

## Estructura del proyecto

```
<project>/
  brands/<brand>/
    design/recursos-banco.json    obligatorio: registro de licencias de fotos y audio
    design/excepcion-sonido.json  solo para sonido sintetizado por código
    design/claims.json            opcional: {"enabled": true} activa el control de afirmaciones
    design/logo/ banco/ capturas*/ imágenes que la escena puede usar
    assets/                       imágenes y SVG generados de personajes
    assets/fonts/Geist-{400,600,800}.ttf   tipografía de marca opcional
  assets/fuentes-libres/registro.json      registro de tipografías opcional
  out/                            resultados
```

## Nivel superior

| Campo | Significado | Límites |
| --- | --- | --- |
| `format` | debe ser `pmcd.scene/1` | obligatorio |
| `brand` | carpeta dentro de `brands/` | `a-z 0-9 _ -`, hasta 40 |
| `id` | nombre de la escena y de la carpeta de salida | minúsculas, números, guiones |
| `seconds` | duración | 8 a 40 |
| `lienzo` | lienzo `{ancho, alto}` | pares, 360 a 3840; por defecto 1080×1920 |
| `fondo` | fondo, colores `[arriba, abajo]` | `#rrggbb` o `#rrggbbaa` |
| `objetos` | objetos, se dibujan en orden | 1 a 400 |
| `camara` | claves de cámara `{t, x, y, z, r}`; `z` es zoom | hasta 40; `z` 0,3 a 6 |
| `cortes` | tiempos de corte en segundos | hasta 20 |
| `sonido` | sonido, ver abajo | obligatorio salvo `imagen` |
| `experimento` | `true` permite sonido sintetizado | opcional |
| `imagen` | `true` para una imagen fija (sin `sonido`) | opcional |
| `grano`, `vineta` | grano 0 a 0,4 y viñeta 0 a 1 | opcional |

## Objetos

Campos comunes: `tipo`, `x`, `y`, `escala`, `giro` (grados), `opacidad`, `desde`/`hasta` (segundos visibles), `fijo` (ignora la cámara), `anim`, `vaiven` (`{x,y,r,periodo}`), `estirar` (`{x,y}`), `protegido` (`accion` o `marca`), `desenfoque`, `sombra` (`{dx,dy,blur,color}`), `mezcla` (modo de fusión), `revelado` (`{dir}`: `izquierda`, `derecha`, `arriba`, `abajo`).

Las formas aceptan además `relleno`, `borde`, `grosor`, `brillo` y `degradado` (`{tipo: lineal|radial, colores: 2 a 4, angulo}`).

| `tipo` | Campos propios |
| --- | --- |
| `grupo` (grupo) | `hijos` hasta 4 niveles |
| `rect` | `ancho`, `alto`, `radio` |
| `elipse` (elipse) | `rx`, `ry` |
| `trazo` (trazo) | `d`: solo comandos SVG y números |
| `texto` (texto) | `texto` (1 a 160 caracteres), `tamano` (30 a 220), `peso` (400, 600, 800), `alineacion` (`izquierda`, `centro`, `derecha`), `fuente`, `interletrado`, `contorno`, `extrusion` |
| `imagen` (imagen) | `src`, `ancho`, `alto`, `radio`, `recorte` (recorte `{x,y,w,h}` en píxeles de origen) |
| `panel3d` | panel inclinado: campos de imagen más `perspectiva`, `reflejo`, `rx`, `ry` |
| `luz` (luz) | `r`, `color` |
| `particulas` (partículas) | `n` (1 a 150), `semilla`, `modo` (`explosion`, `flotar`, `lluvia`), `forma`, `tam`, `colores`, `velocidad`, `gravedad`, `vida`, `area`, `brillo` |

Las rutas de imagen son relativas, dentro de `brands/<marca>/{assets,design/logo,design/banco,design/capturas*}`, y deben existir. Una foto de `design/banco` además necesita licencia registrada y SHA-256 coincidente. Una captura de `design/capturas*` exige un rótulo visible con `datos de ejemplo`.

`fuente` es `geist`, `anton`, `bebas`, `playfair`, `grotesk` o `archivo`. No se incluyen tipografías: sin ellas se usa la del sistema.

### Claves de animación

`anim` es una lista de hasta 40 claves `{t, curva, ...}` con `x`, `y`, `s`, `sx`, `sy`, `r`, `o` (opacidad), `b` (desenfoque), `rv` (revelado), `ls` (interletrado), `rx`, `ry`. `curva` es `lineal`, `suave`, `salida` (por defecto) o `rebote`.

### Personajes

```json
{ "tipo": "personaje", "nombre": "lumo", "x": 576, "y": 670, "alto": 670,
  "tramos": [{ "t0": 0, "t1": 5, "gesto": "senala", "cara": "sorpresa", "habla": 2.4 }] }
```

El elenco original incluido es `lumo` y `pipa`. Cada `tramo` (hasta 12) define:

- `gesto`: `quieto`, `senala`, `papel`, `pulgar`
- `cara`: `feliz`, `duda`, `sorpresa`, `preocupado`
- `habla`: segundos de movimiento de boca, 0 a 8

La boca abre y cierra por tiempo. **No** es sincronía labial por fonemas.

## Sound (sonido)

```json
"sonido": {
  "musica":   { "id": "exp-musica-3", "desde": 0, "volumen": 0.45 },
  "ambiente": [{ "id": "exp-riser-2", "t0": 0, "t1": 2, "volumen": 0.3 }],
  "efectos":  [{ "id": "exp-pop-1", "t": 0.3, "rol": "texto" }]
}
```

`musica` es obligatoria en video. Hasta 6 entradas de `ambiente` y 60 `efectos`. Hay dos fuentes:

1. **Tu audio con licencia**, anotado en `brands/<marca>/design/recursos-banco.json` con `id`, `kind: "audio"`, `file` (relativo al proyecto) y `sha256`. El audio que exige atribución se rechaza.
2. **Sonido sintetizado por código**, ids `exp-<tipo>-<semilla>` con tipo `pop`, `whoosh`, `click`, `riser`, `ding` o `musica`. Requiere `"experimento": true` y un `design/excepcion-sonido.json` firmado y vigente:

```json
{ "format": "pmcd.excepcion-sonido/1", "autorizada_por": "propietario",
  "alcance": "experimento", "solo_instrumental": true, "vigente_hasta": "2099-12-31" }
```

La excepción es una decisión humana: la escribe quien es dueño del proyecto, no un agente. El resultado sintetizado va a `out/escenas/experimento-<id>/`.

Las escenas no llevan pista de voz. La narración y el diálogo se producen y mezclan aparte.

## Salida

`out/escenas/<id>/` (o `PMCD_SALIDA`) guarda el MP4 (H.264 + AAC, 30 cuadros por segundo), la mezcla y, con `--stills`, un JPG por tiempo pedido.

## Límites

- Una escena dura de 8 a 40 segundos. Las piezas largas se hacen con varias escenas unidas con ffmpeg.
- La lectura de legibilidad y las zonas seguras son solo biblioteca y suponen 1080×1920; ningún comando las ejecuta.
- Los mensajes de error nombran el campo que falla.
