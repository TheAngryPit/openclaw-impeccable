import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function matches(file, hash, requiredHash = false) {
  try {
    const info = await fs.lstat(file);
    const valid = info.isFile() && sha256(await fs.readFile(file)) === hash;
    if (requiredHash && !valid) throw new Error("Cached Windows engine checksum mismatch");
    return valid;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

export async function windowsEngine({ scripts, env, allowDownload = false }) {
  if (env.IMPECCABLE_BIN) {
    const bin = env.IMPECCABLE_BIN;
    if (!path.isAbsolute(bin) || path.extname(bin).toLowerCase() !== ".exe") {
      throw new Error("The Windows engine override must be an absolute path to an .exe file");
    }
    if (!(await fs.stat(bin)).isFile()) throw new Error("Engine override is not a file");
    return bin;
  }

  const version = (await fs.readFile(path.join(scripts, "VERSION"), "utf8")).trim();
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error("Invalid engine version");
  const manifest = await fs.readFile(path.join(scripts, "engine-checksums.txt"), "utf8");
  const pins = manifest.split(/\r?\n/).map((line) => line.trim().split(/\s+/)).filter(([v]) => v === version);
  const arm = process.arch === "arm64" && pins.some(([, name]) => name === "impeccable-windows-arm64.exe");
  const platform = arm ? "windows-arm64" : "windows-x64";
  const asset = `impeccable-${platform}.exe`;
  const entries = pins.filter(([, name]) => name === asset);
  if (entries.length !== 1 || !/^[a-f0-9]{64}$/.test(entries[0][2])) {
    throw new Error("Missing or invalid Windows engine checksum");
  }
  const hash = entries[0][2];
  const home = env.IMPECCABLE_HOME || path.join(os.homedir(), ".impeccable");
  if (!path.isAbsolute(home)) throw new Error("Engine cache path must be absolute");
  const cache = path.join(home, "bin", version, "impeccable.exe");
  if (await matches(cache, hash, true)) return cache;
  for (const file of [path.join(scripts, "bin", platform, "impeccable.exe"), path.join(home, "bin", "impeccable.exe")]) {
    if (await matches(file, hash)) return file;
  }
  if (!allowDownload) throw new Error("Windows engine not installed");

  const url = `https://github.com/pbakaus/impeccable/releases/download/engine-v${version}/${asset}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(240_000) });
  if (!response.ok) throw new Error(`Engine download failed (HTTP ${response.status})`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (sha256(bytes) !== hash) throw new Error("Windows engine download checksum mismatch");
  await fs.mkdir(path.dirname(cache), { recursive: true });
  await fs.writeFile(cache, bytes, { flag: "wx" });
  return cache;
}
