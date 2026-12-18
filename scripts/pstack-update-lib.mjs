import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REPO_OWNER = "zlingsen7";
export const REPO_NAME = "pstack";
export const REPO_BRANCH = "main";
export const REPO_URL = `https://github.com/${REPO_OWNER}/${REPO_NAME}`;
export const RAW_PLUGIN_JSON_URL = `https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/${REPO_BRANCH}/plugin.json`;
export const TARBALL_URL = `${REPO_URL}/archive/refs/heads/${REPO_BRANCH}.tar.gz`;
export const ZIP_URL = `${REPO_URL}/archive/refs/heads/${REPO_BRANCH}.zip`;

export const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
export const SNOOZE_DURATION_MS = 24 * 60 * 60 * 1000;
export const FETCH_TIMEOUT_MS = 5000;

const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

export function resolvePluginRoot(explicitTarget) {
  if (explicitTarget) return path.resolve(explicitTarget);
  if (process.env.PLUGIN_ROOT) return path.resolve(process.env.PLUGIN_ROOT);
  const here = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(here, "..");
}

export function resolveStatePath(explicitPath) {
  if (explicitPath) return path.resolve(explicitPath);
  if (process.env.PSTACK_UPDATE_STATE) return path.resolve(process.env.PSTACK_UPDATE_STATE);
  if (process.env.PLUGIN_DATA) return path.join(path.resolve(process.env.PLUGIN_DATA), "update-state.json");
  return path.join(os.homedir(), ".agents", "pstack-update-state.json");
}

export function parseSemver(raw) {
  if (typeof raw !== "string") return null;
  const match = SEMVER_RE.exec(raw.trim());
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] || "",
  };
}

export function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;
  if (pa.prerelease === pb.prerelease) return 0;
  if (!pa.prerelease) return 1;
  if (!pb.prerelease) return -1;
  return pa.prerelease > pb.prerelease ? 1 : -1;
}

export function readPluginManifest(pluginRoot) {
  const manifestPath = path.join(pluginRoot, "plugin.json");
  const raw = fs.readFileSync(manifestPath, "utf8");
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object") {
    throw new Error(`Invalid plugin.json at ${manifestPath}`);
  }
  return parsed;
}

export function readLocalVersion(pluginRoot) {
  const manifest = readPluginManifest(pluginRoot);
  if (!parseSemver(manifest.version)) {
    throw new Error(`Invalid semver version in plugin.json: ${String(manifest.version)}`);
  }
  return manifest.version.trim();
}

export function emptyState() {
  return {
    lastCheckedAt: 0,
    latestVersion: "",
    snoozedUntil: 0,
    skippedVersion: "",
    lastError: "",
  };
}

export function readState(statePath) {
  try {
    const raw = fs.readFileSync(statePath, "utf8");
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object") return emptyState();
    return {
      lastCheckedAt: typeof data.lastCheckedAt === "number" ? data.lastCheckedAt : 0,
      latestVersion: typeof data.latestVersion === "string" ? data.latestVersion : "",
      snoozedUntil: typeof data.snoozedUntil === "number" ? data.snoozedUntil : 0,
      skippedVersion: typeof data.skippedVersion === "string" ? data.skippedVersion : "",
      lastError: typeof data.lastError === "string" ? data.lastError : "",
    };
  } catch {
    return emptyState();
  }
}

export function writeStateAtomic(statePath, state) {
  const dir = path.dirname(statePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${statePath}.tmp.${process.pid}.${Date.now()}`;
  const payload = JSON.stringify(state, null, 2) + "\n";
  fs.writeFileSync(tmpPath, payload, "utf8");
  fs.renameSync(tmpPath, statePath);
}

export function shouldNotify({ localVersion, state, now = Date.now() }) {
  if (!state || !parseSemver(state.latestVersion) || !parseSemver(localVersion)) {
    return false;
  }
  if (compareSemver(state.latestVersion, localVersion) <= 0) {
    return false;
  }
  if (state.skippedVersion && state.skippedVersion === state.latestVersion) {
    return false;
  }
  if (state.snoozedUntil && now < state.snoozedUntil) {
    return false;
  }
  return true;
}

export function isCacheStale(state, now = Date.now(), intervalMs = CHECK_INTERVAL_MS) {
  if (!state || !state.lastCheckedAt) return true;
  return now - state.lastCheckedAt >= intervalMs;
}

export async function fetchRemoteManifest({
  url = process.env.PSTACK_UPDATE_MANIFEST_URL || RAW_PLUGIN_JSON_URL,
  timeoutMs = FETCH_TIMEOUT_MS,
} = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "pstack-antigravity-updater",
        "Cache-Control": "no-cache",
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching ${url}`);
    }
    const manifest = await res.json();
    if (!manifest || manifest.name !== REPO_NAME || !parseSemver(manifest.version)) {
      throw new Error(`Unexpected remote plugin.json payload from ${url}`);
    }
    return manifest;
  } finally {
    clearTimeout(timer);
  }
}
