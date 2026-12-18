---
name: setup-pstack
description: Configure which models pstack uses for the main role and each subagent role, at what reasoning budget, including custom models exposed by other Antigravity plugins, MCP servers, custom subagents, or CLI extensions. Use for /setup-pstack, "configure pstack models", "pstack budget", or changing pstack's model choices.
---

# Setup pstack

Write pstack's model settings, including an optional `main` model, optional external `channel` declarations, and one model (or panel list) per role:

- **Cursor:** `~/.cursor/rules/pstack-models.mdc`, an always-applied rule.
- **Claude Code:** `~/.claude/rules/pstack-models.md`. Claude Code loads every file in `~/.claude/rules/` into each new session.
- **Antigravity & every other harness** (Codex, Pi, OpenCode, and others): `~/.agents/pstack-models.md`. These harnesses don't load it on their own, so pstack skills (and in Antigravity, the plugin's `rules/AGENTS.md` pointer) read this file when they pick a model.

"The settings file" below means the file for your harness. In Claude Code, if that file is missing, read `~/.agents/pstack-models.md` instead, where older versions of this skill wrote it.

## Steps

### 1. Detect available models

Enumerate the models and model channels available in this session (Antigravity `invoke_subagent`, external MCP servers, custom subagents, CLI model lists, Cursor `Task`, Claude Code `Agent`, OpenCode `task`, Codex `spawn_agent`).

- **In Antigravity:** Gather candidates from all four sources present in the session (see `docs/harness/antigravity.md` for full routing rules):
  1. **Native `invoke_subagent` values:** Start with the fixed tiers `inherit`, `pro`, `flash`, and `flash_lite`. If this session's `invoke_subagent` tool schema accepts arbitrary model strings instead of the 4-tier enum, note that custom slugs can be passed directly.
  2. **External plugin MCP servers:** Inspect loaded MCP servers (and `<appDataDir>/mcp/<server>/` tool schemas) for third-party plugins that expose model-calling or model-listing tools (such as `mumo` or community multi-model MCP plugins). When a server exposes a read-only model-listing tool, call it to retrieve available model IDs, and record a `channel <alias>: mcp <server>/<tool>` candidate.
  3. **External custom subagents:** Inspect the session's registered subagents for third-party agents (excluding built-ins `self`, `research`, `browser`, `image-generator` and pstack's `poteto-agent`, `comment-sicko`). Record each as a `channel <alias>: subagent <TypeName>` candidate.
  4. **Host / CLI extended slugs and user-defined models:** If `agy` is on `PATH`, run `agy models` (with a short timeout) to detect account or community-injected model slugs (for example from extensions such as `antigravity-add-model` or custom gateways), and record `channel agy-cli: cli agy -p --model {model}` when headless CLI dispatch is available. Always allow the user to add any custom model name, vendor, or channel they wired into Antigravity even if auto-detection cannot see it.
- **In other harnesses:** If your harness also has a command that lists the user's models, prefer it for completeness (for example `opencode models` or `pi --list-models`). If you cannot detect any, ask the user to paste the slugs they have access to. Never write a real slug you have not confirmed is available. The aliases `inherit-parent` and `auto` are always valid even though they are not detected slugs.

### 2. Load current state

The default role-to-model mapping is the rule shape shown in step 5 below. If the settings file already exists, read it and treat its `# budget` line, `main` line, `channel` lines, and role values as the current choices. Otherwise start from those defaults. Preserve `main`, all `channel <alias>:` declarations, custom model entries, and `[vendor: ...]` tags. A role line whose label is not in step 5, such as `hardest tasks`, `architect runners`, `reflect tooling`, or `why investigators`, is from a retired role. Drop it.

Older defaults put another Gemini model, then `gemini-4-neon-high`, in the panel seat. So in any settings file, a `gemini-4-neon-high` entry, or a `gemini-4-*` entry other than `gemini-4-neon-*`, in a panel role (`arena runners`, `arena cross-judge pool`, `interrogate reviewers`) is an old default. Each one becomes `gemini-4-neon-xhigh`. A Gemini 4 Neon entry at any other level is the user's choice and stays. Tell the user which entries you replaced.

A settings file with `# defaults: 3` or `# defaults: 4` already uses the current role set and Antigravity tier/custom format. Keep all user choices intact (only upgrade the header to `# defaults: 4` when writing).

A settings file without `# defaults: 3` or `# defaults: 4` comes from an older Cursor setup. That setup wrote a line for every role, so some of its values are old defaults, not choices. Before step 3, replace these values:

- An `arena cross-judge pool` list of exactly one `claude-fable-*` entry, one `claude-opus-*` entry, and one `gemini-*` entry, in any order, takes the role's step 5 list. Fable and Opus are one vendor, so the Fable entry could judge only where the Opus entry also could.
- A `# budget: unlimited` line becomes `large`, because no role runs above `xhigh`.
- If the settings file has no `# defaults: 2` line either, an old slug is one that matches `grok-*`. An old slug in `feature, refactoring`, `bug-fix`, `perf-issue`, `hillclimb`, or `swarm workers` takes the role's step 5 default. In a panel role (`arena runners`, `arena cross-judge pool`, `interrogate reviewers`), a list of exactly one `claude-opus-*` entry and one old slug, in either order, takes the role's step 5 list. In any other list, each old slug becomes `claude-opus-5-5-high-fast`.

Every other value is the user's choice and stays, including custom models, external channels, an old slug in any other role, and every `inherit-parent` or `auto` value. Tell the user which values you replaced.

### 3. Budget, main model, channels, and confirm

**(a) Ask for a budget.** Prefer your structured-question tool (`ask_question` in Antigravity, `AskQuestion` in Cursor, `AskUserQuestion` in Claude Code, `question` in OpenCode) over free text. Offer these three options with these exact labels, and name the current budget when the rule records one. With no rule, say that `large` matches the skill defaults.

- `large — xhigh reasoning`
- `medium — high reasoning`
- `small — medium reasoning`

**(b) Configure `main` and external custom models (Antigravity and multi-provider setups).** Show what step 1 discovered (native tiers, any external MCP plugins, third-party custom subagents, and `agy models` slugs). Ask whether the user wants to:
1. Keep `main: auto` (follow the current chat model) or set `main` to a specific host/custom model (and optional `[vendor: <name>]`, or an external MCP channel for lead decisions).
2. Bind any detected external-plugin/custom models or enter additional custom models and channels manually (for each manually added model, capture the model ID, optional vendor, and dispatch channel: native slug, `mcp <server>/<tool>`, `subagent <TypeName>`, or `cli <command-template>`).

Skip extra prompts if the user chooses native tiers only.

**(c) Apply budget and build working table.** Build the working table from the skill defaults, and on a re-run keep any `main`, `channel`, custom model, family, list, or alias (`inherit-parent`, `auto`) the user explicitly set.

- **In Antigravity:** For roles not pinned to a custom model or external channel, map the budget to native `invoke_subagent` `Model` tiers (`pro`, `inherit`, `flash`, `flash_lite`):
  - `large`: `feature, refactoring`, `bug-fix`, `perf-issue`, `hillclimb`, `judgment and prose` → `pro`; `swarm workers` → `inherit`; `arena runners`, `interrogate reviewers` → `pro, inherit, flash`; `arena cross-judge pool` → `pro, flash`.
  - `medium`: primary coding and judgment roles → `inherit`; `swarm workers` → `flash`; `arena runners`, `interrogate reviewers` → `inherit, flash, flash_lite`; `arena cross-judge pool` → `pro, flash`.
  - `small`: primary coding and judgment roles → `flash`; `swarm workers` → `flash_lite`; `arena runners`, `interrogate reviewers` → `flash, flash_lite`; `arena cross-judge pool` → `flash, inherit`.
  Keep any role the user pinned to a valid Antigravity tier, alias (`inherit-parent`, `auto`), external channel (`<alias>:<model>` / `mcp:...` / `subagent:...` / `cli:...`), or confirmed custom model slug. When the user enabled external multi-vendor models, suggest placing distinct vendors in `arena runners`, `arena cross-judge pool`, and `interrogate reviewers` so cross-vendor judging works.

- **In other harnesses:** Families are the ones Phase A of the **arena** skill defines, so Fable is its own family. Each role has a target effort, which is its default's effort moved by the budget. `large` keeps it, `medium` lowers it one step, and `small` lowers it two steps, on the ladder `xhigh` > `high` > `medium` > `low`. No role runs above `xhigh`, and a target at the bottom of the ladder stays there. Most defaults are at `xhigh`, and each budget label names where those land. Set the effort token of every real slug in the role, panel entries included, to the role's target. The effort token is the last token, or the one before a trailing `fast`. If the result is not a detected slug, use the same family's detected slug with the highest effort at or below the target, else mark the role as needing a choice. `inherit-parent` and `auto` do not change. So `medium` turns `claude-opus-5-5-xhigh-fast` into `claude-opus-5-5-high-fast` and `claude-opus-5-5-high-fast` into `claude-opus-5-5-medium-fast`, and `small` turns them into `claude-opus-5-5-medium-fast` and `claude-opus-5-5-low-fast`. Opus 5.5 always runs its `-fast` slug, so every Opus 5.5 value ends in `-fast`. Fable 5.2 and Gemini have no fast slug, so never write one. Gemini 4 Neon slugs run from `low` to `xhigh` with no `max` or `fast` slug, so its seat runs at `gemini-4-neon-xhigh`, its top slug. A Gemini 4 Neon entry in a panel role takes its own target, `xhigh` moved by the budget, so `large` keeps `gemini-4-neon-xhigh`, `medium` writes `gemini-4-neon-high`, and `small` writes `gemini-4-neon-medium`.

**(d) Show the full configuration and confirm.** Show `main`, any declared `channel` lines, and every role with its model (marking any unresolved model as needing a choice). Also list each line step 2 dropped. Ask whether to accept as-is or change specific roles, offering native tiers, detected external/custom models, manual custom entry, plus `inherit-parent` and `auto` (both mean: this role runs on the parent chat model) as options. Prefer your structured-question tool over free text. For panel roles (`arena runners`, `interrogate reviewers`) the value is a list, and one subagent or external call runs per entry, alias entries included, so the list length sets the count. `arena cross-judge pool` is also a list, but Arena runs one judge. It tries only values from a vendor other than `main` (or the parent chat model), in list order, so order it by preference. Fable and the other Claude models are one vendor. An `inherit-parent` or `auto` value never judges. `swarm workers` is the default model for every worker unless a race or comparison assigns another model per arm.

### 4. Validate

- Every native slug or tier must be in the detected set (and at `xhigh` or below on harnesses that use effort tokens).
- `inherit-parent` and `auto` always pass.
- In Antigravity, any external channel reference (`<alias>:<model>` or `<alias>`) must have a matching `channel <alias>:` line (or use inline `mcp:<server>/<tool>:<model>`, `subagent:<TypeName>`, or `cli:<template>`), and every custom model slug must either be detected in step 1 or explicitly confirmed by the user.
- Warn once if a read-only MCP channel is assigned to a write role (`feature, refactoring`, `bug-fix`, `perf-issue`, `hillclimb`), explaining that the parent will apply returned patches locally.
- If any entry is invalid or unconfirmed, stop and ask again.

### 5. Write the rule

Write the settings file with `# defaults: 4`, a `# budget` line with the chosen label and the effort that label names, `main:`, any `channel` declarations, and one line per role, using the same labels poteto-mode uses. In Cursor, include the frontmatter below with `alwaysApply: true`. In Antigravity and other harnesses, write the settings file without the frontmatter (start at the first `#` line). Overwrite the whole file so re-runs stay idempotent.

**Antigravity example (native tiers + optional external plugin/custom models):**

```text
# pstack model configuration. One line per role. Delete a line to fall back to the skill default.
# `inherit-parent` or `auto` as a value: the role runs on the parent chat model. Alias entries in a panel list still count toward its fan-out.
# Optional external channels: `channel <alias>: mcp <server>/<tool> | subagent <TypeName> | cli <command-template>`
# Optional vendor tag on any entry: `<target> [vendor: <name>]`
# defaults: 4
# budget: large (xhigh)
main: auto
# channel mumo: mcp mumo/ask_model
# channel agy-cli: cli agy -p --model {model}
feature, refactoring: pro
bug-fix: pro
perf-issue: pro
hillclimb: pro
judgment and prose: pro
arena runners: pro, inherit, flash
arena cross-judge pool: pro, flash
swarm workers: inherit
interrogate reviewers: pro, inherit, flash
```

(Only write active `channel` lines when the user binds external channels; omit commented-out examples unless none are configured and the user wants a template.)

**Cursor / Claude Code shape:**

```text
---
description: pstack per-role model choices (overrides skill defaults)
alwaysApply: true
---
# pstack model configuration. One line per role. Delete a line to fall back to the skill default.
# `inherit-parent` or `auto` as a value: the role runs on the parent chat model (omit the subagent `model` and spawn a general-purpose subagent). Alias entries in a panel list still count toward its fan-out.
# defaults: 4
# budget: large (xhigh)
main: auto
feature, refactoring: claude-opus-5-5-xhigh-fast
bug-fix: claude-opus-5-5-xhigh-fast
perf-issue: claude-opus-5-5-xhigh-fast
hillclimb: claude-opus-5-5-xhigh-fast
judgment and prose: claude-opus-5-5-xhigh-fast
arena runners: claude-fable-5-2-high, claude-opus-5-5-high-fast, gemini-4-neon-xhigh
arena cross-judge pool: claude-opus-5-5-high-fast, gemini-4-neon-xhigh
swarm workers: claude-opus-5-5-high-fast
interrogate reviewers: claude-fable-5-2-high, claude-opus-5-5-high-fast, gemini-4-neon-xhigh
```

### 6. Confirm

Tell the user which file was written and summarize `main`, any active external channels, and any fallback notes (such as read-only MCP channels on write roles or bare custom slugs that depend on `/swarm` or `agy -p`). In Cursor and Claude Code, it applies to new sessions. In Antigravity and other harnesses, pstack skills read `~/.agents/pstack-models.md` on every run immediately. Re-running `/setup-pstack` updates it.

### 7. Offer a verification skill (optional)

Check whether the project has a way to drive the real app for proof (a `verify-*` skill, or an existing harness). If not, offer once: "want a project-local verification skill, so agents can drive the app the way a user does and prove changes work? I can generate one with /create-verification-skill." On yes, invoke `/create-verification-skill` (resolves wherever pstack is installed: workspace, user, or plugin). On no, move on without pushing.

### 8. Offer a formal verification skill (optional)

Check whether the project already has a formal verification skill (a project skill that runs a model checker, a proof, or another verifier against the code). If not, offer once: "want a formal verification skill, so agents can prove a key property of your code holds in every case in scope, not only the cases tests reach? I can generate one with /create-formal-verification-skill." On yes, invoke `/create-formal-verification-skill` (resolves wherever pstack is installed: workspace, user, or plugin). On no, move on without pushing.
