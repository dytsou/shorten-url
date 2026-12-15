import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";

const DEFAULT_NAME = "shorten-url";
const NAME_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

function parseArgs(argv) {
  const options = { name: DEFAULT_NAME, envFile: ".env", dryRun: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--name") options.name = argv[(index += 1)] ?? "";
    else if (arg === "--env-file") options.envFile = argv[(index += 1)] ?? "";
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!NAME_PATTERN.test(options.name)) {
    throw new Error("--name must be 1-64 letters, numbers, hyphens, or underscores");
  }
  if (!options.envFile) throw new Error("--env-file needs a path");
  return options;
}

function runCf(args) {
  const command = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
  const result = spawnSync(command, ["exec", "cf", ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
  if (result.error) throw new Error(`Could not start cf: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`cf ${args.join(" ")} exited with ${result.status}`);
  return result.stdout;
}

function findAppByName(name) {
  const apps = JSON.parse(runCf(["flagship", "apps", "list"]));
  if (!Array.isArray(apps)) throw new Error("Unexpected output from cf flagship apps list");
  return apps.find((app) => app?.name === name) ?? null;
}

function createApp(name) {
  const app = JSON.parse(runCf(["flagship", "apps", "create", "--name", name]));
  if (typeof app?.id !== "string" || !app.id) {
    throw new Error("cf flagship apps create returned no id");
  }
  return app.id;
}

function setEnvValue(path, key, value) {
  const line = `${key}=${value}`;
  const lines = existsSync(path) ? readFileSync(path, "utf8").split("\n") : [];
  if (lines.at(-1) === "") lines.pop();
  let replaced = false;
  const next = lines.map((existing) => {
    if (!existing.startsWith(`${key}=`)) return existing;
    replaced = true;
    return line;
  });
  if (!replaced) next.push(line);
  writeFileSync(path, `${next.join("\n")}\n`);
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const existing = findAppByName(options.name);

  if (options.dryRun) {
    console.error(
      existing
        ? `Flagship app "${options.name}" already exists: ${existing.id}`
        : `Would create Flagship app "${options.name}".`
    );
    return;
  }

  const id = existing ? existing.id : createApp(options.name);
  console.error(
    existing
      ? `Reusing existing Flagship app "${options.name}".`
      : `Created Flagship app "${options.name}".`
  );

  const envPath = resolve(options.envFile);
  setEnvValue(envPath, "FLAGSHIP_APP_ID", id);
  console.error(`Wrote FLAGSHIP_APP_ID to ${options.envFile}.`);
  console.log(id);
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
