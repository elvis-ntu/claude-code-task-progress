<div align="center">

# Task Progress for Claude Code

### Claude 正在做什么、做到哪一步，一看便知。

每个任务都有实时进度条、真实的百分比和已用时间，<br>
就显示在输入框上方。免费、开源。

[![版本](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Felvis-ntu%2Fclaude-code-task-progress%2Fmain%2F.claude-plugin%2Fplugin.json&query=%24.version&label=%E7%89%88%E6%9C%AC&color=5b6cff)](docs/release-notes.zh-TW.md)
[![许可证：MIT](https://img.shields.io/badge/%E8%AE%B8%E5%8F%AF%E8%AF%81-MIT-22c55e)](LICENSE)
[![价格：免费](https://img.shields.io/badge/%E4%BB%B7%E6%A0%BC-%E5%85%8D%E8%B4%B9-22c55e)](#安装)
[![Claude Code 2.1.275+](https://img.shields.io/badge/Claude%20Code-2.1.275%2B-d97757)](#安装)
[![8 种语言](https://img.shields.io/badge/%E8%AF%AD%E8%A8%80-8%20%E7%A7%8D-8a5cf6)](#会说你的语言)

**最新版本：<!-- version -->0.2.40<!-- /version -->** · [版本更新说明：每一版改了什么（繁体中文）](docs/release-notes.zh-TW.md)

[English](README.md) · [繁體中文](README.zh-TW.md) · **简体中文** · [日本語](README.jp.md) · [한국어](README.kr.md)

<img src="docs/zh-CN/hero.gif" width="836" alt="Claude Code 的会话界面，输入框上方是 Task Progress 面板：五个任务各有一条进度条，逐步推进，直到出现绿色的“全部完成”徽章">

</div>

## 一行命令即可安装

```
/plugin install task-progress --marketplace elvis-ntu/claude-code-task-progress
```

再运行 `/reload-plugins` 就完成了。不用注册账号，不用 API key，也不用做任何配置。[分步说明 ↓](#安装)

## 为什么选择 Task Progress

Claude Code 处理耗时较长的任务时，你只能靠猜：是不是卡住了？做到哪一步了？来得及去冲杯咖啡吗？有了 Task Progress，这三个问题看一眼就有答案。

| | |
|---|---|
| 📊 **每个任务一条进度条** | Claude 规划的每一步都有自己的进度条，标题行显示整体进度和百分比。 |
| 🎯 **数字真实，绝不靠猜** | 百分比就是 Claude 实际汇报的数量：12 个文件完成 7 个，就是 58%。没有计数的步骤显示 `—`，绝不编造数字。 |
| ⏱️ **时间一目了然** | 每个任务用了多久，精确到秒。剩余时间是根据已完成的任务推算的，仅供参考。 |
| 🚦 **随时知道轮到谁** | 看徽章就知道该等还是该回：做完了、后台还在做、在等你回答，或停下来还没做完。 |
| 🎨 **样式由你定** | 10 种进度条样式、5 套配色主题、5 套图标和 3 种布局。 |
| 🌏 **会说你的语言** | 简体中文、繁體中文、English、日本語、한국어、Español、Deutsch、Français，自动识别。 |
| 🖥️ **在哪里用 Claude Code 都可以** | 终端、VS Code，以及桌面版的 Code 标签页。 |
| 🔒 **注重隐私** | 只读取任务的标题、状态和后台命令的进度，别的都不读。没有遥测，不上传任何内容。 |
| 🪶 **省 token** | 绘制面板不消耗任何 token。进度条、计时器和动画都在你的电脑上运行。 |

## 进展如何，随时清楚

面板会随任务状态变化，看一眼就知道下一步该做什么：继续等待、回答问题，还是接手剩下的工作。

<div align="center">
<img src="docs/zh-CN/states.webp" width="820" alt="面板的六种状态：Claude 工作时、后台还在做时、Claude 需要你回答时、全部完成时、没做完停下来等你时、被拦下等你决定时">
</div>

Claude 工作时，移动的高亮块和不断走动的计时表明它仍在运行。回复结束后，看徽章就知道该等还是该回：

| 徽章 | Claude 还在做吗 | 你要做什么 |
|---|---|---|
| 🟢 **✔ 完成** | 没有，做完了 | 不用做什么 |
| 🔵 **◐ 还在做：…（后台）** | 还在做，会自己接着做完 | 不用做什么，想等就等 |
| 🟡 **⏸ 等待你回复** | 没有，它问了你问题 | 回答它 |
| 🟡 **⏸ 等待你回复** 🔵 **◐ 后台还有 2 个在跑** | 后台的还在做，但它问了你问题 | 回答它；后台的不用管 |
| 🟠 **⚠ 没做完，等你回复** | 没有，已经停下来 | 回“继续”，或决定被拦下的那一步 |
| 🔴 **✖ 中断** | 没有，被中断或出错 | 回一句话让它接着做 |

在终端里，徽章加在每条回复结尾的那一行，所以即使是普通的聊天回复，也能看出它是怎样结束的。后台还在做时，面板也会写明它在做什么、做到第几个（12/45）、运行了多久。

## 按你的喜好定制

终端里有六种进度条样式：

<div align="center">
<img src="docs/zh-CN/bars.webp" width="820" alt="终端的六种进度条样式：solid、blocks、dots、line、segments 和 ascii">
</div>

桌面版和 VS Code 扩展里另有四种，以图形方式绘制：

<div align="center">
<img src="docs/zh-CN/bars-desktop.webp" width="820" alt="四种图形进度条样式：candy、stripes、glossy 和 neon">
</div>

五套配色主题；如果喜欢更轻盈的观感，还可以把轨道换成虚线：

<div align="center">
<img src="docs/zh-CN/themes.webp" width="820" alt="五套配色主题（default、ocean、sunset、neon、mono）和虚线轨道样式">
</div>

空间不够？有两种单行布局：

<div align="center">
<img src="docs/zh-CN/layouts.webp" width="728" alt="compact 和 header 两种布局，各占一行">
</div>

以上各项都在 `~/.claude/settings.json` 中设置，改完后运行 `/reload-plugins`：

```json
{
  "pluginConfigs": {
    "task-progress@claude-code-task-progress": {
      "options": {
        "barStyle": "blocks",
        "theme": "ocean",
        "layout": "detailed"
      }
    }
  }
}
```

每个选项都可以不填。[查看全部选项（繁体中文）→](docs/guide.zh-TW.md#設定樣式)

## 会说你的语言

面板先跟随 Claude Code 的语言设置，其次是系统的区域设置：**简体中文、繁體中文、English、日本語、한국어、Español、Deutsch、Français**。想自己指定，把 `"language"` 设为 `zh-CN`、`zh-TW`、`en`、`jp`、`kr`、`es`、`de` 或 `fr` 即可。任务标题由 Claude 撰写，用的是它回复你时的语言。

## 桌面版

在 Claude 桌面版的 Code 标签页中，进度条以图形方式绘制，无需额外设置：

<div align="center">
<img src="docs/zh-CN/desktop.webp" width="758" alt="桌面版中的面板，进度条是带光泽的图形">
</div>

## 安装

**需要** Claude Code 2.1.275 或更高版本。

**1. 安装。** 在 Claude Code 中输入：

```
/plugin install task-progress --marketplace elvis-ntu/claude-code-task-progress
```

或者在 shell 中运行：

```bash
claude plugin install task-progress --marketplace elvis-ntu/claude-code-task-progress
```

询问安装范围时选择**用户范围（user scope）**，这样在每个项目、终端和桌面版里都能用。

**2. 重新加载。** 运行 `/reload-plugins`，或者新开一个会话。

**3. 看看效果。** 加载四个示例任务：

```
/task-progress demo
```

面板会出现在输入框上方，`/task-progress clear` 可以将它移除。此后，只要 Claude 在处理包含多个步骤的任务，面板就会自动出现。

## 更新

**有新版本时，Task Progress 会告诉你。** 它在会话启动时检查，并显示一行提示，直接告诉你该输入什么：

```
task-progress：GitHub 上是 0.2.35，这台电脑是 0.2.34。请输入 /task-progress update
```

接下来只需两条命令：

```
/task-progress update
/reload-plugins
```

| 命令 | 作用 |
|---|---|
| `/task-progress version` | 显示正在运行的版本、已安装的版本和最新版本，并告诉你需要做什么（如果有的话） |
| `/task-progress update` | 安装最新版本，并确认确实已经装好 |
| `/task-progress clean` | 立即删除这台电脑上的旧版本 |

**不想操心？** 开启自动更新：运行 `/plugin`，打开 **Marketplaces**，选择 `claude-code-task-progress`，启用 auto-update。之后 Claude Code 会在后台获取新版本，并提示你何时运行 `/reload-plugins`。

**默认保持整洁。** 每次更新后，旧版本都会从你的电脑上删除，不会越积越多。

<details>
<summary>在 shell 中手动更新</summary>

```bash
claude plugin marketplace update claude-code-task-progress
claude plugin update task-progress
```

然后运行 `/reload-plugins`，或者新开一个会话。更多内容见[完整说明](docs/guide.zh-TW.md#更新)，每一版改了什么见[版本更新说明（繁体中文）](docs/release-notes.zh-TW.md)。

</details>

## 命令

| 命令 | 作用 |
|---|---|
| `/task-progress demo` | 加载四个示例任务，让你看看面板的样子 |
| `/task-progress clear` | 清空面板 |
| `/task-progress list` | 列出对话中的全部任务，无论有多少 |
| `/task-progress saver` | 开启或关闭省 token 模式 |
| `/task-progress version` · `update` · `clean` | 见[更新](#更新) |

## 常见问题

<details>
<summary><b>会消耗 token 吗？</b></summary>

绘制不消耗任何 token：进度条、计时器、动画和样式都在你的电脑上运行。Claude 看到的内容很少。在真实会话中实测：每次请求附带的工具定义约 580 token（通常按缓存价计费），每次提问附带的一句简短提醒约 130 token，Claude 每汇报一次进度约 150 到 300 token（最后这一项是估算）。省 token 模式（`/task-progress saver`）可以削减固定的那部分。[查看实测数据 →](docs/guide.zh-TW.md#token-用量)

</details>

<details>
<summary><b>它读取什么？会把数据发送到别处吗？</b></summary>

它读取 Claude 创建的任务：每个任务的标题和状态。Claude 放到后台运行的命令还在运行时，它也会读取该命令输出的结尾，用来显示做到哪里；用 `"backgroundOutput": "off"` 可以关闭。它不读取你的提问、文件、代码或其他命令的输出，也从不自行调用模型。唯一的网络请求是版本检查，即从 GitHub 读取本插件自己的 `plugin.json`；用 `"updateCheck": "off"` 可以关闭。全部代码只有一个文件，你可以直接阅读：[`hooks/register.tsx`](hooks/register.tsx)。[隐私详情 →](docs/guide.zh-TW.md#隱私與安全)

</details>

<details>
<summary><b>百分比是怎么来的？</b></summary>

来自 Claude。开始之前，Claude 会先清点工作量（文件、步骤、条目），并在执行过程中汇报已完成的数量，所以 10 个完成 3 个就显示 30%。没有任何数字是根据时间估算的。如果某一步耗时很长，它的数字会保持不变，直到这一步完成；“处理中”那一行会持续计秒，让你看到它仍在运行。[进度如何计算 →](docs/guide.zh-TW.md#進度怎麼算)

</details>

<details>
<summary><b>面板没有出现</b></summary>

运行 `/task-progress demo`。如果面板出现，说明插件工作正常，只是暂时还没有任务：Claude 处理包含多个步骤的任务时，面板才会出现。如果没有出现，运行 `/reload-plugins`，并确认 `claude plugin list` 的输出中包含 `task-progress`。请注意，插件只在 Claude Code 会话中加载，Chat 标签页中不会加载。[更多故障排查 →](docs/guide.zh-TW.md#疑難排解)

</details>

<details>
<summary><b>在哪些平台上测试过？</b></summary>

Windows 11：Claude Code 终端、VS Code 的终端，以及桌面版的 Code 标签页。macOS 和 Linux 尚未测试。如果在你的环境里显示不正常，请[提交 issue](https://github.com/elvis-ntu/claude-code-task-progress/issues) 并附上截图。[测试环境 →](docs/guide.zh-TW.md#測試環境)

</details>

## 了解更多

- **[完整说明（繁体中文）](docs/guide.zh-TW.md)**：每一个选项、进度如何计算、token 开销、隐私、故障排查，以及给维护者的说明。
- **[Issues](https://github.com/elvis-ntu/claude-code-task-progress/issues)**：欢迎反馈问题和提出想法。

如果 Task Progress 帮你少猜了几次，欢迎在 GitHub 上点个 ⭐，让更多人找到它。

## 许可证

[MIT](LICENSE)。可自由使用、修改和分享。

<sub>Task Progress 是社区插件，与 Anthropic 没有关联。本页图片根据插件针对一个示例任务的实际输出绘制。</sub>
