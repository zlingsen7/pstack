---
name: update-pstack
description: Check for pstack plugin updates from GitHub and run a safe background update for git-clone or copied installs. Use for /update-pstack, "check pstack update", or "update pstack".
---

# Update pstack

Check whether a newer version of `pstack` is published at `https://github.com/zlingsen7/pstack`, prompt for confirmation, and apply the update in the background.

## Steps

### 1. Locate the installed plugin root

Find the `<pstack>` directory containing `scripts/check-update.mjs` and `scripts/update-pstack.mjs` (typically the parent of this skill's `skills/update-pstack/` folder, `~/.gemini/config/plugins/pstack`, or `<workspace>/.agents/plugins/pstack`).

### 2. Check remote version

Run synchronously:

```bash
node "<pstack>/scripts/check-update.mjs" --check --target "<pstack>"
```

Read the JSON output (`localVersion`, `latestVersion`, `updateAvailable`, `installMode`).

- If `updateAvailable` is `false`, report that `pstack` is already up to date (`v<localVersion>`) and stop.
- If the check failed (offline or network error), report `lastError` and stop.

### 3. Confirm action

If the user has not already explicitly confirmed updating right now, call `ask_question` (in headless `agy -p` mode, ask in plain text) with three options:

- `(Recommended) 立即后台更新 pstack 到 v<latestVersion>`
- `24 小时后再提醒`
- `跳过 v<latestVersion>`

### 4. Execute chosen action

- **Update now:** Run the updater in the background via `run_command` with `WaitMsBeforeAsync: 500` so the conversation is not blocked:
  ```bash
  node "<pstack>/scripts/update-pstack.mjs" --target "<pstack>"
  ```
  Tell the user that the background update has started and the system will notify them once it finishes. When the background task completes, report `beforeVersion` -> `afterVersion`, `mode` (`git` or `copy`), `agy plugin validate` status, and whether an Antigravity restart is recommended (needed when hooks or slash commands changed).
- **Snooze 24h:** Run `node "<pstack>/scripts/check-update.mjs" --snooze 24` and confirm reminders are paused for 24 hours.
- **Skip version:** Run `node "<pstack>/scripts/check-update.mjs" --skip <latestVersion>` and confirm this version will not prompt again.

## Safety rules

- Never force-overwrite a git install with uncommitted changes. If `update-pstack.mjs` exits with code 2 because of dirty files or a non-`main` branch, report the reason and leave the directory untouched.
- User model settings live in `~/.agents/pstack-models.md` outside the plugin folder and are never modified by updates.
