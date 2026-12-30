# dsh-content-width-ruler

[![npm version](https://img.shields.io/npm/v/dsh-content-width-ruler.svg)](https://www.npmjs.com/package/dsh-content-width-ruler)

> DeepSeek Harness（桌面版 / Web 版）插件：拖动会话正文宽度，或左、右侧边栏宽度的原生拖拽条时，在指针旁显示边界相对原生默认宽度的实时读数。

DSH 的正文宽度拖拽条本身无法显示宽度数值，用户无法判断边缘离默认位置是 4 px 还是 40 px，也不知道当前宽度在窗口缩放后是否还是刚才那个值。本插件在这套原生手势旁加了一个紧凑的读数方框——拖动时显示带符号、两位小数的位移（`0.00` 即默认宽度），并可在设置里选择位置吸附步长；不重新实现拖动，也不改变原生布局。同样的读数也覆盖左、右侧边栏的原生拖拽条：左侧边栏以原生默认宽度 280 px 为基线，右侧边栏以原生默认宽度 `max(300 px, round(45% × 视口宽))` 为基线；两者在拖动中按原生 1 px 步进移动，被边界钳制时最后一步可能是小数，因此读数统一保留两位小数。侧边栏没有宿主写入口，插件对侧边栏只读取、不写入，不会改动原始布局。

- **实时读数（正文 + 左右侧边栏）**：拖动正文两侧把手，或左侧边栏、右侧边栏的原生拖拽条时，在拖拽条旁、**框架垂直居中位置**显示带符号位移（两位小数，`0.00` 为默认宽度）；读数块固定在中线、不随鼠标上下移动，鼠标恰好在中线时上下移动即可让开读数块
- **基准跟随原生布局**：正文的 `0.00` 始终对应当前默认正文宽度；左侧边栏的 `0.00` 对应 280 px 默认宽；右侧边栏的 `0.00` 对应原生默认宽 `max(300 px, round(45% × 视口宽))`，窗口缩放、侧栏折叠、右栏开关后自动同步
- **可选位置吸附（仅正文）**：**设置 → 通用设置 → 位置吸附**，关 / 1 / 2 / 5 / 10 px（默认 2 px）；关闭后仍保留 `0.00` 磁吸
- **侧边栏按原生步进**：左、右侧边栏固定按原生 1 px 步进，不受「位置吸附」档位影响；右侧边栏被边界钳制时可能停在 `1433.6 px` 这类小数宽度，读数以 0.01 px 精度显示最后一步
- **不干扰原生交互**：覆盖层不接收指针事件，不吞点击与滚轮；仅正文吸附开启时松手写正文宽度偏好，侧边栏只读；卸载后完全恢复原生行为
- **边界顶住反馈 + 原生光标**：宽度到达原生上/下限后继续拖动时，读数块箭头变淡并在到界瞬间轻脉冲一次，提示"已经顶住边界"；拖动全程保留原生光标（原生拖拽条样式），松手位置与所见一致，不会出现光标消失再在别处出现的跳变
- **纯客户端实现**：无构建、无运行时依赖、无网络请求；宿主契约缺失时静默降级

维护：[Bobnemimimmi](https://github.com/Bobnemimimmi) · 问题与反馈：[GitHub Issues](https://github.com/Bobnemimimmi/dsh-content-width-ruler/issues)

## Usage

### 安装（Installation）

- **通过 DSH Desktop 安装**：打开侧栏 **插件** 页 → **添加插件** → **安装第三方插件**，输入 `dsh-content-width-ruler` 安装并启用。
- **通过 npm 安装（CLI）**：

  ```sh
  dsh plugin --profile web add dsh-content-width-ruler@0.2.4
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
- 已验证：DSH `0.4.0-rc.2`（隔离 `dsh web` 实例）与 `0.2.2-rc.5`（桌面版 / Web 版）均通过手动测试；
- 依赖 DSH 内部契约（`[data-width-handle]`、`[data-conversation-content]`、`[data-side="sidebar"]`、`[data-side="rightbar"]`、`--dsh-chat-user-width` 等）；若升级后这些契约变化，读数会静默不显示，不会报错或影响原生拖动

## Preview

**拖动正文宽度拖拽条时的读数**

![拖动正文宽度拖拽条时显示的读数](.github/assets/preview-drag-c.png)

**拖动左侧边栏宽度拖拽条时的读数**

![拖动左侧边栏宽度拖拽条时显示的读数](.github/assets/preview-drag-l.png)

**拖动右侧边栏宽度拖拽条时的读数**

![拖动右侧边栏宽度拖拽条时显示的读数](.github/assets/preview-drag-r.png)

**设置 → 通用设置 → 位置吸附**

![设置 → 通用设置 → 位置吸附](.github/assets/preview-settings.png)

## License

[MIT](LICENSE)
