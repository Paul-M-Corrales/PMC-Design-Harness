# Catálogo

[English](CATALOG.md) (se genera desde las definiciones reales; esta versión en español se mantiene a mano).

## Agentes (6)

| Agente | Qué hace | Cuándo | Entradas | Salidas | Permisos | Límites |
| --- | --- | --- | --- | --- | --- | --- |
| `design-creative` | Explora conceptos | Antes del guion | Pedido, público, material | 3 a 5 conceptos | Read, Write, Edit, Glob, Grep | No sabe si una idea va a funcionar |
| `design-scriptwriter` | Guion con tiempos | Elegido el concepto | Concepto | Guion JSON | Read, Write, Edit, Bash, Glob, Grep | Patrones de veracidad en español |
| `design-director` | Escena y render | Guion aprobado | Guion, material | Escena, cuadros, MP4 | Read, Write, Edit, Bash, Glob, Grep | Escenas de 8 a 40 s |
| `design-critic` | Revisión a ciegas | Después de cada render | Carpeta de cuadros | Dos lecturas puntuadas | Read, Glob | La ceguera es por instrucción; no oye |
| `design-message-reviewer` | Qué se entiende | Piezas que deben convencer o explicar | Guion | Revisión de 1 a 5 | Read, Write | No es una prueba con personas |
| `design-researcher` | Referencias | Con web autorizada | Tema | Señales como hipótesis | Read, Write, WebSearch | Son hipótesis |

## Skills (9)

| Skill | Qué hace | Origen |
| --- | --- | --- |
| `design-pmc` | Coordina una pieza completa | Propia |
| `emil-design-eng` | Criterio de ingeniería de diseño | Emil Kowalski, MIT |
| `review-animations` | Revisión estricta de animaciones | Emil Kowalski, MIT |
| `improve-animations` | Auditoría con plan de correcciones | Emil Kowalski, MIT |
| `animation-vocabulary` | Vocabulario de movimiento | Emil Kowalski, MIT |
| `animation-performance` | Rendimiento de animaciones | Emil Kowalski, MIT |
| `break-ui` | Pruebas de interfaz con datos extremos | Emil Kowalski, MIT |
| `choreograph` | Movimiento de varios elementos | Emil Kowalski, MIT |
| `mobile-native` | Web que se siente nativa en el teléfono | Emil Kowalski, MIT |

Las skills de terceros están sin modificar y en inglés. El comportamiento de los agentes con un modelo en vivo no está evaluado.
