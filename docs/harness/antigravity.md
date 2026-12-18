# pstack in Antigravity

pstack skills use Cursor names. This reference covers Google Antigravity across Antigravity CLI (`agy`), Antigravity App, and Antigravity IDE for this native Antigravity plugin fork. Read this file once per session, then map each Cursor name in a skill with the tables below. `<pstack>` means the folder that holds `skills/` and `docs/`. If a Cursor field has no row, drop it and say so. Never pass a field or value the tool schema rejects.

Install pstack as a native plugin:

- **Global install.** Copy or clone this repository as a real directory into `~/.gemini/config/plugins/pstack/` (do **not** use a Windows Junction or symlink, which the Antigravity UI plugin loader skips), or run `agy plugin install <local-dir>`. Antigravity loads the root `plugin.json`, `rules/AGENTS.md`, bundled skills (including `/pstack-swarm`, renamed from `swarm` to avoid colliding with Antigravity's built-in `/swarm`), and both bundled subagents (`poteto-agent` and `comment-sicko`).
- **Workspace install.** Place the repository in `.agents/plugins/pstack/` or register its parent folder in `<workspace>/.agents/plugins.json`.

## Tools

| Cursor | Antigravity |
| --- | --- |
| `Task` | `invoke_subagent` with `TypeName`, `Role`, `Prompt`, and optional `Model` and `Workspace`. Use `send_message` to message an active or idle subagent, `manage_subagents` to list or kill subagents, `define_subagent` to create a transient subagent, and `run_workflow` for large Python-orchestrated fan-outs. |
| `AskQuestion` | `ask_question`. In headless `agy -p` mode it is absent, so ask in plain text or follow autonomous-run rules. |
| Open a todolist, or copy steps into the todolist tool | Use `update_steps` for lists of 3 to 12 imperative steps. If the checklist has fewer than 3 or more than 12 items, keep the list in your reply and update it at each phase. |
| Run another pstack skill (`/name` or "the **name** skill") | `read_file` on `<pstack>/skills/<name>/SKILL.md` and follow it. Use `pstack-swarm` in place of `swarm`. |
| `/loop` | `schedule` with `DurationSeconds` for a one-shot timer or `CronExpression` for a recurring cron, or the `/schedule` slash command. |
| `control-ui` | Built-in `browser` subagent (`/browser`) for web UI checks, screenshots, and console or network inspection. Use Playwright or CDP where needed. |
| `control-cli` | `run_command`. Use tmux or a PTY for interactive TUIs. |
| `create-skill` | Built-in `agy-customizations` skill (`/agy-customizations`), or follow the Agent Skills format at agentskills.io. |
| `Grep`, `Glob` | Built-in search tools when the session offers them, or `run_command` with `rg`. |

## Subagent fields

| Cursor | Antigravity |
| --- | --- |
| `subagent_type: generalPurpose` | `TypeName: "self"`. It inherits the parent's toolset and system prompt. |
| `poteto-agent` | On a plugin install of this fork, `poteto-agent` loads as a bundled subagent (`TypeName: "poteto-agent"`). Start `Prompt` with `"Read <pstack>/skills/poteto-mode/worker.md before anything else."`, then give the task and `<pstack>/skills/poteto-mode/SKILL.md`'s absolute path. If not registered (for example on a standalone skill install), fall back to `TypeName: "self"` and also instruct it to read `<pstack>/skills/poteto-mode/SKILL.md` in full before any work. |
| `comment-sicko` | On a plugin install, `comment-sicko` loads as a bundled read-only subagent (`TypeName: "comment-sicko"`). Otherwise spawn `TypeName: "self"` with `<pstack>/skills/no-comments/references/comment-sicko.md` verbatim, then the scope. |
| `readonly: true` | `TypeName: "research"`. It runs in a read-only sandbox with no network access. When the task needs MCP tools or network access without file edits, use `TypeName: "self"`, tell it not to edit files, and check `git status` afterward. |
| `readonly: false` | `TypeName: "self"` (or `"poteto-agent"` inside `/poteto-mode` playbooks). Keeps write tools, shell access, and MCP servers. |
| `environment: "cloud"` | `Workspace: "branch"` for an isolated clone, or `Workspace: "share"` for an isolated working copy that shares repository storage. Name the branch or commit the worker checks out. |
| `environment: "local"` | `Workspace: "inherit"` (default). |
| `cloud_base_branch: <b>` | Set `Workspace` to `"branch"` or `"share"`, and tell the subagent to check out `<b>` first. |
| `run_in_background: true` | Omit. `invoke_subagent` always runs in the background and notifies you when it finishes. Do not poll. |
| `resume` | Follow poteto-mode's fresh-subagent default. When the task must reuse an active or idle subagent, message its `conversationId` with `send_message` instead of calling `invoke_subagent`. |
| `file_attachments` | List the file paths in `Prompt`. |

## Models

pstack reads `~/.agents/pstack-models.md` at task start when it exists. The file supports native Antigravity tiers, a `main` model declaration, and custom models exposed through other plugins, MCP servers, custom subagents, CLI runners, or extended host model lists.

### Supported entry types

| Entry form | Example | How pstack runs it in Antigravity |
| --- | --- | --- |
| Alias | `auto`, `inherit-parent` | Native `invoke_subagent` (`TypeName: "self"`, omit `Model`). |
| Native tier | `inherit`, `pro`, `flash`, `flash_lite` | Native `invoke_subagent` with `Model: "<tier>"`. |
| MCP plugin channel | `mumo:gpt-5.4` or `mcp:mumo/ask_model:gpt-5.4` | Call the external plugin's MCP tool via `call_mcp_tool` (read its schema under `<appDataDir>/mcp/<server>/` first). Pass the brief, relevant file contents or diff, and model ID. |
| Custom subagent channel | `ext-claude` or `subagent:claude-coder` | Native `invoke_subagent` with `TypeName: "<TypeName>"`. Omit `Model` unless the entry also gives a valid tier or accepted slug. |
| CLI channel | `agy-cli:deepseek-r1` | Run the declared CLI command template via `run_command` inside an isolated `git worktree` for write roles (or read-only for reviewers), replacing `{model}` with the model ID. Collect the diff and report, then clean up temporary worktrees. |
| Bare custom slug | `claude-opus-4-6`, `deepseek-r1` | Resolve in order: (1) pass `Model: "<slug>"` to `invoke_subagent` only if this session's tool schema accepts arbitrary strings instead of the fixed 4-tier enum; (2) if an explicit `/swarm` session is active and `swarm(action="models", all=true)` lists `<slug>`, pin it with `swarm(action="add", model="<slug>")`; (3) if a declared `cli` or `mcp` channel or `agy -p --model <slug>` supports `<slug>`, dispatch through it; (4) fall back to a native tier (`pro` for frontier code/judgment, `inherit` for general workers, `flash` for lightweight work) and state the fallback explicitly in the reply. |

Any entry may carry an optional `[vendor: <name>]` tag, such as `mumo:gpt-5.4 [vendor: openai]` or `deepseek-r1 [vendor: deepseek]`. When omitted, infer the vendor from the model prefix (`claude-*` and `fable-*` map to `anthropic`; `gemini-*` maps to `google`; `gpt-*`, `o1-*`, `o3-*`, `o4-*`, and `codex-*` map to `openai`; `deepseek-*` maps to `deepseek`; `kimi-*` and `moonshot-*` map to `moonshot`; `qwen-*` maps to `alibaba`; `glm-*` maps to `zhipu`).

### Cursor default fallback mapping

When `~/.agents/pstack-models.md` is absent or leaves a role unset, map the upstream Cursor defaults to native tiers:

| Cursor | Antigravity default |
| --- | --- |
| `auto` or `inherit-parent` | `Model: "inherit"`, or omit `Model`. |
| Frontier code, judgment, and prose (`claude-opus-*`, `claude-fable-*`, `gemini-4-neon-xhigh`) | `Model: "inherit"` when the parent runs a frontier model, or `Model: "pro"`. |
| Fast or lightweight sweeps, such as transcript slicing | `Model: "flash"` or `Model: "flash_lite"`. |
| `~/.cursor/rules/pstack-models.mdc` | `~/.agents/pstack-models.md`. |

### Read-only MCP channels on write roles

External model MCP tools (such as `mumo` or multi-model chat MCP servers) often return text without workspace write or shell access. They fit read-only judgment roles (`arena cross-judge pool`, `judgment and prose`, design reviews) directly. When a user assigns a read-only MCP channel to a write or execution role (`feature, refactoring`, `bug-fix`, `arena runners`, `interrogate reviewers`), ask the external model for a concrete unified diff or repro command, then apply or run it locally in an isolated worktree from the parent agent and verify the real result. State when a channel ran read-only.

### Main model (`main`) and cross-vendor judging

`~/.agents/pstack-models.md` supports an optional `main:` line so users can record or customize their main model:

- `main: auto` follows whatever model the current Antigravity session runs.
- `main: <model> [vendor: <vendor>]` records the user's host or custom-injected main model (for example from a third-party Antigravity model extension or `agy --model`). If the current session visibly runs a different model, emit one short non-blocking notice at task start and proceed.
- `main: <mcp-channel>:<model> [vendor: <vendor>]` lets a lighter host session act as executor while consulting the named external model for high-leverage architecture and final judgment calls.

For review panels (`arena` and `interrogate`):

- When runners and `arena cross-judge pool` resolve to distinct external or custom models (via `mcp`, `subagent`, `cli`, active `/swarm`, or accepted custom slugs) whose vendor differs from `main` (or the current parent vendor), run Phase C cross-vendor judging normally.
- When all available entries collapse to Antigravity's four opaque tiers (`inherit`, `pro`, `flash`, `flash_lite`) with no distinct vendor guarantee, state that limitation and skip vendor-dependent cross-judging.

Never pass an unsupported slug to `invoke_subagent` when its tool schema restricts `Model` to the four-tier enum. Call `swarm` only when the user invoked `/swarm` or a swarm is active.

## setup-pstack

Follow `skills/setup-pstack/SKILL.md` with these Antigravity rules:

- **Multi-source detect.** Gather available models from all four sources present in the session:
  1. Native `invoke_subagent` `Model` values (`inherit`, `pro`, `flash`, `flash_lite`, plus any extended slugs accepted by its schema).
  2. Loaded third-party MCP servers that expose model-calling or model-listing tools (such as `mumo` or community multi-model MCP plugins). Inspect `<appDataDir>/mcp/<server>/` schemas and query any model-listing tool when safe.
  3. Third-party custom subagents registered in the session (excluding built-ins `self`, `research`, `browser`, `image-generator` and pstack's own `poteto-agent`, `comment-sicko`).
  4. Account or community-injected model slugs from `agy models` (when `agy` CLI is available) plus any custom model or channel the user enters directly.
- **Channels and `main`.** Write `channel <alias>: <kind> <target>` lines for any external MCP, custom subagent, or CLI channel the user binds. Write `main:` for the user's chosen main model (`auto` by default).
- **Defaults.** Start from the Antigravity `large` / `medium` / `small` tier presets when no custom models are selected, preserve every user-pinned `main`, `channel`, custom model, and `[vendor: ...]` tag on re-runs, and never claim native tiers alone guarantee distinct vendors.
- **Write.** Write `~/.agents/pstack-models.md` with no frontmatter, starting at the `#` comment lines, including `# defaults: 4` and `# budget`, overwriting the whole file.

## Paths

| Cursor | Antigravity |
| --- | --- |
| `.cursor/skills/` | `.agents/skills/` at the workspace root and ancestor directories up to the repository root (`.agent/skills/` is legacy). |
| `~/.cursor/skills/` | `~/.gemini/config/skills/`, shared by Antigravity App and Antigravity CLI. Antigravity CLI also reads `~/.gemini/antigravity-cli/skills/` and `~/.gemini/skills/`. |
| `~/.cursor/plugins/`, `.cursor-plugin/plugin.json` | `~/.gemini/config/plugins/` for global installs or `.agents/plugins/` for workspace installs. Plugin manifests use `plugin.json` or `.antigravity-plugin/plugin.json`. |
| `.cursor/rules/*.mdc`, always-applied rules | Use `AGENTS.md` or `GEMINI.md` for always-on rules with no frontmatter, or `~/.gemini/AGENTS.md` and `~/.gemini/config/AGENTS.md` globally. Rule files also live in `.agents/rules/*.md` (workspace) and `~/.gemini/config/rules/*.md` (global) with YAML frontmatter (`trigger` set to `always_on`, `model_decision`, `glob`, or `manual`). Antigravity ignores `.mdc` files. |
| Custom subagents (`agents/*.md`) | `.agents/agents/<name>.md` for workspace agents, `~/.gemini/config/agents/<name>.md` for global agents, or `<plugin>/agents/<name>.md` for plugin agents. |
| `https://github.com/cursor/plugins/blob/main/pstack/<path>` | `<pstack>/<path>` when that file exists locally. Read the local copy and never fetch it. Give the user the URL when they need a link. |
| Transcripts in `~/.cursor/projects/<slug>/agent-transcripts/` | `<appDataDir>/brain/<conversation-id>/.system_generated/logs/transcript.jsonl` (compact) and `transcript_full.jsonl` (full). `<appDataDir>` is `~/.gemini/antigravity-cli` for Antigravity CLI or `~/.gemini/antigravity` for Antigravity App and Antigravity IDE. Run `agy conversations list` to list saved conversations. Read only the active workspace's sessions. |

## Cursor-only features

Antigravity has no Cursor Automations, Bugbot, Cursor cloud agents dashboard, or built-in PR tool. When a step needs one, put one line in your reply, `Skipped in Antigravity: <step>. <reason>.`, then go on to the next step. Do not stop, ask, or retry. When a later step needs what the skipped step made, such as a URL or a key, leave a placeholder and name it in the line.

| Cursor | Antigravity |
| --- | --- |
| Cursor Automations: routines, `update_state` routine calls, `api2.cursor.sh/automations` webhooks, routine wakes, and `SendToUser` secret requests | Skip with the line. |
| Bugbot | Bugbot comments on a GitHub PR are ordinary review threads, so triage them with `gh`. Skip a step that starts, waits for, or configures Bugbot. |
| Cursor cloud agents | `environment: "cloud"` maps to `Workspace: "branch"` or `"share"`, as in Subagent fields. Skip a step that needs Cursor's cloud dashboard or machine. |
| A built-in PR tool | Use the forge command that the step gives, such as `gh pr create`. That is not a skip, so write no line. |
