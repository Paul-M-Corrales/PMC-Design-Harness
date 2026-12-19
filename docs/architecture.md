# Architecture

## Layers

```text
agents/, skills/     instructions for Claude Code: who does what
bin/                 command line (pmcd) and installer
engine/video/        scene validation, drawing, sound, technical QA
engine/design/       storyboard and honesty rules
engine/memory/       per-project specialist notes
hooks/guard.mjs      tool-call filter
```

## Main decisions

- **The model writes data, a fixed program draws it.** A scene cannot carry code, so a bad scene fails validation and runs nothing.
- **Frame-exact rendering.** The browser is asked for each frame time, so output does not depend on machine speed.
- **The project owns its assets.** Everything is read from the project folder (`PMCD_ROOT`), never from the installation.
- **No required npm packages.** ffmpeg and a browser are external tools you install.

## Relationship with PMC Harness

The two are separate repositories with separate versions. Neither imports code or reads files from the other. Integration means installing both into the same project: names (`pmc-*`, `design-*`) do not collide. Each ships its own guard; if both are enabled they both run and the stricter answer applies.
