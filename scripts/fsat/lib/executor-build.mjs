// The journey runs the executor's compiled dist/main.js. A pull updates src but not dist, so a stale
// dist runs old code. This check fails the journey before it runs when any source file is newer than the
// compiled entry point.
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

function newestSource(dir) {
  let newest = { mtimeMs: 0, file: "" };
  const visit = (folder) => {
    for (const name of readdirSync(folder)) {
      const path = join(folder, name);
      const stat = statSync(path);
      if (stat.isDirectory()) visit(path);
      else if (name.endsWith(".ts") && stat.mtimeMs > newest.mtimeMs) {
        newest = { mtimeMs: stat.mtimeMs, file: path };
      }
    }
  };
  visit(dir);
  return newest;
}

// Returns { fresh: true } or { fresh: false, reason }.
export function executorBuildFreshness(executorDir) {
  const entry = join(executorDir, "dist", "main.js");
  const build = `npm run build in ${executorDir}`;
  if (!existsSync(entry)) {
    return { fresh: false, reason: `${entry} is missing; run ${build}` };
  }
  const builtAt = statSync(entry).mtimeMs;
  const newest = newestSource(join(executorDir, "src"));
  if (newest.mtimeMs > builtAt) {
    return {
      fresh: false,
      reason: `${newest.file} is newer than dist/main.js; run ${build}`,
    };
  }
  return { fresh: true };
}
