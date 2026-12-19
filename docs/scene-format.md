# Scene format `pmcd.scene/1`

[Español](scene-format.es.md)

A scene is data, not code. You describe characters, shapes, text, animation, camera and sound in JSON; a fixed program validates it and draws it. The input cannot contain HTML, CSS, expressions or URLs. Unknown fields are rejected.

Field names are in Spanish. The tables below give their meaning.

```bash
node bin/pmcd.mjs validate examples/quickstart/scene-horizontal.json --project examples/quickstart
node bin/pmcd.mjs render   scene-horizontal.json --project examples/quickstart --stills 1,7
node bin/pmcd.mjs render   scene-horizontal.json --project examples/quickstart
```

Scene file paths are resolved against the project directory (`--project`, `PMCD_ROOT` or the current directory).

## Project layout

```
<project>/
  brands/<brand>/
    design/recursos-banco.json    required: licence registry of photos and audio
    design/excepcion-sonido.json  required only for code-synthesized sound
    design/claims.json            optional: {"enabled": true} turns on the claim gate
    design/logo/ banco/ capturas*/ images a scene may use
    assets/                       images and generated character SVGs
    assets/fonts/Geist-{400,600,800}.ttf   optional brand font
  assets/fuentes-libres/registro.json      optional font registry
  out/                            results
```

## Top level

| Field | Meaning | Limits |
| --- | --- | --- |
| `format` | must be `pmcd.scene/1` | required |
| `brand` | folder under `brands/` | `a-z 0-9 _ -`, up to 40 |
| `id` | scene name, names the output folder | lowercase, digits, hyphens |
| `seconds` | duration | 8 to 40 |
| `lienzo` | canvas `{ancho, alto}` (width, height) | even numbers, 360 to 3840; default 1080×1920 |
| `fondo` | background, `[top, bottom]` colors | `#rrggbb` or `#rrggbbaa` |
| `objetos` | objects, drawn in order | 1 to 400 |
| `camara` | camera keys `{t, x, y, z, r}`; `z` is zoom | up to 40; `z` 0.3 to 6 |
| `cortes` | cut times in seconds | up to 20 |
| `sonido` | sound, see below | required unless `imagen` |
| `experimento` | `true` to allow code-synthesized sound | optional |
| `imagen` | `true` for a still image (no `sonido`) | optional |
| `grano`, `vineta` | film grain 0 to 0.4, vignette 0 to 1 | optional |

## Objects

Common fields: `tipo` (type), `x`, `y`, `escala` (scale), `giro` (rotation, degrees), `opacidad`, `desde`/`hasta` (visible from/until, seconds), `fijo` (ignores the camera), `anim`, `vaiven` (oscillation `{x,y,r,periodo}`), `estirar` (stretch `{x,y}`), `protegido` (`accion` or `marca`), `desenfoque` (blur), `sombra` (shadow `{dx,dy,blur,color}`), `mezcla` (blend mode), `revelado` (wipe `{dir}`: `izquierda`, `derecha`, `arriba`, `abajo`).

Shapes also accept `relleno` (fill), `borde` (stroke), `grosor` (stroke width), `brillo` (glow) and `degradado` (`{tipo: lineal|radial, colores: 2 to 4, angulo}`).

| `tipo` | Own fields |
| --- | --- |
| `grupo` (group) | `hijos` (children), up to 4 levels |
| `rect` | `ancho`, `alto`, `radio` |
| `elipse` (ellipse) | `rx`, `ry` |
| `trazo` (path) | `d`: SVG path commands and numbers only |
| `texto` (text) | `texto` (1 to 160 characters), `tamano` (30 to 220), `peso` (400, 600, 800), `alineacion` (`izquierda`, `centro`, `derecha`), `fuente`, `interletrado`, `contorno`, `extrusion` |
| `imagen` (image) | `src`, `ancho`, `alto`, `radio`, `recorte` (crop `{x,y,w,h}` in source pixels) |
| `panel3d` | tilted panel: the image fields plus `perspectiva`, `reflejo`, `rx`, `ry` |
| `luz` (light) | `r`, `color` |
| `particulas` (particles) | `n` (1 to 150), `semilla` (seed), `modo` (`explosion`, `flotar`, `lluvia`), `forma`, `tam`, `colores`, `velocidad`, `gravedad`, `vida`, `area`, `brillo` |

Image paths must be relative, inside `brands/<brand>/{assets,design/logo,design/banco,design/capturas*}`, and exist. A photo from `design/banco` must also be registered with a licence and a matching SHA-256. A screenshot from `design/capturas*` requires an on-screen label containing `datos de ejemplo` (sample data).

`fuente` is one of `geist`, `anton`, `bebas`, `playfair`, `grotesk`, `archivo`. No font files ship with this repository: without them the system font is used.

### Animation keys

`anim` is a list of up to 40 keys `{t, curva, ...}` with any of `x`, `y`, `s`, `sx`, `sy`, `r`, `o` (opacity), `b` (blur), `rv` (reveal), `ls` (letter spacing), `rx`, `ry`. `curva` is `lineal`, `suave` (ease in-out), `salida` (ease out, default) or `rebote` (overshoot).

### Characters

```json
{ "tipo": "personaje", "nombre": "lumo", "x": 576, "y": 670, "alto": 670,
  "tramos": [{ "t0": 0, "t1": 5, "gesto": "senala", "cara": "sorpresa", "habla": 2.4 }] }
```

The bundled original cast is `lumo` and `pipa`. Each `tramo` (segment, up to 12) sets:

- `gesto`: `quieto` (idle), `senala` (point), `papel` (hold a note), `pulgar` (thumbs up)
- `cara`: `feliz`, `duda`, `sorpresa`, `preocupado`
- `habla`: seconds of mouth movement, 0 to 8

Mouth movement is timed open and close. It is **not** phoneme lip sync.

## Sound

```json
"sonido": {
  "musica":   { "id": "exp-musica-3", "desde": 0, "volumen": 0.45 },
  "ambiente": [{ "id": "exp-riser-2", "t0": 0, "t1": 2, "volumen": 0.3 }],
  "efectos":  [{ "id": "exp-pop-1", "t": 0.3, "rol": "texto" }]
}
```

`musica` is required for video. Up to 6 `ambiente` entries and 60 `efectos`. There are two sources:

1. **Your own licensed audio**, listed in `brands/<brand>/design/recursos-banco.json` with `id`, `kind: "audio"`, `file` (relative to the project) and `sha256`. Audio that requires attribution is refused.
2. **Code-synthesized sound**, ids `exp-<type>-<seed>` with type `pop`, `whoosh`, `click`, `riser`, `ding` or `musica`. It needs `"experimento": true` and a signed, unexpired `design/excepcion-sonido.json`:

```json
{ "format": "pmcd.excepcion-sonido/1", "autorizada_por": "propietario",
  "alcance": "experimento", "solo_instrumental": true, "vigente_hasta": "2099-12-31" }
```

The exception is a deliberate human decision: the project owner writes it, an agent should not. Synthesized output goes to `out/escenas/experimento-<id>/`.

Scenes carry no voice track. Narration and dialogue have to be produced and mixed separately.

## Output

`out/escenas/<id>/` (or `PMCD_SALIDA`) holds the MP4 (H.264 + AAC, 30 fps), the audio mix, and for `--stills` one JPG per requested time.

## Limits

- One scene lasts 8 to 40 seconds. Longer pieces mean rendering several scenes and joining them with ffmpeg yourself.
- Legibility reading and safe-zone data are library-only and assume a 1080×1920 canvas; no command runs them.
- Error messages are in Spanish and name the offending field.
