import path from "node:path";
import { engineEnv, runEngine } from "./engine.mjs";
import {
  BUNDLED_INSTALL,
  createEngineSelector,
  discoverInstalls,
  discoverOtherHarnessInstalls,
  inspectInstalls,
  selectInstall,
} from "./installs.mjs";

export function registerImpeccableCli(program, { config, probe, run = runEngine, print = console.log }) {
  const root = program
    .command("impeccable")
    .description("Impeccable design skill: engine setup, project hook switch, detector");

  const installsFor = (project) => discoverInstalls({ workspaceDir: path.resolve(project) });
  const resolveFor = (project) => selectInstall(installsFor(project), config);
  const envFor = (install) => engineEnv({ engineBin: config.engineBin, install });
  const engineFor = createEngineSelector({ config, probe, resolveFor });

  root
    .command("status")
    .description("List local skill candidates and check the engine used by the plugin")
    .option("--project <dir>", "Workspace to resolve project-level installs for", process.cwd())
    .option("--json", "Print JSON")
    .action(async (opts) => {
      const others = discoverOtherHarnessInstalls();
      const status = {
        project: path.resolve(opts.project),
        ...await inspectInstalls(installsFor(opts.project), config, probe),
        otherHarnesses: others,
        gate: config.gate,
        mode: config.install,
        trustProjectInstalls: config.trustProjectInstalls,
      };
      if (opts.json) {
        process.stdout.write(JSON.stringify(status, null, 2) + "\n");
        return;
      }

      print(`project   ${status.project}`);
      print("Local Impeccable candidates in expected load order. Check the Gateway catalog for the active skill.");
      for (const r of status.installs) {
        const marks = [r.skillDir === status.served && "first", r.skillDir === status.engineFrom && "engine"].filter(Boolean);
        print(
          `  ${marks.length ? `[${marks.join("+")}]`.padEnd(16) : "".padEnd(16)}${r.scope.padEnd(9)} ` +
            `skill ${String(r.skillVersion ?? "?").padEnd(8)} engine pin ${String(r.enginePin ?? "?").padEnd(7)} ` +
            `${r.engineReady ? `ready (${r.engineVersion})` : r.probed ? "unavailable" : "not probed"}  ${r.skillDir}`,
        );
      }
      print(`engine    ${status.reason}`);
      if (status.skew) print(`warning   ${status.skew}`);
      if (others.length) {
        print("Other harness installs (not loaded by OpenClaw; they share ~/.impeccable and project files):");
        for (const o of others) print(`  ${o.scope.padEnd(20)} skill ${o.skillVersion ?? "?"}  engine pin ${o.enginePin ?? "?"}`);
      }
      print(`gate      per-edit ${config.gate.perEdit ? "on" : "off"} · on-finish ${config.gate.onFinish ? "on" : "off"} · max revisions ${config.gate.maxRevisions}`);
      print("          on by default in every project; `/impeccable hooks off` turns it off for one project (.impeccable/config.json, shared with every harness)");
      if (!status.engineReady) {
        print("          engine missing: run `openclaw impeccable engine install`");
      }
    });

  const engine = root.command("engine").description("Manage the Impeccable engine binary");
  engine
    .command("install")
    .description("Install the pinned engine and verify the download against the skill checksum")
    .option("--project <dir>", "Install the engine pinned by the copy the plugin runs for this workspace", process.cwd())
    .option("--bundled", "Install the engine pinned by this plugin's own copy")
    .action(async (opts) => {
      const install = opts.bundled ? BUNDLED_INSTALL : resolveFor(opts.project).engineInstall;
      print(`installing engine ${install.enginePin ?? ""} for the ${install.scope} copy (${install.skillDir})`);
      const r = await run(["engine-probe"], {
        launcher: install.launcher,
        cwd: install.skillDir,
        env: envFor(install),
        timeoutMs: 300_000,
        allowDownload: true,
      });
      probe.invalidate?.();
      if (r.stdout.trim()) print(r.stdout.trim());
      if (r.stderr.trim()) print(r.stderr.trim());
      const after = await probe({ install, force: true });
      if (!after.ok) {
        process.exitCode = 1;
        return print(`engine install failed${r.error ? `: ${r.error}` : ""}`);
      }
      print(`engine ${after.version} ready`);
    });

  root
    .command("context")
    .description("Read project context using the same engine as the OpenClaw tools")
    .option("--project <dir>", "Project directory", process.cwd())
    .option("--target <path>", "Source file or route to inspect")
    .action(async (opts) => passthrough(opts.target ? ["context", "--target", opts.target] : ["context"], opts.project));

  root
    .command("hooks")
    .description("Turn the design gate off or back on for one project (writes its .impeccable/config.json)")
    .argument("<action>", "on | off | status | reset | ignore-rule | ignore-file | ignore-value")
    .argument("[args...]", "action arguments")
    .option("--project <dir>", "Project directory", process.cwd())
    .action(async (action, args, opts) => passthrough(["hooks", action, ...args], opts.project));

  root
    .command("detect")
    .description("Run the detector (same flags as `impeccable detect`)")
    .argument("[args...]", "files, directories, URLs and detect flags")
    .option("--project <dir>", "Working directory", process.cwd())
    .allowUnknownOption(true)
    .action(async (args, opts) => passthrough(["detect", ...args], opts.project));

  async function passthrough(args, cwd) {
    const engine = await engineFor(cwd, { force: true });
    if (!engine.ok) {
      process.exitCode = 1;
      return print("engine not installed: run `openclaw impeccable engine install`");
    }
    const r = await run(args, { launcher: engine.install.launcher, cwd, env: envFor(engine.install), timeoutMs: 300_000 });
    if (r.stdout) process.stdout.write(r.stdout);
    if (r.stderr) process.stderr.write(r.stderr);
    if (r.error) print(r.error);
    process.exitCode = r.code ?? 1;
  }

  return root;
}
