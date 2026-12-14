import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { SKILL_DIR } from "../src/engine.mjs";
import { adaptSkill } from "../scripts/openclaw-text.mjs";
import { assertNoUpstreamMarkup, parseFrontmatter, resolveEngineChecksums } from "../scripts/sync-upstream.mjs";

const read = (file) => fs.readFileSync(path.join(SKILL_DIR, file), "utf8");
const skill = read("SKILL.md");
const references = fs.readdirSync(path.join(SKILL_DIR, "reference"), { recursive: true })
  .filter((name) => name.endsWith(".md"));

test("the generator supplements the release checksums for the exact engine pin", () => {
  const staleManifest = `# Upstream checksums\n0.1.42 impeccable-darwin-arm64 ${"a".repeat(64)}\n`;
  const resolved = resolveEngineChecksums(staleManifest, "0.1.50");
  assert.ok(resolved.content.startsWith(staleManifest));
  assert.equal(resolved.content.match(/^0\.1\.50 /gm).length, 5);
  assert.match(resolved.release, /\/engine-v0\.1\.50$/);
  assert.deepEqual(resolveEngineChecksums(resolved.content, "0.1.50"), resolved);
  assert.throws(() => resolveEngineChecksums(staleManifest, "0.1.51"), /Missing checksum.*0\.1\.51/);
});

test("the generator rejects a checksum that disagrees with the verified release", () => {
  const conflicting = `0.1.50 impeccable-darwin-arm64 ${"a".repeat(64)}\n`;
  assert.throws(() => resolveEngineChecksums(conflicting, "0.1.50"), /Conflicting checksum.*0\.1\.50.*darwin-arm64/);
});

test("the skill generator adapts upstream batch-launcher quoting to OpenClaw tools", () => {
  const source = [
    "## Setup",
    "",
    "**Command values are data.** Quote page, repository, and user text. For `impeccable.cmd`, use `--data-file` or `--prompt-file` when available.",
    "",
    "**Launcher unavailable:** Read the project files directly.",
  ].join("\n");
  const output = adaptSkill(source);
  assert.doesNotMatch(output, /impeccable\.cmd/);
  assert.match(output, /structured arguments to OpenClaw tools/);
  assert.match(output, /`--data-file` or `--prompt-file`/);
  assert.match(output, /active shell/);
  assert.match(output, /Launcher unavailable/);
});

test("the packaged skill starts with native context and keeps the project as cwd", () => {
  const setup = skill.split("## Setup")[1].split("\n## ")[0];
  assert.match(setup, /1\. .*`impeccable_context`/);
  assert.match(setup, /`target`/);
  assert.match(setup, /`\{baseDir\}\/scripts\/impeccable context`/);
  assert.match(setup, /openclaw impeccable context/);
  assert.doesNotMatch(setup, /impeccable\.cmd/);
  assert.match(setup, /`\{baseDir\}\/scripts\/`/);
  assert.doesNotMatch(skill, /<skill-base-dir>/);
  assert.match(skill, /impeccable_detect/);
  assert.match(skill, /“Workflow questions” in `reference\/routing\.md`/);
  assert.match(read("reference/routing.md"), /^## Workflow questions$/m);
  assert.doesNotMatch(skill, /`reference\/[^`]+\.md#/);
});

test("release advertises every supported command and carries the matching engine manifest", () => {
  const { frontmatter } = parseFrontmatter(skill);
  const meta = JSON.parse(read("scripts/command-metadata.json"));
  const shown = frontmatter["argument-hint"].match(/[a-z-]+/g).filter((n) => n !== "target");
  assert.deepEqual(shown.sort(), Object.keys(meta).filter((n) => n !== "craft").sort());
  for (const command of shown) assert.ok(references.includes(`${command}.md`), command);
  const pin = read("scripts/VERSION").trim();
  const entries = read("scripts/engine-checksums.txt").trim().split(/\r?\n/).filter((line) => !line.startsWith("#"));
  for (const os of ["darwin-arm64", "linux-x64", "windows-x64.exe"]) {
    assert.ok(entries.some((line) => line.startsWith(`${pin} impeccable-${os} `) && / [a-f0-9]{64}$/.test(line)), os);
  }
  assertNoUpstreamMarkup(SKILL_DIR);
});

test("OpenClaw roles work in isolated sessions or inline without requiring another harness", () => {
  assert.match(skill, /sessions_spawn/);
  assert.match(skill, /context: "isolated"/);
  const roles = references.filter((f) => f.startsWith("degraded/"));
  assert.equal(roles.length, 5);
  for (const role of roles) {
    const body = read(`reference/${role}`);
    assert.doesNotMatch(body, /This harness has no subagent capability/);
    assert.match(body, /inline/);
  }
  for (const file of references) {
    assert.doesNotMatch(read(`reference/${file}`), /Grok Build|Claude Code|in Codex|GitHub Copilot|fork_turns|npx impeccable update/gi, file);
  }
  assert.match(read("reference/hooks.md"), /before_agent_finalize/);
  assert.match(read("reference/live.md"), /`process`/);
  assert.match(read("reference/generate.md"), /`browser`/);
  assert.match(read("reference/doctor.md"), /clawhub:@theangrypit\/openclaw-impeccable/);
});
