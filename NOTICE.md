# Notices

## Impeccable

`skills/impeccable/` is generated from Impeccable by Paul Bakaus
(https://github.com/pbakaus/impeccable, https://impeccable.style), licensed under
the Apache License 2.0. Copyright 2025 Paul Bakaus. The exact upstream commit is
recorded in `UPSTREAM.json`.

Modifications under Apache-2.0 §4(b) are made by `scripts/sync-upstream.mjs`
and `scripts/openclaw-text.mjs`. The generator substitutes provider placeholders,
removes conditional blocks and rule markers, and generates role briefs in
`reference/degraded/` from upstream agent definitions. It adapts the main skill
and reference pages to use OpenClaw tools, sessions, project hooks and installation
commands. The files in `skills/impeccable/scripts/` preserve upstream content,
use CRLF line endings for the Windows launcher, and supplement the engine
checksum manifest with verified release digests when the pinned version needs them.

The plugin runtime (`index.mjs`, `src/`, `scripts/`, `test/`) is original to
this package and is also offered under Apache-2.0.

The Impeccable engine binary is distributed separately. When an operator runs
`openclaw impeccable engine install`, the upstream launcher on macOS and Linux
or the plugin's native Windows resolver downloads any missing engine from
Impeccable's GitHub releases and checks the download against
`skills/impeccable/scripts/engine-checksums.txt`.

## Third-party content carried from upstream

### Platform Design Skills

`skills/impeccable/reference/ios.md` and `reference/android.md` are distilled by
upstream from ehmo's `platform-design-skills` (Apple Human Interface Guidelines
and Material Design 3 rules), rewritten in Impeccable's voice.

- Original work: https://github.com/ehmo/platform-design-skills
- License: MIT. Full text in `licenses/platform-design-skills.LICENSE`.

### modern-screenshot

`skills/impeccable/scripts/modern-screenshot.umd.js` is the minified browser
bundle of modern-screenshot, shipped unmodified by upstream for live-mode
screenshots.

- Original work: https://github.com/qq15725/modern-screenshot
- License: MIT, Copyright (c) 2021-present wxm. Full text in
  `licenses/modern-screenshot.LICENSE`.
