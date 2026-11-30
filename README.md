# dsh-content-width-ruler

[![npm version](https://img.shields.io/npm/v/dsh-content-width-ruler.svg)](https://www.npmjs.com/package/dsh-content-width-ruler)

> DeepSeek Harness（桌面版 / Web 版）插件：拖动会话正文宽度的原生拖拽条时，在指针旁显示正文边界相对默认宽度的实时读数。

DSH 的正文宽度拖拽条本身无法显示宽度数值，用户无法判断边缘离默认位置是 4 px 还是 40 px，也不知道当前宽度在窗口缩放后是否还是刚才那个值。本插件在这套原生手势旁加了一个紧凑的读数方框——拖动时显示带符号、两位小数的位移（`0.00` 即默认宽度），并可在设置里选择位置吸附步长；不重新实现拖动，也不改变原生布局。拖动正文两侧的细拖拽条即可看到读数；设置入口在 **设置 → 通用设置 → 位置吸附**。

- **实时读数**：拖动两侧把手时（正文宽度拖拽条），在指针旁显示带符号位移（两位小数，`0.00` 为默认宽度）
- **基准跟随布局**：`0.00` 始终对应当前默认正文宽度，窗口缩放、侧栏折叠、右栏开关后自动同步
- **可选位置吸附**：**设置 → 通用设置 → 位置吸附**，关 / 1 / 2 / 5 / 10 px（默认 2 px）；关闭后仍保留 `0.00` 磁吸
- **不干扰原生交互**：覆盖层不接收指针事件，不吞点击与滚轮；仅吸附开启时松手写宽度偏好，卸载后完全恢复原生行为
- **纯客户端实现**：无构建、无运行时依赖、无网络请求；宿主契约缺失时静默降级

维护：[Bobnemimimmi](https://github.com/Bobnemimimmi) · 问题与反馈：[GitHub Issues](https://github.com/Bobnemimimmi/dsh-content-width-ruler/issues)

## Preview

**拖动正文宽度拖拽条时的读数**

![拖动正文宽度拖拽条时显示的读数](.github/assets/preview-drag.png)

**设置 → 通用设置 → 位置吸附**

![设置 → 通用设置 → 位置吸附](.github/assets/preview-settings.png)

## Usage

### 安装（Installation）

- **通过 DSH Desktop 安装**：打开侧栏 **插件** 页 → **添加插件** → **安装第三方插件**，输入 `dsh-content-width-ruler` 安装并启用。
- **通过 npm 安装（CLI）**：

  ```sh
  dsh plugin --profile web add dsh-content-width-ruler@0.1.0
  ```

- **通过 GitHub 安装（CLI）**：

  ```sh
  dsh plugin --profile web add github:Bobnemimimmi/dsh-content-width-ruler
  ```

- **本地目录 / tarball 安装**：

  ```sh
  dsh plugin --profile web add ./dsh-content-width-ruler
  ```

安装后重启 DSH 生效。桌面版 profile 名为 `desktop`，请把命令中的 `--profile web` 换成 `--profile desktop`。

### 卸载（Uninstallation）

```sh
dsh plugin --profile web remove dsh-content-width-ruler
```

重启 DSH 后恢复原生行为。

## Requirements

- DeepSeek Harness 桌面版或 `dsh web`
- 已验证：桌面版 `0.2.2-rc.5` 与 Web 版（`dsh web`，同一版本）均通过手动测试；
- 依赖 DSH 内部契约（`[data-width-handle]`、`[data-conversation-content]`、`--dsh-chat-user-width` 等）；若升级后这些契约变化，读数会静默不显示，不会报错或影响原生拖动

## License

[MIT](LICENSE)
