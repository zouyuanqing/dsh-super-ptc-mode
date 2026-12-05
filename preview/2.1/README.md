# Super PTC 2.1 preview · 超级 PTC · 2.1 试用

Choose the [original release at the repository root](../../README.md#install-and-select) for `super-ptc`, or install the [2.1 candidate bundle](bundle/) for `super-ptc-intent-preview`. They have different package names and preset IDs. **2.1 is an opt-in trial for DSH `0.2.2-rc.5` exactly**, not an upgrade to the original or a change to the default preset, model or permissions.

## v2.1.1 historical preview · 历史预览

This archive preserves the 2.1.1 runtime bundle. Its lead is prompted to start a useful independent subagent early without Team mode; simple tasks and explicit no-delegation requests stay direct. This is guidance, not a measured improvement in model behavior.

**Known issue:** Hot-replacing a linked 2.1.0 bundle with 2.1.1 in a running Desktop `0.2.2-rc.5` can make new sessions fail with `agent-preset/invalid` because `skill-filesystem` cannot resolve the package patch. An isolated cold-start check succeeded. If affected, save your work and fully quit and reopen Desktop, or select another preset. If you already have 2.1.2, keep it; its loader fix is not in this archive. 这是原版归档，不是热更新修复版。

## Install, try and switch back

1. Keep the checkout in place. In DSH Plugin Manager, use `install_bundle` with the **absolute path to `preview/2.1/bundle`** in this checkout. Neither the repository root nor `preview/2.1` is the candidate install target. The [manifest](bundle/package.json) identifies it as `@local/dsh-super-ptc-intent-preview` version `2.1.1`. The patch is already built; local installation links the directory. Restart only if the manager requests it.
2. Open a **new, empty session** and select **超级 PTC · 2.1 试用**. Describe the code change or research result you need. The preset asks the agent to answer simple requests directly; for complex work it can load the scoped `super-ptc-execute` skill. To request it explicitly, enter `/super-ptc-execute` followed by your task. Limits such as “research only” or “do not delegate” still apply. The skill does not require Agent Teams.
3. To switch back, start another session with **any preset you already had**, for example stock PTC or the original `super-ptc` if installed. Existing chats keep their preset. The separate 2.0 trial was **not** a root release of this repository: it is neither a prerequisite nor a required rollback target. To remove only 2.1, disable or remove `@local/dsh-super-ptc-intent-preview` in Plugin Manager before moving the linked checkout.

## Reproduce the build and release checks

**Windows safety / Windows 安全提示：** Do not run older copies of the release tests that junction a temporary profile to your checkout and recursively remove it. Checkout files were reported deleted in a disposable Windows reproduction. The tests in this revision copy the loader inputs into a private directory, never link to a real checkout, and refuse cleanup if they encounter a link. The standalone check `node --test preview/2.1/tests/fixture.test.mjs` (from the repository root) checks this safeguard; it does not require DSH. Do not use a live installation as a deletion test.

The [generator](scripts/build.mjs) takes the official PTC preset from DSH `0.2.2-rc.5` and the [candidate policy](policy.txt) as inputs. It checks the official preset bytes before generating the [bundle patch](bundle/cordis.patch.yml); a different baseline needs review, not a version exemption. The [release tests](tests/release.test.mjs) check the generated patch against DSH's own parser and load the skill through the actual scoped filesystem provider. They do not call a model.

For the locally verified Desktop configuration, run these POSIX shell commands from the repository root in a DSH shell. Use its `DSH_INSTALL_DIR` and ASAR-aware Electron executable; ordinary Node cannot read a packaged Desktop ASAR.

```sh
cd preview/2.1
ELECTRON_RUN_AS_NODE=1 "$DSH_NODE_EXECUTABLE" scripts/build.mjs --check
ELECTRON_RUN_AS_NODE=1 "$DSH_NODE_EXECUTABLE" --test tests/release.test.mjs
```

`--check` compares the checked-in patch without writing it. After an intentional policy change, run the first build command without `--check` to regenerate, then repeat both checks and review the diff. A clean clone does not include DSH: install the matching **0.2.2-rc.5** runtime separately if needed. With an unpacked installation, point `DSH_INSTALL_DIR` at the installation directory from which its DSH packages resolve, and use its supported Node runtime for the same two commands instead of Desktop Electron.

These checks establish configuration and skill loading, not model behavior. **No model A/B comparison has been run**; better answers, lower cost and faster completion are not established. Extra review can take more time and model usage.

## 中文摘要

- 正式版见[根目录安装说明](../../README.md#install-and-select)。2.1 只安装 [`preview/2.1/bundle`](bundle/)；仅适配 DSH **0.2.2-rc.5**。它与正式版并排，不替换原包，也不更改默认预设、模型或权限。
- 新建空会话选择「超级 PTC · 2.1 试用」。退出试用时另开会话，选回**任一已有预设**即可；上游根包没有发布过 2.0，不要求安装 2.0。
- 上述脚本检查生成结果及技能作用域，并非模型 A/B 测试。尚无实测证据表明候选更准、更快或更省。

**License / 许可:** [MIT — candidate and attribution notices](bundle/LICENSE) · [MIT — original release](../../LICENSE).
