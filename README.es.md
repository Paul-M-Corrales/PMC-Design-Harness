![PMC Design Harness](docs/assets/banner.svg)

# PMC Design Harness

**Marco de producción creativa y audiovisual con IA.**

[![CI](https://github.com/Paul-M-Corrales/PMC-Design-Harness/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Paul-M-Corrales/PMC-Design-Harness/actions/workflows/ci.yml)

[English](README.md) · [Catálogo](docs/CATALOG.es.md) · [Formato de escena](docs/scene-format.es.md) · [PMC Harness](https://github.com/Paul-M-Corrales/PMC-Harness)

Creado por **Paúl Matías Corrales**. Licencia MIT.

## Qué es

Un marco para que Claude Code haga videos cortos animados y de gráficos en movimiento en tu propia computadora. Agentes especialistas proponen conceptos, escriben el guion gráfico y describen la escena como datos; un motor fijo la valida, la dibuja en un navegador sin ventana, mezcla el sonido y codifica un MP4; controles técnicos y un revisor a ciegas miran el resultado.

**No genera video con un modelo de IA.** Todo lo que se ve se dibuja a partir del archivo de escena.

## Problemas que aborda

- Dejar que un modelo escriba HTML o programas libres para animar: difícil de revisar e inseguro.
- Videos con fallas técnicas (mudos, largos, texto ilegible) que solo se descubren mirándolos.
- Afirmaciones en pantalla que nadie verificó.

## Para quién es

Para quienes desarrollan, crean o enseñan y quieren piezas cortas reproducibles (explicaciones, cuentos, anuncios) sin servicios de video pagos.

## Estado de las capacidades

| Etiqueta | Capacidad |
| --- | --- |
| Implementada y verificada | Validación de escenas; render a H.264 + AAC, vertical y horizontal; personajes; texto, formas, partículas y cámara; sonido sintetizado por código; mezcla cerca de -14 LUFS; control técnico del video; controles del guion; instalador; guard |
| Verificada en Claude Code sobre Windows | Agentes y skills se descubren desde un proyecto; el guard bloquea la lectura de `.env` |
| Implementada con limitaciones | Los 6 agentes y la skill `design-pmc` (no evaluados con un modelo en vivo); lectura de legibilidad sobre el video terminado (vertical 1080×1920, OCR de Windows) y datos de zonas seguras, ambos sin comando |
| Experimental | Módulos sin comando propio (legibilidad de video, zonas seguras, grilla de pulsos, imágenes locales, revisión con modelo local, voces de Windows): cargan, pero no están probados de punta a punta |
| Planificada | Ver [Hoja de ruta](#hoja-de-ruta) |
| No disponible | Sincronía labial por fonemas, video generado por IA, actuación de voz, publicación en redes, interfaz de edición, 3D |

## Arquitectura

```mermaid
flowchart TD
  U[Vos] -->|/design-pmc| S[skill design-pmc]
  S --> C[design-creative]
  S --> W[design-scriptwriter]
  S --> D[design-director]
  D -->|escena JSON| V[validador]
  V --> R[Chrome sin ventana, cuadro por cuadro]
  A[sonido: con licencia o sintetizado] --> F[ffmpeg]
  R --> F --> M[MP4]
  M --> Q[control técnico]
  M --> K[design-critic, solo cuadros]
```

## Flujo de trabajo

```mermaid
flowchart TD
  P[Pedido] --> CO[3 a 5 conceptos] --> PI[Elegís uno]
  PI --> SB[Guion con tiempos] --> CK{controles del guion}
  CK -->|falla| SB
  CK -->|aprueba| SC[Archivo de escena] --> ST[Cuadros de prueba] --> RE[Render]
  RE --> QA[Control y revisión a ciegas] -->|máximo 2 rondas| SC
  QA --> AP[Aprueba una persona]
```

## Agentes y especialistas

| Agente | Responsabilidad |
| --- | --- |
| `design-creative` | Conceptos |
| `design-scriptwriter` | Guion gráfico con tiempos |
| `design-director` | Archivo de escena y render |
| `design-critic` | Revisión a ciegas, solo con los cuadros |
| `design-message-reviewer` | Qué entiende quien mira (opcional) |
| `design-researcher` | Referencias como hipótesis (opcional, necesita web) |

El coordinador es la sesión principal que ejecuta la skill `design-pmc`.

## Skills

| Skill | Qué hace |
| --- | --- |
| `design-pmc` | Coordina una pieza desde el pedido hasta el informe |
| `emil-design-eng` | Criterio de ingeniería de diseño para pulir interfaces |
| `review-animations` | Revisión estricta del código de animaciones (invocación explícita) |
| `improve-animations` | Auditoría de animaciones con plan de correcciones |
| `animation-vocabulary` | Pone nombre preciso a efectos de movimiento |
| `animation-performance` | Busca por qué una animación se traba |
| `break-ui` | Somete un componente a contenido extremo |
| `choreograph` | Diseña el movimiento conjunto de varios elementos |
| `mobile-native` | Hace que una app web se sienta nativa en el teléfono |

Las últimas ocho son skills sin modificar de [Emil Kowalski](https://github.com/emilkowalski/skills) (MIT). Apuntan a interfaces web, no a este motor de video. Entradas, salidas, permisos y límites: [docs/CATALOG.es.md](docs/CATALOG.es.md).

## Comandos, herramientas y motor

Se ejecutan como `node bin/pmcd.mjs <comando>`; con `--project <carpeta>` apuntan a otra carpeta.

| Comando | Qué hace |
| --- | --- |
| `pmcd doctor` | Comprueba Node, ffmpeg y el navegador |
| `pmcd validate <escena.json>` | Valida una escena sin renderizar |
| `pmcd render <escena.json> [--stills 1,2.5]` | Renderiza un MP4, o solo los cuadros pedidos |
| `pmcd storyboard <guion.json>` | Controles de tiempos y veracidad antes del render |
| `pmcd check-video <mp4> [ancho alto minS maxS]` | Control técnico de un video terminado |
| `node bin/install.mjs --target <carpeta> [--vendor] [--dry-run] [--force] [--uninstall]` | Instala en un proyecto |
| `node engine/tools/extract-frames.mjs <mp4> <prefijo> <t1> ...` | Cuadros fijos para la revisión a ciegas |
| `npm run catalog` | Regenera el catálogo |

El motor usa Node sin paquetes npm obligatorios, un navegador basado en Chromium por el protocolo DevTools y ffmpeg.

## Orquestación, memoria y aprendizaje

- Un especialista por vez, en contextos separados; solo los que la tarea necesita.
- Un módulo guarda notas de especialistas por proyecto en `brands/<marca>/data/`; las hipótesis vencen. Ningún agente lo usa automáticamente todavía.
- **No** hay aprendizaje automático.

## Guards, permisos y seguridad

`hooks/guard.mjs` (instalado como `.claude/hooks/pmc-design-guard.mjs`) bloquea la lectura de archivos secretos, `rm -rf`, `Remove-Item` recursivo, el push forzado, `git reset --hard` y `git clean -f`; pregunta antes de `git push`, de instalar o publicar con `npm`/`pnpm`/`yarn`, de `pip install`, `curl`, `wget` e `Invoke-WebRequest`. Otras formas de hacer lo mismo no se detectan. El `.claude/guard.json` del proyecto solo puede agregar reglas. Es un filtro por patrones, no un entorno aislado. Dejá activados los permisos de tu cliente. Ver [SECURITY.md](SECURITY.md).

Otros controles: las escenas son datos (sin HTML, programas ni direcciones); las imágenes salen solo de las carpetas de la marca; las fotos necesitan licencia registrada; el sonido sintetizado necesita un archivo de excepción firmado; la compuerta opcional de afirmaciones (`claims.json`, patrones en español) rechaza promesas sin verificar.

## Requisitos

- Node.js 22+
- ffmpeg en `PATH` o en `PMCD_FFMPEG`
- Chrome, Edge o Chromium (`PMCD_CHROME` si no lo encuentra)
- Claude Code, solo para los agentes y las skills
- Opcionales: Python (grilla de pulsos, imágenes locales, RapidOCR). El renderizador admite GSAP solo como biblioteca: ningún campo de escena ni comando lo usa
- Algunas skills de terceros mencionan `animate` o `animate-expo`, que no están incluidas

No se incluyen tipografías, música, fotos ni modelos.

## Instalación

```bash
git clone https://github.com/Paul-M-Corrales/PMC-Design-Harness.git
cd PMC-Design-Harness
node bin/pmcd.mjs doctor
```

En un proyecto (nuevo o existente):

```bash
node bin/install.mjs --target /ruta/al/proyecto --vendor --dry-run
node bin/install.mjs --target /ruta/al/proyecto --vendor
```

Escribe `.claude/agents`, `.claude/skills`, el guard, un manifiesto y, con `--vendor`, el motor en `.pmc-design/`. No pisa archivos distintos sin `--force` y no toca un `settings.json` existente: muestra el bloque que hay que agregar.

## Configuración

Todo es opcional: ver [.env.example](.env.example) (`PMCD_ROOT`, `PMCD_FFMPEG`, `PMCD_CHROME`, `PMCD_PYTHON`, `PMCD_SALIDA`). No hacen falta credenciales.

## Inicio rápido

```bash
node bin/pmcd.mjs validate scene-vertical.json --project examples/quickstart
node bin/pmcd.mjs render scene-vertical.json --project examples/quickstart
```

El resultado es un video de 15 segundos con dos personajes originales, texto en pantalla y sonido sintetizado, en `examples/quickstart/out/escenas/`. Tarda alrededor de uno o dos minutos en una notebook.

En Claude Code, en un proyecto donde esté instalado:

```text
/design-pmc Una animación vertical de 20 segundos que explique por qué las hojas cambian de color
```

**Antes de tu primer video propio:** el proyecto necesita `brands/<marca>/design/recursos-banco.json` (con `{"assets":[]}` alcanza para empezar) y, además, tu audio con licencia registrado ahí o un archivo de excepción de sonido que escribís vos como dueño del proyecto. Ver [formato de escena](docs/scene-format.es.md#sound-sonido). Sin eso solo se pueden producir cuadros fijos.

## Ejemplos y casos de uso

- Escenas [vertical](examples/quickstart/scene-vertical.json) y [horizontal](examples/quickstart/scene-horizontal.json).
- Cuentos cortos, explicaciones, material de clase, anuncios de producto.
- Piezas largas: varias escenas unidas con ffmpeg.

## Claude Code local y en la nube

| Entorno | Estado |
| --- | --- |
| Local, Windows 11 | Pruebas aprobadas, renders verificados |
| Motor e instalador en Linux y macOS (GitHub Actions, Node 22 y 24) | Las pruebas pasan, con un render real. Sin voces ni OCR de Windows |
| Claude Code en Linux o macOS | No verificado |
| Claude Code en la web | No verificado. El entorno necesita ffmpeg y un navegador |

## Uso junto con PMC Harness

Son repositorios independientes. Instalá ambos en un proyecto: `/pmc` gestiona el trabajo y `/design-pmc` produce las piezas. Ninguno importa al otro y cada uno trae su guard. Ver [docs/architecture.md](docs/architecture.md).

## Pruebas

```bash
npm test
npm run catalog:check
```

Versión 0.1.1, [GitHub Actions](https://github.com/Paul-M-Corrales/PMC-Design-Harness/actions/workflows/ci.yml): 21 pruebas, 0 fallos, con un render real, en Ubuntu, Windows y macOS con Node 22 y 24.

## Actualización y vuelta atrás

- **Actualizar:** `git pull` y volver a ejecutar el instalador. Los archivos que editaste se informan, no se pisan.
- **Volver atrás:** `git checkout <etiqueta>` en el arnés y reinstalar.
- **Desinstalar:** `node bin/install.mjs --target <proyecto> --uninstall` (conserva lo que modificaste; el bloque de configuración se quita a mano).

## Solución de problemas

| Síntoma | Qué revisar |
| --- | --- |
| Falta `ffmpeg` | Instalalo o definí `PMCD_FFMPEG` |
| Falta `browser` | Definí `PMCD_CHROME` |
| "no hay una excepción de sonido" | El sonido sintetizado necesita `excepcion-sonido.json`: [formato de escena](docs/scene-format.es.md#sound-sonido) |
| "campo no admitido" | La escena tiene un campo desconocido |

## Limitaciones

- Escenas de 8 a 40 segundos.
- La legibilidad y las zonas seguras suponen vertical 1080×1920.
- La boca solo abre y cierra con tiempos; no hay sincronía labial.
- Las escenas no llevan pista de voz.
- Las claves de la escena, los identificadores del código, muchos mensajes y los patrones de afirmaciones están en español.
- Ningún control decide si la pieza es buena. Una persona la escucha y la aprueba.
- La prueba de render de punta a punta se colgó una vez en CI (Ubuntu, Node 22) y pasó al repetirla. No se conoce la causa: si un render no termina, detenelo y volvé a ejecutarlo.

## Costos externos

Gratuito y local. Claude Code requiere tu propia suscripción o acceso por API. Las herramientas que agregues tienen sus licencias y condiciones: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Revisalas antes de un uso comercial.

## Hoja de ruta

Verificar Claude Code en Linux, macOS y la nube; pista de voz con un motor local de texto a voz; sincronía labial por fonemas; zonas seguras para video horizontal; comando para el control de legibilidad; más personajes de ejemplo. Son intenciones, no compromisos.

## Contribuir, licencias y autoría

[CONTRIBUTING.md](CONTRIBUTING.md) · [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) · [CHANGELOG.md](CHANGELOG.md) · [Procedencia](docs/PROVENANCE.md)

[MIT](LICENSE), Copyright (c) 2026 Paúl Matías Corrales. Las skills incluidas de terceros conservan su licencia MIT.
