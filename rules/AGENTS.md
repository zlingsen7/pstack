# pstack for Antigravity

The `pstack` plugin is active in this environment.

- **Entry point:** Use `/poteto-mode` for rigorous playbook-driven engineering, or invoke any specialized skill directly (`/how`, `/why`, `/architect`, `/arena`, `/pstack-swarm`, `/interrogate`, `/no-comments`, `/no-prose`, `/tdd`, `/reflect`, `/setup-pstack`, `/update-pstack`, `/poteto-help`).
- **Model configuration:** If `~/.agents/pstack-models.md` exists, pstack skills read it to resolve `main`, external `channel` declarations, and per-role models (native Antigravity tiers `inherit`, `pro`, `flash`, `flash_lite`, plus custom models exposed by external plugins/MCP servers, custom subagents, CLI runners, or host extensions; see `docs/harness/antigravity.md`). Run `/setup-pstack` to configure or update it.
- **Update notifications:** When a `SessionStart` hook injects `[pstack update available]`, offer one `ask_question` prompt (skip in headless `-p` mode) to update in the background, snooze 24 hours, or skip that version, then continue the user's task.
- **Swarm naming:** To avoid colliding with Antigravity's built-in `/swarm` message-board tool, pstack's fan-out skill is named `/pstack-swarm`.
- **Context discipline:** Skills and `principle-*` leaves are loaded on demand via `read_file`. Do not preload them unnecessarily.
