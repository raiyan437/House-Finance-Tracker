import { spawnSync } from "node:child_process";
import { existsSync, realpathSync, rmSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = realpathSync(fileURLToPath(new URL("..", import.meta.url)));
const env = { ...process.env, APP_COMPOSITION: "appwrite", HFT_CI_VERIFIED_APPWRITE_BUILD: "1" };
const build = spawnSync(process.execPath, [join(root, "node_modules/next/dist/bin/next"), "build"], {
  cwd: root,
  env,
  stdio: "inherit",
});
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status ?? 1);

// Appwrite archives .next. Build caches are useful between builds but are
// unnecessary in the runtime artifact.
const cache = join(root, ".next", "cache");
if (existsSync(cache)) {
  const resolved = realpathSync(cache);
  if (relative(root, resolved) !== join(".next", "cache")) {
    throw new Error("Refusing to remove a build cache outside the expected directory.");
  }
  rmSync(resolved, { recursive: true });
}
