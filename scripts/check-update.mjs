import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  CHECK_INTERVAL_MS,
  REPO_URL,
  SNOOZE_DURATION_MS,
  compareSemver,
  fetchRemoteManifest,
  isCacheStale,
  parseSemver,
  readLocalVersion,
  readState,
  resolvePluginRoot,
  resolveStatePath,
  shouldNotify,
  writeStateAtomic,
} from "./pstack-update-lib.mjs";

const SELF_PATH = fileURLToPath(import.meta.url);

function parseArgs(argv) {
  const opts = {
    mode: "hook",
    hours: 24,
    skipVersion: "",
    target: "",
    statePath: "",
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--refresh-bg") opts.mode = "refresh-bg";
    else if (arg === "--check") opts.mode = "check";
    else if (arg === "--status") opts.mode = "status";
    else if (arg === "--snooze") {
      opts.mode = "snooze";
      const next = argv[i + 1];
      if (next && /^\d+$/.test(next)) {
        opts.hours = Number(next);
        i++;
      }
    } else if (arg === "--skip") {
      opts.mode = "skip";
      opts.skipVersion = argv[i + 1] || "";
      i++;
    } else if (arg === "--clear-snooze") {
      opts.mode = "clear-snooze";
    } else if (arg === "--target") {
      opts.target = argv[i + 1] || "";
      i++;
    } else if (arg === "--state") {
      opts.statePath = argv[i + 1] || "";
      i++;
    }
  }
  return opts;
}

function readStdinSafe(timeoutMs = 150) {
  return new Promise((resolve) => {
    if (process.stdin.isTTY) {
      resolve("");
      return;
    }
    let data = "";
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      process.stdin.pause();
      resolve(data);
    };
    const timer = setTimeout(finish, timeoutMs);
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => {
      data += chunk;
    });
    process.stdin.on("end", finish);
    process.stdin.on("error", finish);
    process.stdin.resume();
  });
}

function spawnBackgroundRefresh(pluginRoot, statePath) {
  try {
    const child = spawn(
      process.execPath,
      [SELF_PATH, "--refresh-bg", "--target", pluginRoot, "--state", statePath],
      {
        cwd: pluginRoot,
        detached: true,
        stdio: "ignore",
        windowsHide: true,
        env: { ...process.env },
      }
    );
    child.unref();
  } catch {
    // Fail open: background check failure must never disrupt session start.
  }
}

async function refreshCache(statePath) {
  const now = Date.now();
  const prev = readState(statePath);
  try {
    const manifest = await fetchRemoteManifest();
    const next = {
      ...prev,
      lastCheckedAt: now,
      latestVersion: manifest.version.trim(),
      lastError: "",
    };
    writeStateAtomic(statePath, next);
    return next;
  } catch (err) {
    const next = {
      ...prev,
      lastCheckedAt: now,
      lastError: err instanceof Error ? err.message : String(err),
    };
    try {
      writeStateAtomic(statePath, next);
    } catch {
      // Ignore state write failures in fail-open path.
    }
    return next;
  }
}

function buildHookOutput({ localVersion, latestVersion, pluginRoot, statePath }) {
  const updateScript = path.join(pluginRoot, "scripts", "update-pstack.mjs");
  const checkScript = path.join(pluginRoot, "scripts", "check-update.mjs");
  const userBanner =
    `**pstack update available:** \`v${localVersion}\` -> \`v${latestVersion}\` (${REPO_URL}).`;

  const agentInstruction = [
    `[pstack update available] Installed version is v${localVersion}; latest version on ${REPO_URL} is v${latestVersion}.`,
    "Once per session (skip in headless `agy -p` mode where `ask_question` is absent), call `ask_question` to ask whether the user wants to update pstack now, with these three options:",
    `1. "(Recommended) 立即后台更新 pstack 到 v${latestVersion}"`,
    '2. "24 小时后再提醒"',
    `3. "跳过 v${latestVersion}"`,
    "Handle the user's choice:",
    `- Update now: launch \`node "${updateScript}" --target "${pluginRoot}" --state "${statePath}"\` via \`run_command\` with \`WaitMsBeforeAsync: 500\` so it runs as a background task without blocking the conversation.`,
    `- Snooze 24h: run \`node "${checkScript}" --snooze 24 --state "${statePath}"\`.`,
    `- Skip version: run \`node "${checkScript}" --skip ${latestVersion} --state "${statePath}"\`.`,
    "After handling or snoozing the update prompt, continue fulfilling the user's original request.",
  ].join("\n");

  return {
    injectSteps: [
      {
        systemMessage: {
          systemMessage: agentInstruction,
          metadata: {
            user_markdown: userBanner,
          },
        },
      },
    ],
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const pluginRoot = resolvePluginRoot(opts.target);
  const statePath = resolveStatePath(opts.statePath);

  if (opts.mode === "refresh-bg") {
    await refreshCache(statePath);
    return;
  }

  if (opts.mode === "snooze") {
    const state = readState(statePath);
    const hours = opts.hours > 0 ? opts.hours : 24;
    const snoozedUntil = Date.now() + hours * 60 * 60 * 1000;
    writeStateAtomic(statePath, { ...state, snoozedUntil });
    process.stdout.write(
      JSON.stringify({ ok: true, action: "snooze", hours, snoozedUntil, statePath }) + "\n"
    );
    return;
  }

  if (opts.mode === "skip") {
    const state = readState(statePath);
    const ver = opts.skipVersion || state.latestVersion;
    if (!parseSemver(ver)) {
      process.stderr.write(`Invalid version to skip: ${ver}\n`);
      process.exitCode = 1;
      return;
    }
    writeStateAtomic(statePath, { ...state, skippedVersion: ver.trim() });
    process.stdout.write(
      JSON.stringify({ ok: true, action: "skip", skippedVersion: ver.trim(), statePath }) + "\n"
    );
    return;
  }

  if (opts.mode === "clear-snooze") {
    const state = readState(statePath);
    writeStateAtomic(statePath, { ...state, snoozedUntil: 0, skippedVersion: "" });
    process.stdout.write(JSON.stringify({ ok: true, action: "clear-snooze", statePath }) + "\n");
    return;
  }

  if (opts.mode === "check" || opts.mode === "status") {
    const localVersion = readLocalVersion(pluginRoot);
    const state = opts.mode === "check" ? await refreshCache(statePath) : readState(statePath);
    const updateAvailable =
      Boolean(parseSemver(state.latestVersion)) &&
      compareSemver(state.latestVersion, localVersion) > 0;
    const installMode = fs.existsSync(path.join(pluginRoot, ".git")) ? "git" : "copy";
    process.stdout.write(
      JSON.stringify(
        {
          pluginRoot,
          statePath,
          installMode,
          localVersion,
          latestVersion: state.latestVersion || null,
          updateAvailable,
          shouldNotify: shouldNotify({ localVersion, state }),
          lastCheckedAt: state.lastCheckedAt,
          snoozedUntil: state.snoozedUntil,
          skippedVersion: state.skippedVersion || null,
          lastError: state.lastError || null,
        },
        null,
        2
      ) + "\n"
    );
    return;
  }

  // Default: Antigravity SessionStart hook mode. Must stay fast and fail open.
  await readStdinSafe();
  const localVersion = readLocalVersion(pluginRoot);
  const state = readState(statePath);
  const now = Date.now();

  if (isCacheStale(state, now, CHECK_INTERVAL_MS)) {
    spawnBackgroundRefresh(pluginRoot, statePath);
  }

  if (shouldNotify({ localVersion, state, now })) {
    const payload = buildHookOutput({
      localVersion,
      latestVersion: state.latestVersion,
      pluginRoot,
      statePath,
    });
    process.stdout.write(JSON.stringify(payload) + "\n");
  } else {
    process.stdout.write("{}\n");
  }
}

main().catch(() => {
  // Hooks fail open: emit valid empty JSON and exit 0.
  process.stdout.write("{}\n");
});
