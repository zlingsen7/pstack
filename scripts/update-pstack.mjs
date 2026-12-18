import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  REPO_BRANCH,
  REPO_NAME,
  REPO_URL,
  TARBALL_URL,
  ZIP_URL,
  compareSemver,
  fetchRemoteManifest,
  parseSemver,
  readLocalVersion,
  readPluginManifest,
  readState,
  resolvePluginRoot,
  resolveStatePath,
  writeStateAtomic,
} from "./pstack-update-lib.mjs";

const DOWNLOAD_TIMEOUT_MS = 30000;
const PRESERVE_TOP_LEVEL = new Set([".git", "node_modules"]);

function parseArgs(argv) {
  const opts = {
    target: "",
    statePath: "",
    checkOnly: false,
    tarballUrl: process.env.PSTACK_UPDATE_TARBALL_URL || TARBALL_URL,
    zipUrl: process.env.PSTACK_UPDATE_ZIP_URL || ZIP_URL,
    manifestUrl: process.env.PSTACK_UPDATE_MANIFEST_URL || undefined,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--target") {
      opts.target = argv[++i] || "";
    } else if (arg === "--state") {
      opts.statePath = argv[++i] || "";
    } else if (arg === "--check-only") {
      opts.checkOnly = true;
    } else if (arg === "--tarball-url") {
      opts.tarballUrl = argv[++i] || opts.tarballUrl;
    } else if (arg === "--zip-url") {
      opts.zipUrl = argv[++i] || opts.zipUrl;
    }
  }
  return opts;
}

function runSync(cmd, args, cwd) {
  const res = spawnSync(cmd, args, {
    cwd,
    encoding: "utf8",
    windowsHide: true,
  });
  return {
    ok: res.status === 0,
    status: res.status ?? 1,
    stdout: (res.stdout || "").trim(),
    stderr: (res.stderr || "").trim(),
    error: res.error ? res.error.message : "",
  };
}

function updateGitInstall(pluginRoot) {
  const statusRes = runSync("git", ["status", "--porcelain"], pluginRoot);
  if (!statusRes.ok) {
    throw new Error(`git status failed: ${statusRes.stderr || statusRes.error}`);
  }
  if (statusRes.stdout.length > 0) {
    const err = new Error(
      "Refusing to update: local uncommitted changes exist in the plugin git directory. Commit or stash them first."
    );
    err.exitCode = 2;
    throw err;
  }

  const branchRes = runSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], pluginRoot);
  if (!branchRes.ok || branchRes.stdout !== REPO_BRANCH) {
    const err = new Error(
      `Refusing to update: current git branch is "${branchRes.stdout || "unknown"}", expected "${REPO_BRANCH}".`
    );
    err.exitCode = 2;
    throw err;
  }

  const fetchRes = runSync("git", ["fetch", "origin", REPO_BRANCH], pluginRoot);
  if (!fetchRes.ok) {
    throw new Error(`git fetch failed: ${fetchRes.stderr || fetchRes.error}`);
  }

  const pullRes = runSync("git", ["pull", "--ff-only", "origin", REPO_BRANCH], pluginRoot);
  if (!pullRes.ok) {
    throw new Error(`git pull --ff-only failed: ${pullRes.stderr || pullRes.error}`);
  }

  return { mode: "git", detail: pullRes.stdout || "Updated via git pull --ff-only." };
}

async function downloadToFile(url, destPath) {
  if (url.startsWith("file://")) {
    const srcPath = new URL(url);
    fs.copyFileSync(srcPath, destPath);
    return;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "pstack-antigravity-updater" },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} downloading ${url}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(destPath, buf);
  } finally {
    clearTimeout(timer);
  }
}

function findExtractedRoot(extractDir) {
  if (fs.existsSync(path.join(extractDir, "plugin.json"))) {
    return extractDir;
  }
  const entries = fs.readdirSync(extractDir, { withFileTypes: true }).filter((e) => e.isDirectory());
  for (const entry of entries) {
    const candidate = path.join(extractDir, entry.name);
    if (fs.existsSync(path.join(candidate, "plugin.json"))) {
      return candidate;
    }
  }
  throw new Error("Extracted archive does not contain plugin.json");
}

function syncDirectory(srcDir, dstDir, isRoot = true) {
  fs.mkdirSync(dstDir, { recursive: true });
  const srcEntries = fs.readdirSync(srcDir, { withFileTypes: true });
  const srcNames = new Set(srcEntries.map((e) => e.name));

  for (const dstEntry of fs.readdirSync(dstDir, { withFileTypes: true })) {
    if (isRoot && PRESERVE_TOP_LEVEL.has(dstEntry.name)) continue;
    if (!srcNames.has(dstEntry.name)) {
      fs.rmSync(path.join(dstDir, dstEntry.name), { recursive: true, force: true });
    }
  }

  for (const entry of srcEntries) {
    if (isRoot && PRESERVE_TOP_LEVEL.has(entry.name)) continue;
    const srcPath = path.join(srcDir, entry.name);
    const dstPath = path.join(dstDir, entry.name);
    if (entry.isDirectory()) {
      if (fs.existsSync(dstPath) && !fs.statSync(dstPath).isDirectory()) {
        fs.rmSync(dstPath, { force: true });
      }
      syncDirectory(srcPath, dstPath, false);
    } else if (entry.isFile()) {
      const tmpDst = `${dstPath}.pstack-upd.${process.pid}`;
      fs.copyFileSync(srcPath, tmpDst);
      fs.renameSync(tmpDst, dstPath);
    }
  }
}

async function updateCopyInstall(pluginRoot, { tarballUrl, zipUrl }) {
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), "pstack-update-"));
  const extractDir = path.join(tmpBase, "extracted");
  fs.mkdirSync(extractDir, { recursive: true });

  try {
    let extracted = false;
    const tarPath = path.join(tmpBase, "release.tar.gz");
    try {
      await downloadToFile(tarballUrl, tarPath);
      const tarRes = runSync("tar", ["-xzf", tarPath, "-C", extractDir], tmpBase);
      if (tarRes.ok) {
        extracted = true;
      }
    } catch {
      extracted = false;
    }

    if (!extracted && process.platform === "win32") {
      const zipPath = path.join(tmpBase, "release.zip");
      await downloadToFile(zipUrl, zipPath);
      const psRes = runSync(
        "powershell",
        [
          "-NoProfile",
          "-Command",
          `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force`,
        ],
        tmpBase
      );
      if (!psRes.ok) {
        throw new Error(`Archive extraction failed: ${psRes.stderr || psRes.error}`);
      }
      extracted = true;
    }

    if (!extracted) {
      throw new Error(`Failed to download or extract archive from ${tarballUrl}`);
    }

    const extractedRoot = findExtractedRoot(extractDir);
    const manifest = readPluginManifest(extractedRoot);
    if (manifest.name !== REPO_NAME || !parseSemver(manifest.version)) {
      throw new Error(`Invalid manifest in downloaded archive: ${JSON.stringify(manifest)}`);
    }

    syncDirectory(extractedRoot, pluginRoot, true);
    return {
      mode: "copy",
      detail: `Synced release v${manifest.version} into ${pluginRoot}.`,
    };
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
}

function validateWithAgy(pluginRoot) {
  const res = runSync("agy", ["plugin", "validate", pluginRoot], pluginRoot);
  if (res.error) {
    return { ran: false, ok: true, output: "agy CLI not found on PATH; skipped CLI validation." };
  }
  return {
    ran: true,
    ok: res.ok,
    output: [res.stdout, res.stderr].filter(Boolean).join("\n"),
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const pluginRoot = resolvePluginRoot(opts.target);
  const statePath = resolveStatePath(opts.statePath);
  const beforeVersion = readLocalVersion(pluginRoot);

  if (opts.checkOnly) {
    const manifest = await fetchRemoteManifest({ url: opts.manifestUrl });
    const updateAvailable = compareSemver(manifest.version, beforeVersion) > 0;
    process.stdout.write(
      JSON.stringify(
        {
          pluginRoot,
          beforeVersion,
          latestVersion: manifest.version,
          updateAvailable,
          repoUrl: REPO_URL,
        },
        null,
        2
      ) + "\n"
    );
    return;
  }

  const isGit = fs.existsSync(path.join(pluginRoot, ".git"));
  const result = isGit
    ? updateGitInstall(pluginRoot)
    : await updateCopyInstall(pluginRoot, {
        tarballUrl: opts.tarballUrl,
        zipUrl: opts.zipUrl,
      });

  const afterVersion = readLocalVersion(pluginRoot);
  const validation = validateWithAgy(pluginRoot);

  const prevState = readState(statePath);
  writeStateAtomic(statePath, {
    ...prevState,
    lastCheckedAt: Date.now(),
    latestVersion: afterVersion,
    snoozedUntil: 0,
    skippedVersion: "",
    lastError: "",
  });

  process.stdout.write(
    JSON.stringify(
      {
        ok: validation.ok,
        pluginRoot,
        mode: result.mode,
        beforeVersion,
        afterVersion,
        updated: compareSemver(afterVersion, beforeVersion) > 0,
        detail: result.detail,
        validation,
        note: "Skills and rules take effect on the next turn. Restart Antigravity if hooks or slash-command menus changed.",
      },
      null,
      2
    ) + "\n"
  );

  if (!validation.ok) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  const code = err && typeof err.exitCode === "number" ? err.exitCode : 1;
  process.stderr.write(`pstack update failed: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(code);
});
