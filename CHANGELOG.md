# Changelog

This project follows [Semantic Versioning](https://semver.org/).

## [0.1.1] - 2026-12-19

### Added
- Continuous integration on Windows, Linux and macOS (Node 22 and 24).
- Skill and command tables, Spanish catalogue and Spanish scene format.

### Fixed
- On Linux, Google Chrome is now tried before the distribution Chromium, which may fail to start.

## [0.1.0] - 2026-12-19

First public release.

### Added
- Declarative scene format, renderer, code-synthesized sound, mixing and technical QA.
- Command line, project installer, six agents, one coordinating skill and eight vendored skills.
- Original example characters and scenes, guard hook, bilingual documentation.

### Known limitations
- Scenes of 8 to 40 seconds, no voice track, no lip sync. Linux, macOS and Cloud are not verified.
