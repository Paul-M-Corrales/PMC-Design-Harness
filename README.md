![PMC Design Harness](docs/assets/banner.svg)

# PMC Design Harness

**AI-Powered Creative and Audiovisual Production Framework.**

[![CI](https://github.com/Paul-M-Corrales/PMC-Design-Harness/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Paul-M-Corrales/PMC-Design-Harness/actions/workflows/ci.yml)

[Español](README.es.md) · [Catalogue](docs/CATALOG.md) · [Scene format](docs/scene-format.md) · [PMC Harness](https://github.com/Paul-M-Corrales/PMC-Harness)

Created by **Paúl Matías Corrales**. MIT licence.

## What it is

A framework for Claude Code to make short animated and motion-graphics videos on your own computer. Specialist agents propose concepts, write a storyboard and describe the scene as data; a fixed engine validates it, draws it in a headless browser, mixes the sound and encodes an MP4; technical checks and a blind reviewer look at the result.

**It does not generate video with an AI model.** Everything on screen is drawn from the scene file.

## Problems it addresses

- Letting a model write arbitrary HTML or scripts to make an animation: hard to review and unsafe.
- Videos that are technically broken (silent, too long, unreadable text) found only by watching them.
- Claims on screen that nobody verified.

## Who it is for

Developers, creators and teachers who want reproducible short pieces (explainers, stories, announcements) without paid video services.

## Status of capabilities

| Label | Capability |
| --- | --- |
| Implemented and verified | Scene validation; rendering to H.264 + AAC, vertical and horizontal; characters; text, shapes, particles, camera; code-synthesized sound; mixing to about -14 LUFS; technical video QA; storyboard checks; installer; guard |
| Verified in Claude Code on Windows | Agents and skills are discovered from a project; the guard blocks reading `.env` |
| Implemented with limitations | The 6 agents and the `design-pmc` skill (behaviour with a live model not evaluated); legibility reading of a finished video (vertical 1080×1920, Windows OCR) and platform safe-zone data, both without a CLI command |
| Experimental | Library modules without a CLI command (video legibility, safe zones, beat grid, local image generation, local model review, Windows voices): they load, they are not tested end to end |
| Planned | See [Roadmap](#roadmap) |
| Not available | Phoneme lip sync, AI video generation, voice acting, publishing to social networks, editing UI, 3D |

## Architecture

```mermaid
flowchart TD
  U[You] -->|/design-pmc| S[design-pmc skill]
  S --> C[design-creative]
  S --> W[design-scriptwriter]
  S --> D[design-director]
  D -->|scene JSON| V[validator]
  V --> R[headless Chrome, frame by frame]
  A[sound: licensed or synthesized] --> F[ffmpeg]
  R --> F --> M[MP4]
  M --> Q[technical QA]
  M --> K[design-critic, frames only]
```

## Workflow

```mermaid
flowchart TD
  P[Request] --> CO[3 to 5 concepts] --> PI[You pick one]
  PI --> SB[Timed storyboard] --> CK{storyboard checks}
  CK -->|fail| SB
  CK -->|pass| SC[Scene file] --> ST[Stills] --> RE[Render]
  RE --> QA[QA and blind review] -->|max 2 rounds| SC
  QA --> AP[A person approves]
```

## Agents and specialists

| Agent | Responsibility |
| --- | --- |
| `design-creative` | Concepts |
| `design-scriptwriter` | Timed storyboard |
| `design-director` | Scene file and render |
| `design-critic` | Blind review from frames only |
| `design-message-reviewer` | What a viewer understands (optional) |
| `design-researcher` | References as hypotheses (optional, needs web) |

The coordinator is the main session running the `design-pmc` skill.

## Skills

| Skill | What it does |
| --- | --- |
| `design-pmc` | Coordinates a piece from request to report |
| `emil-design-eng` | Design-engineering judgement for interface polish |
| `review-animations` | Strict review of animation code (explicit invocation) |
| `improve-animations` | Audit of animation code with a fix plan |
| `animation-vocabulary` | Names motion effects precisely |
| `animation-performance` | Finds why an animation stutters |
| `break-ui` | Stress-tests a component with hostile content |
| `choreograph` | Designs motion of several elements together |
| `mobile-native` | Makes a web app feel native on phones |

The last eight are unmodified skills by [Emil Kowalski](https://github.com/emilkowalski/skills) (MIT). They target web interfaces, not this video engine. Inputs, outputs, permissions and limits: [docs/CATALOG.md](docs/CATALOG.md).

## Commands, tools and engine

Run as `node bin/pmcd.mjs <command>`; add `--project <dir>` to point at another folder.

| Command | What it does |
| --- | --- |
| `pmcd doctor` | Checks Node, ffmpeg and the browser |
| `pmcd validate <scene.json>` | Validates a scene without rendering |
| `pmcd render <scene.json> [--stills 1,2.5]` | Renders an MP4, or only the requested frames |
| `pmcd storyboard <board.json>` | Timing and honesty checks before rendering |
| `pmcd check-video <mp4> [width height minS maxS]` | Technical QA of a finished video |
| `node bin/install.mjs --target <dir> [--vendor] [--dry-run] [--force] [--uninstall]` | Installs into a project |
| `node engine/tools/extract-frames.mjs <mp4> <prefix> <t1> ...` | Still frames for the blind review |
| `npm run catalog` | Regenerates the catalogue |

The engine uses Node with no required npm packages, a Chromium-based browser over the DevTools protocol, and ffmpeg.

## Orchestration, memory and learning

- One specialist at a time, in separate contexts; only the ones the task needs.
- A module stores per-project specialist notes under `brands/<brand>/data/`; hypotheses expire. No agent uses it automatically yet.
- There is **no** automatic learning.

## Guards, permissions, security

`hooks/guard.mjs` (installed as `.claude/hooks/pmc-design-guard.mjs`) denies reading secret files, `rm -rf`, recursive `Remove-Item`, force push, `git reset --hard` and `git clean -f`; asks before `git push`, `npm`/`pnpm`/`yarn` install or publish, `pip install`, `curl`, `wget` and `Invoke-WebRequest`. Other ways of doing the same are not caught. A project `.claude/guard.json` can only add rules. It is a pattern filter, not a sandbox. Keep your host's permission prompts on. See [SECURITY.md](SECURITY.md).

Other controls: scenes are data (no HTML, scripts or URLs); images only from project brand folders; photos need a registered licence; synthesized sound needs a signed exception file; the optional claim gate (`claims.json`, Spanish patterns) rejects unverified promises.

## Requirements

- Node.js 22+
- ffmpeg on `PATH` or `PMCD_FFMPEG`
- Chrome, Edge or Chromium (`PMCD_CHROME` if not found)
- Claude Code, only for the agents and skills
- Optional: Python (beat grid, local images, RapidOCR). GSAP is supported by the renderer as a library only: no scene field or command uses it
- Some vendored skills mention `animate` or `animate-expo`, which are not included

No fonts, music, photos or model weights are included.

## Install

```bash
git clone https://github.com/Paul-M-Corrales/PMC-Design-Harness.git
cd PMC-Design-Harness
node bin/pmcd.mjs doctor
```

Into a project (new or existing):

```bash
node bin/install.mjs --target /path/to/project --vendor --dry-run
node bin/install.mjs --target /path/to/project --vendor
```

It writes `.claude/agents`, `.claude/skills`, the guard hook, a manifest and, with `--vendor`, the engine in `.pmc-design/`. It does not overwrite different files without `--force`, and does not touch an existing `settings.json`: it prints the block to add.

## Configuration

All optional: see [.env.example](.env.example) (`PMCD_ROOT`, `PMCD_FFMPEG`, `PMCD_CHROME`, `PMCD_PYTHON`, `PMCD_SALIDA`). No credentials are needed.

## Quick start

```bash
node bin/pmcd.mjs validate scene-vertical.json --project examples/quickstart
node bin/pmcd.mjs render scene-vertical.json --project examples/quickstart
```

The result is a 15-second video with two original characters, on-screen text and synthesized sound, in `examples/quickstart/out/escenas/`. It takes around one or two minutes on a laptop.

In Claude Code, in a project where it is installed:

```text
/design-pmc A 20-second vertical animation explaining why leaves change colour
```

**Before your first own video:** the project needs `brands/<brand>/design/recursos-banco.json` (`{"assets":[]}` is enough to start) and either your licensed audio registered there or a sound exception file that you, the owner, write. See [scene format](docs/scene-format.md#sound). Without it, only stills can be produced.

## Examples and use cases

- [Vertical](examples/quickstart/scene-vertical.json) and [horizontal](examples/quickstart/scene-horizontal.json) scenes.
- Short stories, explainers, classroom pieces, product announcements.
- Longer pieces: several scenes joined with ffmpeg.

## Claude Code local and Cloud

| Environment | State |
| --- | --- |
| Local, Windows 11 | Tests pass, renders verified |
| Engine and installer on Linux and macOS (GitHub Actions, Node 22 and 24) | Tests pass, including a real render. No Windows voices or OCR |
| Claude Code itself on Linux or macOS | Not verified |
| Claude Code on the web | Not verified. The environment needs ffmpeg and a browser |

## Using it with PMC Harness

Independent repositories. Install both into one project: `/pmc` manages the work, `/design-pmc` produces the pieces. Neither imports the other; each brings its own guard. See [docs/architecture.md](docs/architecture.md).

## Tests

```bash
npm test
npm run catalog:check
```

Version 0.1.1, [GitHub Actions](https://github.com/Paul-M-Corrales/PMC-Design-Harness/actions/workflows/ci.yml): 21 tests, 0 failures, including a real render, on Ubuntu, Windows and macOS runners with Node 22 and 24.

## Update and rollback

- **Update:** `git pull`, then run the installer again. Files you edited are reported, not overwritten.
- **Rollback:** `git checkout <tag>` in the harness, then reinstall.
- **Uninstall:** `node bin/install.mjs --target <project> --uninstall` (keeps files you modified; remove the settings block yourself).

## Troubleshooting

| Symptom | Check |
| --- | --- |
| `ffmpeg` missing | Install it or set `PMCD_FFMPEG` |
| `browser` missing | Set `PMCD_CHROME` |
| "no hay una excepción de sonido" | Synthesized sound needs `excepcion-sonido.json`: [scene format](docs/scene-format.md#sound) |
| "campo no admitido" | Unknown field in the scene |

## Limitations

- Scenes of 8 to 40 seconds.
- Legibility and safe-zone data assume vertical 1080×1920.
- Mouth movement is open/closed timing, not lip sync.
- No voice track in scenes.
- Scene keys, code identifiers, many messages and claim patterns are in Spanish.
- No check decides whether a piece is good. A person listens and approves.
- The end-to-end render test hung once in CI (Ubuntu, Node 22) and passed when run again. The cause is not known; if a render does not finish, stop it and run it again.

## External costs

Free and local. Claude Code needs your own subscription or API access. Tools you add have their own licences and terms: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Check them before commercial use.

## Roadmap

Claude Code verification on Linux, macOS and Cloud; a voice track with a local text-to-speech engine; phoneme lip sync; safe-zone checks for horizontal video; CLI for the legibility check; more example characters. Intentions, not commitments.

## Contributing, licences, authorship

[CONTRIBUTING.md](CONTRIBUTING.md) · [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) · [CHANGELOG.md](CHANGELOG.md) · [Provenance](docs/PROVENANCE.md)

[MIT](LICENSE), Copyright (c) 2026 Paúl Matías Corrales. Vendored skills keep their own MIT licence.
