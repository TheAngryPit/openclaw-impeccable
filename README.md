# Impeccable for OpenClaw

Ask your OpenClaw agent to critique a page, fix a layout or polish an interface.
As the agent edits UI files, it sees the detector's findings and can revise the
work before replying.

This is an unofficial community port of [Impeccable](https://impeccable.style)
by [Paul Bakaus](https://github.com/pbakaus/impeccable). The OpenClaw integration
is maintained independently. [Report integration issues here](https://github.com/TheAngryPit/openclaw-impeccable/issues).

## Install from ClawHub

Run these commands on the Gateway host. The plugin registers two tools, middleware
for the `openclaw`, `codex` and `agentsapi` runtimes, and a final check that requires
read access to the conversation. Review those capabilities before accepting them.

```sh
openclaw plugins install clawhub:@theangrypit/openclaw-impeccable --accept-capabilities
openclaw impeccable engine install --bundled
openclaw impeccable status --project /path/to/project
```

ClawHub supplies the skill, launcher, checksum list and plugin. The second command
finds the native engine or downloads it from
[Impeccable releases](https://github.com/pbakaus/impeccable/releases). It checks
the download against the SHA-256 digest shipped with this plugin. The tools and
design checks never trigger that download.

On Windows, the plugin starts the verified executable directly. It passes
arguments as individual values and keeps unrelated Gateway settings out of the
engine's environment. Use `openclaw impeccable context` if your client cannot
call the context tool. A Windows `engineBin` override must be an absolute path
to a trusted `.exe`.

The context tool and CLI keep the project's design documents and setup findings.
Use `impeccable_detect` if a change needs a manual check. Your OpenClaw permissions
govern delegation and project changes. The plugin turns off the engine's
telemetry and update checks. Get plugin updates through ClawHub.

If you also use Impeccable outside OpenClaw, you can have the tools and design
checks use the ClawHub launcher's engine consistently.

```sh
openclaw config set plugins.entries.impeccable.config.install bundled
```

## Try it in an OpenClaw conversation

| Ask for | What happens |
| --- | --- |
| `/impeccable` | See the menu for the current project. |
| `/impeccable init` | Capture the product brief in `PRODUCT.md`. |
| `/impeccable document` | Record design decisions in `DESIGN.md`. |
| `/impeccable critique the checkout page` | Get a review before changing the page. |
| `/impeccable polish src/settings` | Refine the interface and check the rendered result. |

The skill uses `impeccable_context` to read design context and `impeccable_detect`
to scan a file, directory or HTTP(S) URL. Use project-relative paths. Only pass
URLs you intend the Gateway host to visit. Five role briefs support independent
sessions where permitted and inline reviews where delegation is unavailable.

## How the design checks work

The plugin checks `write`, `edit` and `apply_patch` results. The engine selects UI
files, applies the project's ignore rules and sends immediate findings back to the
agent. When a run has made edits, `before_agent_finalize` can request one revision
by default. With the final check off, the per-edit check runs the full rule set.
If the engine is missing or times out, edits and replies can still finish.

For a quick check from a project directory, run `openclaw impeccable detect . --json`.
To change project behaviour, use `/impeccable hooks`. Turning hooks off changes
`.impeccable/config.json` for everyone who uses that project. Turning them on can
also repair hook manifests for other installed tools. Keep `config.local.json`
and `hook.cache.json` local.

## Check which version runs

```sh
openclaw skills info impeccable --agent main --json
openclaw impeccable status --project /path/to/project --json
```

Replace `main` with your agent's ID. The first command identifies the skill
for that agent. The second checks launchers
on disk. Read `engineFrom`, `engineReady` and `engineVersion` to see which engine
the tools can use, including a fallback. The legacy `served` field is the first
local candidate. An agent's skill catalog can select a different copy.

In `auto` mode, the plugin can use a personal or managed launcher and falls back
to its own if that engine is unavailable. Project launchers require explicit trust.
In `bundled` mode the plugin probes only its own launcher. Selecting a launcher
leaves skill discovery and other applications' installations alone.

## Update

Preview the installed package's update with `openclaw plugins update impeccable --dry-run`.
For an unpinned ClawHub installation, run `openclaw plugins update impeccable`.
For a version pin, review any local edits first. This example installs the published
4.13.13 package while keeping its activation state.

```sh
openclaw plugins install clawhub:@theangrypit/openclaw-impeccable@4.13.13 --force --no-enable
openclaw impeccable engine install --bundled
openclaw impeccable status --json
```

## Plugin settings

These keys live under `plugins.entries.impeccable.config`.

| Key | Default | Effect |
| --- | --- | --- |
| `gate.perEdit` | `true` | Check edits as they happen. |
| `gate.onFinish` | `true` | Check edited files before the agent finishes. |
| `gate.maxRevisions` | `1` | Allow one to three additional passes. |
| `tools` | `true` | Register the context and detector tools. |
| `install` | `auto` | Pick a local launcher automatically or choose `bundled`. |
| `trustProjectInstalls` | `false` | Allow launchers from a project you trust. |
| `engineBin` | unset | Use a specific installed engine binary. |
| `editTimeoutMs` / `stopTimeoutMs` | `5000` / `30000` | Limit the duration of each check in milliseconds. |

## Source and development

Plugin 4.13.15 tracks [Impeccable 4.13.15](https://github.com/pbakaus/impeccable/releases/tag/skill-v4.13.15)
and [engine 0.1.50](https://github.com/pbakaus/impeccable/releases/tag/engine-v0.1.50).
Upstream lists the skill as a GitHub pre-release and publishes it under both
`latest` and `beta` on npm. [UPSTREAM.json](UPSTREAM.json) records the exact source
commit. Plugin patch numbers can differ from the upstream skill.

From a source checkout, use a clean, pinned upstream checkout to regenerate the
skill. The generator replaces `skills/impeccable` and writes `UPSTREAM.json`.
It adapts the 44 reference pages and five role briefs for OpenClaw and preserves
the upstream launchers. When the source tag lacks checksums for its pinned
engine, the generator can fill them from the exact version in
`scripts/verified-engine-releases.json`. The current entries were checked
against the published binaries, their release sidecars and the GitHub asset
digests. The generator rejects a conflicting digest before replacing the skill.

```sh
node scripts/sync-upstream.mjs /path/to/impeccable
npm test
openclaw plugins lint --root .
```

See [NOTICE.md](NOTICE.md) for attribution and licensing.
