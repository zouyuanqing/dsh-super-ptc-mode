# Super PTC 2.0 trial · 超级 PTC · 2.0 试用

**中文。** 这是与原版并排的 2.0.0 试用预设，仅适配 DSH `0.2.2-rc.5`。在插件管理器中添加本地目录，选择 **[`preview/2.0/bundle`](bundle/) 的绝对路径**，不是仓库根目录，也不是本说明所在目录。无需构建。保留这个目录，然后在新建空会话中选择「超级 PTC · 2.0 试用」。它不更改默认预设；普通子代理无需开 Team。要退出试用，新建会话选回原预设即可；若要移走本地目录，先在插件管理器停用并移除试用包。

**English.** On DSH `0.2.2-rc.5` exactly, add the local [bundle directory](bundle/) by absolute path in Plugin Manager. No build or Team setting change is required. Keep the directory in place and choose **超级 PTC · 2.0 试用** in a new, empty session. It adds `super-ptc-preview` without replacing the original or changing the default. To switch back, choose your previous preset in another new session. Remove only `@local/dsh-super-ptc-mode-preview` in Plugin Manager before moving the linked directory.

## Offline checks · 离线核对

From this directory / 在本说明所在目录执行：

```sh
node --test tests/build.test.mjs
node scripts/build.mjs --base /path/to/official/presets/ptc.patch.yml --check
```

The first command checks all seven archived files and the embedded [policy](policy.txt) using only Node.js. The second reproduces the [patch](bundle/cordis.patch.yml) in memory from the original rc.5 baseline and compares bytes. In a DSH Desktop shell with the baseline inside an ASAR, run `ELECTRON_RUN_AS_NODE=1 "$DSH_NODE_EXECUTABLE" scripts/build.mjs --check` instead. Omit `--check` only to regenerate the 2.0 trial patch; no other preset can be generated. Neither check installs anything or measures model behavior.

第一条命令不依赖 DSH；第二条使用官方 rc.5 基线，只比对、不写入。哈希不符时会拒绝生成。核对的是安装包与生成结果，不代表已验证模型效果。

[MIT license and credits / 许可与署名](bundle/LICENSE) · [Bundle manifest / 包信息](bundle/package.json)
