import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { engineEnv, runEngine } from "../src/engine.mjs";
import { windowsEngine } from "../src/windows-engine.mjs";

const data = Buffer.from("test engine artifact");
const digest = createHash("sha256").update(data).digest("hex");

test("the native process receives each argument literally and no unrelated variables", async () => {
  const env = engineEnv({
    base: { ...process.env, UNRELATED_SETTING: "test only" },
    engineBin: process.execPath,
  });
  const args = ["a folder/notes.css", "100% & 50%", 'double "quotes"', "blue?swatch=%20&view=small"];
  const node = "console.log(JSON.stringify({args:process.argv.slice(1),unrelated:!!process.env.UNRELATED_SETTING}))";
  const result = await runEngine(["-e", node, ...args], { env });
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { args, unrelated: false });
});

async function fixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "impeccable windows "));
  const version = "1.2.3";
  const scripts = path.join(root, "scripts");
  await fs.mkdir(scripts);
  await fs.writeFile(path.join(scripts, "VERSION"), version + "\r\n");
  await fs.writeFile(path.join(scripts, "engine-checksums.txt"), `# Engines\r\n${version} impeccable-windows-x64.exe ${digest}\r\n`);
  const cache = path.join(root, "cache");
  return {
    scripts, env: { IMPECCABLE_HOME: cache },
    binary: path.join(cache, "bin", version, "impeccable.exe"),
  };
}

test("Windows resolves a pinned native binary with no implicit download", async (t) => {
  const f = await fixture();
  const download = t.mock.method(globalThis, "fetch", async () => new Response(data));
  await assert.rejects(windowsEngine(f), /not installed/);
  assert.equal(download.mock.callCount(), 0);
  assert.equal(await windowsEngine({ ...f, allowDownload: true }), f.binary);
  assert.deepEqual(await fs.readFile(f.binary), data);
  assert.equal(await windowsEngine(f), f.binary);
  assert.equal(download.mock.callCount(), 1);
  assert.equal(download.mock.calls[0].arguments[0], "https://github.com/pbakaus/impeccable/releases/download/engine-v1.2.3/impeccable-windows-x64.exe");
});

test("Windows rejects a wrong checksum before caching or running the binary", async (t) => {
  const f = await fixture();
  t.mock.method(globalThis, "fetch", async () => new Response("wrong bytes"));
  await assert.rejects(windowsEngine({ ...f, allowDownload: true }), /checksum/i);
  await assert.rejects(fs.stat(f.binary), { code: "ENOENT" });
  await fs.mkdir(path.dirname(f.binary), { recursive: true });
  await fs.writeFile(f.binary, "wrong bytes");
  await assert.rejects(windowsEngine(f), /checksum/i);
});

test("Windows rejects relative paths, batch files and malformed engine pins", async () => {
  const f = await fixture();
  for (const file of ["impeccable.exe", path.join(f.scripts, "impeccable.cmd")]) {
    await assert.rejects(windowsEngine({ ...f, env: { IMPECCABLE_BIN: file } }), /absolute .*\.exe/);
  }
  await fs.writeFile(path.join(f.scripts, "VERSION"), "other");
  await assert.rejects(windowsEngine(f), /version/i);
});

test("Windows accepts the operator's explicit absolute executable", async () => {
  const f = await fixture();
  const file = path.join(f.scripts, "custom.exe");
  await fs.writeFile(file, data);
  assert.equal(await windowsEngine({ ...f, env: { IMPECCABLE_BIN: file } }), file);
});
