# PMC Design Harness 0.1.1

AI-Powered Design and Creative Production Framework for Claude Code. Cross-platform and documentation release.

## Changes
- Continuous integration on Windows, Linux and macOS.
- Fix: on Linux, Google Chrome is tried before the distribution Chromium, which may fail to start.
- Skill and command tables; Spanish catalogue and scene format.

## Features
- Declarative scene format, renderer, code-synthesized sound, mixing and technical video QA.
- `pmcd` command line, project installer, six agents, one coordinating skill and eight vendored skills (Emil Kowalski, MIT).
- Original example characters and scenes, and a guard hook.

## Install
Requires Node.js 22+, ffmpeg and Chrome, Edge or Chromium.
```bash
git clone --branch v0.1.1 https://github.com/Paul-M-Corrales/PMC-Design-Harness.git
cd PMC-Design-Harness
node bin/pmcd.mjs doctor
node bin/install.mjs --target /path/to/project --vendor --dry-run
node bin/install.mjs --target /path/to/project --vendor
```

## Usage examples
```bash
node bin/pmcd.mjs render scene-vertical.json --project examples/quickstart
```
In Claude Code, in a project where it is installed:
```text
/design-pmc A 20-second vertical animation explaining why leaves change colour
```

## Verified
- GitHub Actions: 21 tests, 0 failures, including a real render, on Ubuntu, Windows and macOS with Node 22 and 24.

## Compatibility
The engine and installer are tested on the three systems. Claude Code behaviour on Linux and macOS and Claude Code on
the web are **not** verified. Windows voices and OCR are Windows only.

## Known limitations
- Scenes of 8 to 40 seconds; no voice track; mouth movement is open/closed timing, not lip sync.
- Legibility and safe-zone data assume vertical 1080x1920.
- The end-to-end render test hung once in CI (Ubuntu, Node 22) and passed when run again; the cause is not known.
- Scene keys, code identifiers, many messages and claim patterns are in Spanish.
- The guard hook matches patterns. It is not a sandbox.
