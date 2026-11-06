# Verification — Super PTC Mode

Verdict: **PASS** for bundle `@local/dsh-super-ptc-mode` v1.0.0 (preset id `super-ptc`) on DSH desktop **0.2.1-rc.5** on Windows. All acceptance criteria and all static bundle checks passed; no bundle defect was found.

This document is a public, sanitized summary of the verification run. Raw evidence (session logs, request headers, system message dumps, UI screenshots, plugin-manager snapshots) was captured during that run and is summarized below.

## Scope

The run verified the installed preset end to end: that the bundle installs and stays live, that the preset is offered and mounts, that the persisted system prompt carries the doctrine, that PTC presentation exposes only `run_code`, that the generated SDK declares the Agent Teams bindings, that those bindings are callable from a `run_code` program, and that real delegation into a teammate plus a shared task actually happens. It also re-checked the shipped files statically (manifest, locale, icon, composition, doctrine, README).

It is not a security review, a compatibility matrix, or a performance benchmark.

## Environment

| Item | Value |
|---|---|
| Bundle | `@local/dsh-super-ptc-mode` v1.0.0, installed from a local checkout (linked directory) |
| Preset row | `preset-super-ptc` → config `id: super-ptc`, `order: 5` |
| Host | DSH desktop app 0.2.1-rc.5 |
| OS | Windows |
| Profile | DSH profile with the Agent Teams experimental bundle enabled |
| Surfaces used | live Host inspection, mounted session log, DSH desktop UI |
| Model / permissions | left at the profile defaults; not changed by the test |

## Acceptance criteria

| # | Criterion | Result | Evidence |
|---|---|---|---|
| AC0 | Bundle installed and live | **PASS** | `plugin_manager list_bundles` reports the bundle `enabled:true`, `installed:true`, version `1.0.0`; the `preset-super-ptc` plugin row is `enabled:true` with a live fiber. |
| AC1 | Preset visible in the new-session roster | **PASS** | The preset picker listed five modes — 标准模式 / PTC 模式 / 极简模式 / 创造模式 / **超级 PTC 模式** — with the bundle description “PTC 呈现 + 超级委派策略：默认先拆分独立工作流，组建 Agent Teams，维护共享任务板，并对队友产物做验证后再收尾。” The English locale title `Super PTC Mode` was verified statically. See `screenshots/preset-picker.png`. |
| AC2 | Session mounts the preset | **PASS** | A throwaway session selected `super-ptc` (live selection history ends at `super-ptc`), completed a full turn, and persisted a request header and system message; the session header chip rendered `super-ptc`. No mount-refusal diagnostic. |
| AC3 | System prompt contains the doctrine | **PASS** | The persisted `system/message` contains the full normalized persona suffix from `cordis.patch.yml` verbatim (4,292 chars), positioned after the PTC SDK instructions and tool guidance, so it renders last as the deployment persona suffix. |
| AC4 | PTC presentation is active | **PASS** | The persisted `request/header` tool list is exactly `["run_code"]` (one tool). No `spawn_teammate`, `send_message`, `team_task_*`, or legacy subagent schema is directly callable; every recorded tool call is `run_code`. |
| AC5 | Generated SDK exposes the Team tool bindings | **PASS** | The generated-SDK region of the system message declares all nine: `spawn_teammate`, `send_message`, `list_agents`, `wait_agent`, `interrupt_agent`, `team_task_create`, `team_task_list`, `team_task_get`, `team_task_update`. |
| AC6 | Team tools are callable from `run_code` | **PASS** | Nested PTC dispatches succeeded with `isError:false`: `team_task_create`, `spawn_teammate`, `list_agents` (2), `wait_agent` (2), `team_task_list` (2), plus directory access. Zero failed dispatches. The teammate's own session also dispatched `team_task_get`, `team_task_update`, and `send_message` successfully from its `run_code` program. |
| AC7 | Real delegation happens | **PASS** | The team record shows the member going `provisioning → active`, the shared task going `pending → in_progress → completed` with an owner, and a child session whose parent is the Lead session. The Lead verified the teammate's artifact before reporting the final result. |

## Static bundle checks — 8/8 PASS

| # | Check | Result |
|---|---|---|
| S1 | Manifest: name, version `1.0.0`, `private`, `type: module`, `dsh.bundle.patch`, and declared `exports` / `files` consistent with the shipped files | **PASS** |
| S2 | Locale `en.json` / `zh.json` both provide `meta.title` and `meta.description`, with no template copy | **PASS** |
| S3 | `icon.svg`: valid image, square `0 0 64 64` viewBox, 1,056 bytes, renders when rasterized, no external references, fonts, or embedded raster | **PASS** |
| S4 | No doctrine placeholder remains in the composition | **PASS** |
| S5 | `cordis.patch.yml` parses as YAML (with the Loader's `!!js` tags accounted for) | **PASS** |
| S6 | Preset config: `id: super-ptc`, `order: 5`, name 超级 PTC 模式, 23 plugin rows, exactly one tool-presentation row with `mode: ptc`, exactly one persona row | **PASS** |
| S7 | Persona suffix equals the reviewed doctrine text (4,299 raw chars; 4,292 normalized) and contains the four anchor phrases | **PASS** |
| S8 | README names the preset id `super-ptc` | **PASS** |

## Evidence used

| Evidence | What it records |
|---|---|
| Plugin-manager state snapshot | Bundle installed/enabled/version; `preset-super-ptc` row enabled and active |
| Persisted request header | The tool catalog the model was offered — exactly `["run_code"]` |
| Persisted system message | Doctrine text as rendered, its position, and the generated-SDK declarations |
| Session log | Turn boundaries, `tool/call` records, nested PTC dispatches, `team/*` events, child session |
| Session selection record | The preset selection history for the throwaway session |
| UI screenshots | Preset picker contents, session header chip, restored desktop state |
| Static-check output | Machine-checked manifest, locale, icon, composition, doctrine, and README properties |

## How it was verified

- **PTC presentation.** Read the persisted `request/header` of the mounted session: the tool catalog is a single `run_code` entry, and `run_code`'s description tells the model to call tools as `await tools.<name>(args)` from the generated declarations.
- **Doctrine.** Normalized the persona suffix from the installed composition and matched it against the persisted `system/message`: exact match, and its offset is greater than the `## Writing code for run_code` section, i.e. it has the last word.
- **SDK surface.** Extracted the generated-SDK region of the system message and checked the nine Agent Teams bindings by name, including the parameterless `list_agents` form.
- **Delegation.** From a `run_code` program the Lead created a shared task, spawned one teammate with that task, waited, and read the roster and board. The session log shows the corresponding `team/*` events, the teammate's child session, and successful nested dispatches.
- **Verification discipline.** The Lead checked the teammate's reported artifact (an independent directory listing) before completing the shared task and answering, rather than trusting the completion message.
- **Static checks.** A script re-read the shipped files and asserted the manifest, locale, icon, patch/YAML, doctrine, and README properties listed above.

## Reproduce

1. Install this bundle (see the README) in a DSH 0.2.1-rc.5 profile that enables the Agent Teams experimental bundle and composes the PTC runtime.
2. Create a new session and select **Super PTC Mode** (超级 PTC 模式) in the preset picker.
3. Send a prompt that naturally splits into independent work (for example, two unrelated checks) and let the Lead work.
4. Inspect the session log: `request/header` tools must be exactly `["run_code"]`; `system/message` must contain the doctrine text from `cordis.patch.yml` (normalized) as the trailing persona suffix; the SDK section must list the nine Team bindings.
5. Confirm a `team/task` record moves `pending → in_progress → completed` with an owner, and that a child session exists whose parent is the Lead session.
6. Confirm the final answer reflects checks the Lead actually ran rather than the teammate's completion message.

## Notes and limitations

- The throwaway session reused a pre-existing blank session, so its immutable `session` header may still show the previous preset id; the live selection is recorded in the `agent-preset/selected` history. Scripts should check the selection record, not only the header.
- Teammates spawned from this preset inherit it: they also get the run_code-only presentation and the doctrine prompt. The doctrine's first paragraph scopes its rules to the Team Lead, so teammates behave as members.
- The DSH desktop window was the authenticated surface used for roster observations; an unauthenticated browser surface cannot reach the GUI (it returns an authentication-required response), so UI evidence comes from the desktop window.
- No settings, default preset, permission mode, or existing chat was changed. Throwaway test sessions were created and can be deleted.
- A Host-side quirk in `cordis_inspect_query` (it rejects a non-default `input` value) is unrelated to this bundle; verification used `plugin_manager` and session-log evidence instead.

## Not covered

- Other DSH versions, other operating systems, and other LLM providers were not exercised.
- Long-running or multi-team stress, upgrade/migration paths, and uninstall behavior were not benchmarked.
- Publishing to the npm registry is out of scope: this is a `private` local profile bundle by design.
