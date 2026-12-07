/** Explicit, separate staging and activation for the existing maintenance Function. */
import { mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { Client, Functions, ProjectKeyScopes, Runtime } from "node-appwrite";
import { InputFile } from "node-appwrite/file";
import { loadAppwriteCliEnv, sanitizeProjectMeta } from "./appwrite-cli-env";

const stageOnly = process.argv.includes("--stage-only");
const activationIndex = process.argv.indexOf("--activate-deployment");
const expectedIndex = process.argv.indexOf("--expected-active");
const activationId = activationIndex >= 0 ? process.argv[activationIndex + 1] : undefined;
const expectedActive = expectedIndex >= 0 ? process.argv[expectedIndex + 1] : undefined;
const deploymentIdPattern = /^[A-Za-z0-9._-]{1,36}$/;
const canActivate = Boolean(activationId && expectedActive && activationId !== expectedActive &&
  deploymentIdPattern.test(activationId) && deploymentIdPattern.test(expectedActive));
if (!process.argv.includes("--yes") ||
    (stageOnly ? activationIndex >= 0 || expectedIndex >= 0 : !canActivate)) {
  throw new Error("Use --stage-only --yes, or --activate-deployment <id> --expected-active <id> --yes.");
}

const env = loadAppwriteCliEnv(process.argv);
if (!env.bootstrapApiKey) throw new Error("APPWRITE_BOOTSTRAP_API_KEY is required for Function deployment.");
const client = new Client().setEndpoint(env.endpoint).setProject(env.projectId).setKey(env.bootstrapApiKey);
const functions = new Functions(client);
const functionId = "maintenance";
const entrypoint = "src/main.js";
const commands = "npm ci --omit=dev";
const requiredScopes = [
  ProjectKeyScopes.TablesRead, ProjectKeyScopes.TablesWrite,
  ProjectKeyScopes.RowsRead, ProjectKeyScopes.RowsWrite,
  ProjectKeyScopes.FilesRead, ProjectKeyScopes.FilesWrite,
];

const previous = await functions.get({ functionId });
if (!previous.enabled || previous.runtime !== Runtime.Node22 || previous.interval !== 60 ||
    previous.timeout !== 300 || previous.execute.length !== 0 || previous.events.length !== 0 ||
    requiredScopes.some((scope) => !previous.scopes.includes(scope))) {
  throw new Error("Maintenance Function configuration differs from the reviewed rollout. Inspect it before proceeding.");
}

if (activationId && expectedActive) {
  if (previous.deploymentId !== expectedActive) {
    throw new Error("Active Function deployment differs from the release baseline.");
  }
  const candidate = await functions.getDeployment({ functionId, deploymentId: activationId });
  if (candidate.status !== "ready" || candidate.activate || candidate.entrypoint !== entrypoint) {
    throw new Error("The staged Function does not match the reviewed build settings.");
  }
  const active = await functions.updateFunctionDeployment({ functionId, deploymentId: activationId });
  if (active.deploymentId !== activationId || !active.enabled || active.interval !== 60) {
    throw new Error("Function activation could not be verified. Read Console status before retrying.");
  }
  console.log(JSON.stringify({ ...sanitizeProjectMeta(env), functionId, activeDeploymentId: active.deploymentId, intervalMinutes: active.interval }, null, 2));
} else {
  const source = resolve("functions/maintenance");
  const tempRoot = realpathSync(tmpdir());
  const temporary = mkdtempSync(join(tempRoot, "hft-maintenance-deploy-"));
  const archive = join(temporary, "maintenance.tar.gz");
  try {
    const packaged = spawnSync("tar", ["-czf", archive, "-C", source, "src/main.js", "package.json", "package-lock.json"], { encoding: "utf8" });
    if (packaged.status !== 0) throw new Error(`Function packaging failed: ${packaged.stderr?.trim()}`);
    const deployment = await functions.createDeployment({ functionId, code: InputFile.fromPath(archive), activate: false, entrypoint, commands });
    console.log(JSON.stringify({
      ...sanitizeProjectMeta(env), functionId, stagedDeploymentId: deployment.$id,
      previousActiveDeploymentId: previous.deploymentId, entrypoint, commands,
      archiveSha256: createHash("sha256").update(readFileSync(archive)).digest("hex"),
    }, null, 2));
    let current = deployment;
    for (let attempt = 0; attempt < 180 && !["ready", "failed", "canceled"].includes(current.status); attempt += 1) {
      await new Promise((resolveWait) => setTimeout(resolveWait, 5_000));
      current = await functions.getDeployment({ functionId, deploymentId: deployment.$id });
    }
    const observed = await functions.get({ functionId });
    if (current.status !== "ready" || observed.deploymentId !== previous.deploymentId) {
      throw new Error(`Staged Function not ready or active deployment changed (build status: ${current.status}). Inspect its deployment ID before retrying.`);
    }
    console.log(JSON.stringify({ functionId, stagedDeploymentId: current.$id, status: current.status, activeDeploymentId: observed.deploymentId }, null, 2));
  } finally {
    const resolved = realpathSync(temporary);
    if (relative(tempRoot, resolved).startsWith("hft-maintenance-deploy-") && resolved === temporary) {
      rmSync(resolved, { recursive: true, force: true });
    }
  }
}
