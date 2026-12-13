import { lstatSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { hostname, userInfo } from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";

const marker = ".hft-export-owner.json";

export function markStagingDirectory(root: string) {
  writeFileSync(join(root, marker), JSON.stringify({
    name: basename(root), pid: process.pid, machine: hostname(), user: userInfo().username,
  }), { flag: "wx", mode: 0o600 });
}

export function finishPublication(destination: string) {
  rmSync(join(destination, marker));
}

/** Only the named private staging child from a stopped local process is eligible. */
export function discardAbandonedExport(backupParent: string, name: string) {
  if (!/^\.hft-incomplete-[a-zA-Z0-9]{6}$/.test(name)) throw new Error("Supply a single incomplete export directory name.");
  const parent = realpathSync(backupParent);
  const repo = realpathSync(process.cwd());
  const root = resolve(parent, name);
  if (parent === repo || parent.startsWith(repo + sep) || dirname(root) !== parent ||
      lstatSync(root).isSymbolicLink() || realpathSync(root) !== root) throw new Error("Unsafe export directory.");
  const ownerFile = join(root, marker);
  if (!lstatSync(ownerFile).isFile()) throw new Error("Missing export ownership marker.");
  const owner = JSON.parse(readFileSync(ownerFile, "utf8"));
  if (owner.name !== name || owner.machine !== hostname() || owner.user !== userInfo().username ||
      !Number.isSafeInteger(owner.pid) || owner.pid < 1) throw new Error("Cannot verify export ownership.");
  try {
    process.kill(owner.pid, 0);
    throw new Error("The export process is still running.");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
  }
  for (const item of readdirSync(root, { withFileTypes: true })) {
    if (item.isFile() && [marker, "manifest.json", "manifest.sha256", "rows.json"].includes(item.name)) continue;
    const directory = join(root, item.name);
    if (!item.isDirectory() || !["avatars", "receipts"].includes(item.name) || realpathSync(directory) !== directory ||
        readdirSync(directory, { withFileTypes: true }).some(file => !file.isFile() || !/^[a-zA-Z0-9._-]+\.bin$/.test(file.name))) {
      throw new Error("Unrecognized contents in export directory.");
    }
  }
  rmSync(root, { recursive: true });
}
