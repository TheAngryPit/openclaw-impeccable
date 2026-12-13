import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openClawContext } from "./context.mjs";
import { windowsEngine } from "./windows-engine.mjs";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const SKILL_DIR = path.join(packageRoot, "skills", "impeccable");
const IS_WINDOWS = process.platform === "win32";
export const launcherIn = (skillDir) => path.join(skillDir, "scripts", IS_WINDOWS ? "impeccable.cmd" : "impeccable");
export const LAUNCHER = launcherIn(SKILL_DIR);
const MAX_OUTPUT_BYTES = 1024 * 1024;
const NEGATIVE_PROBE_TTL_MS = 60_000;
const RUNTIME_ENV = new Set([
  "PATH", "HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "SYSTEMROOT", "WINDIR",
  "TEMP", "TMP", "TMPDIR", "LANG", "LC_ALL", "LC_CTYPE", "TZ", "NO_COLOR",
  "XDG_CACHE_HOME", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_STATE_HOME",
  "IMPECCABLE_HOME", "IMPECCABLE_BIN", "IMPECCABLE_HOOK_DISABLED",
]);

export function engineEnv({ engineBin, install, extra = {}, base = process.env } = {}) {
  const env = {
    ...Object.fromEntries(Object.entries(base).filter(([key]) => RUNTIME_ENV.has(key.toUpperCase()))),
    IMPECCABLE_PROVIDER_ID: "openclaw",
    IMPECCABLE_SKILL_DIR: install?.skillDir ?? SKILL_DIR,
    IMPECCABLE_NO_UPDATE_CHECK: "1",
    IMPECCABLE_NO_TELEMETRY: "1",
    ...extra,
  };
  if (engineBin) env.IMPECCABLE_BIN = engineBin;
  return env;
}

export async function runEngine(args, { cwd, input, env = engineEnv(), timeoutMs = 30_000, launcher = LAUNCHER, allowDownload = false } = {}) {
  let command = "/bin/sh";
  if (IS_WINDOWS) {
    try {
      command = await windowsEngine({ scripts: path.dirname(launcher), env, allowDownload });
    } catch (error) {
      return { ok: false, code: 127, stdout: "", stderr: "", error: error.message };
    }
  }
  return new Promise((resolve) => {
    const argv = IS_WINDOWS ? args : [launcher, ...args];
    let child;
    try {
      child = spawn(command, argv, {
        cwd,
        env: allowDownload || IS_WINDOWS ? env : { ...env, IMPECCABLE_LAUNCHER_PROBE: "1" },
        stdio: ["pipe", "pipe", "pipe"],
        windowsHide: true,
        shell: false,
      });
    } catch (error) {
      resolve({ ok: false, code: null, stdout: "", stderr: "", error: String(error?.message ?? error) });
      return;
    }
    const out = [];
    const err = [];
    let outBytes = 0;
    let errBytes = 0;
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);
    child.stdout.on("data", (chunk) => {
      if (outBytes >= MAX_OUTPUT_BYTES) return;
      out.push(chunk);
      outBytes += chunk.length;
    });
    child.stderr.on("data", (chunk) => {
      if (errBytes >= MAX_OUTPUT_BYTES) return;
      err.push(chunk);
      errBytes += chunk.length;
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ ok: false, code: null, stdout: "", stderr: "", error: String(error?.message ?? error) });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      const stdout = Buffer.concat(out).toString("utf8");
      const stderr = Buffer.concat(err).toString("utf8");
      if (timedOut) {
        resolve({ ok: false, code, stdout, stderr, error: `timed out after ${timeoutMs} ms` });
        return;
      }
      const output = code === 0 && args[0] === "context" ? openClawContext(stdout) : stdout;
      resolve({ ok: code === 0, code, stdout: output, stderr });
    });
    child.stdin.on("error", () => {}); // the engine may exit before reading stdin
    child.stdin.end(input ?? "");
  });
}

export function createEngineProbe({ engineBin, run = runEngine, now = Date.now } = {}) {
  const cached = new Map();
  const inflight = new Map();
  async function probe({ force = false, install } = {}) {
    const launcher = install?.launcher ?? LAUNCHER;
    const hit = cached.get(launcher);
    if (!force && hit && (hit.ok || now() - hit.at < NEGATIVE_PROBE_TTL_MS)) return hit;
    if (!inflight.has(launcher)) {
      inflight.set(
        launcher,
        run(["engine-probe"], {
          launcher,
          cwd: install?.skillDir ?? SKILL_DIR,
          // Without IMPECCABLE_LAUNCHER_PROBE the launcher downloads the pinned engine when none is found.
          env: { ...engineEnv({ engineBin, install }), IMPECCABLE_LAUNCHER_PROBE: "1" },
          timeoutMs: 5_000,
        })
          .then((r) => {
            const m = /^impeccable-engine\s+(\S+)/m.exec(r.stdout ?? "");
            const value = m
              ? { ok: true, version: m[1], at: now() }
              : { ok: false, at: now(), reason: (r.stderr || r.error || "engine not installed").trim() };
            cached.set(launcher, value);
            return value;
          })
          .finally(() => inflight.delete(launcher)),
      );
    }
    return inflight.get(launcher);
  }
  probe.invalidate = () => cached.clear();
  return probe;
}

export function parseHookOutput(stdout) {
  const text = String(stdout ?? "").trim();
  if (!text) return {};
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return {};
  }
  if (!parsed || typeof parsed !== "object") return {};
  const additionalContext =
    typeof parsed.hookSpecificOutput?.additionalContext === "string"
      ? parsed.hookSpecificOutput.additionalContext
      : typeof parsed.additionalContext === "string"
        ? parsed.additionalContext
        : typeof parsed.additional_context === "string"
          ? parsed.additional_context
          : undefined;
  const block = parsed.decision === "block" && typeof parsed.reason === "string" ? parsed.reason : undefined;
  return { additionalContext: additionalContext?.trim() || undefined, block: block?.trim() || undefined };
}
