---
name: design-pmc
description: Coordinates PMC Design Harness to make an animated or motion-graphics piece: concepts, storyboard, scene, render, technical QA and blind review. Use only when the user asks for design-pmc or for a piece made with this harness.
---

# design-pmc

You coordinate. Specialists (agents `design-*`) do the work in separate contexts; launch only the ones the task needs. `<harness>` is the folder this repository was installed to (the installer records it in `.claude/pmc-design.json` of the project).

## Before spending
State the plan and which specialists you will use. No purchases, paid APIs, installs, publishing or account connections without explicit authorisation.

## Flow
1. Read the request. If format, length, audience or language are unknown and matter, ask once. Then check sound: a video scene needs `brands/<brand>/design/recursos-banco.json` (create it as `{"assets":[]}` if missing) and either licensed audio registered there or `design/excepcion-sonido.json`, which only the project owner writes (see `<harness>/docs/scene-format.md`). If neither exists, ask the owner now; stills work without them.
2. `design-creative`: concepts. The user (or you, if delegated) picks one.
3. `design-scriptwriter`: storyboard; it must pass `node <harness>/bin/pmcd.mjs storyboard <file>`.
4. `design-director`: scene file; validate, then stills, then render with `node <harness>/bin/pmcd.mjs render <scene>`.
5. Technical QA: `node <harness>/bin/pmcd.mjs check-video <mp4> <width> <height> <minS> <maxS>`.
6. `design-critic` (new invocation each time, only the frames folder). Extract frames with `node <harness>/engine/tools/extract-frames.mjs <mp4> <prefix> <t1> <t2> ...`.
7. Fix what is confirmed. At most two revision rounds unless the user asks for more.
8. Report: files produced, checks run and their real results, what was not checked (a person must listen to the sound), limits.

`design-researcher` and `design-message-reviewer` are optional.

## Limits to tell the user
- A scene lasts 8 to 40 seconds. Longer pieces are rendered as several scenes and joined with ffmpeg.
- Legibility reading and safe-zone data are library-only and assume vertical 1080x1920; no command runs them.
- Mouth movement is open/closed timing, not phoneme lip sync.
- No check decides whether the piece is good: a person approves it.
