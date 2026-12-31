<div align="center">

# Task Progress for Claude Code

### Know what Claude is doing, and how far along it is.

Live progress bars, real percentages and time spent for every task,<br>
right above your prompt. Free and open source.

[![Version](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Felvis-ntu%2Fclaude-code-task-progress%2Fmain%2F.claude-plugin%2Fplugin.json&query=%24.version&label=version&color=5b6cff)](docs/release-notes.md)
[![License: MIT](https://img.shields.io/badge/license-MIT-22c55e)](LICENSE)
[![Price: free](https://img.shields.io/badge/price-free-22c55e)](#install)
[![Claude Code 2.1.275+](https://img.shields.io/badge/Claude%20Code-2.1.275%2B-d97757)](#install)
[![8 languages](https://img.shields.io/badge/languages-8-8a5cf6)](#speaks-your-language)

**Latest version: <!-- version -->0.2.40<!-- /version -->** · [Release notes: what changed in each version](docs/release-notes.md)

**English** · [繁體中文](README.zh-TW.md) · [简体中文](README.zh-CN.md) · [日本語](README.jp.md) · [한국어](README.kr.md)

<img src="docs/en/hero.gif" width="836" alt="A Claude Code session with the Task Progress panel above the prompt: five tasks, each with its own bar, filling up until a green All done badge appears">

</div>

## Get it in one line

```
/plugin install task-progress --marketplace elvis-ntu/claude-code-task-progress
```

Run `/reload-plugins` and you're done. No account, no API key, nothing to configure. [Step by step ↓](#install)

## Why Task Progress

A long job in Claude Code leaves you guessing. Is it stuck? How far along is it? Is there time for a coffee? Task Progress answers all three at a glance.

| | |
|---|---|
| 📊 **A bar for every task** | Each step Claude plans gets its own bar, with the overall progress and percentage in the header. |
| 🎯 **Real numbers, never guessed** | The percentage is what Claude actually reports: 7 of 12 files done is 58%. A step with no count shows `—`, never a made-up number. |
| ⏱️ **Time at a glance** | How long each task took, to the second. The time left is a rough estimate from the tasks finished so far, for reference only. |
| 🚦 **Always know whose turn it is** | The badge tells you whether to wait or to reply: done, still working in the background, waiting for your answer, or stopped with work left. |
| 🎨 **Yours to style** | 10 bar styles, 5 color themes, 5 icon sets and 3 layouts. |
| 🌏 **Speaks your language** | English, 繁體中文, 简体中文, 日本語, 한국어, Español, Deutsch and Français, picked automatically. |
| 🖥️ **Wherever you run Claude Code** | The terminal, VS Code and the desktop app's Code tab. |
| 🔒 **Private by design** | Reads task titles, their status and how far background commands are, nothing else. No telemetry, nothing uploaded. |
| 🪶 **Light on tokens** | Drawing the panel costs zero tokens. The bars, timers and animation all run on your computer. |

## Always know where things stand

The panel changes with the job, so one look tells you what to do next: keep waiting, answer a question, or pick up what is left.

<div align="center">
<img src="docs/en/states.webp" width="820" alt="Six states of the panel: while Claude works, when work goes on in the background, when Claude needs your answer, when everything is finished, when a reply ended with work left, and when a step was blocked">
</div>

While Claude works, a moving highlight and a running clock show it is alive. Once the reply has ended, the badge tells you whether to wait or to reply:

| Badge | Is Claude still working? | What you do |
|---|---|---|
| 🟢 **✔ Done** | No, it is finished | Nothing |
| 🔵 **◐ Still working: … (background)** | Yes, and it carries on by itself | Nothing, or wait |
| 🟡 **⏸ Waiting for your reply** | No, it asked you something | Answer |
| 🟡 **⏸ Waiting for your reply** 🔵 **◐ 2 still running in background** | In the background, yes; but it asked you something | Answer; the background work needs nothing from you |
| 🟠 **⚠ Not finished, waiting for you** | No, it has stopped | Reply "continue", or decide about the blocked step |
| 🔴 **✖ Stopped** | No, it was interrupted or hit an error | Reply to go on |

In the terminal the badge sits on the line that closes each reply, so even a plain chat reply shows how it ended. While work goes on in the background, the panel also says what it is, how far it is (12/45) and how long it has run.

## Make it yours

Six bar styles in the terminal:

<div align="center">
<img src="docs/en/bars.webp" width="820" alt="The six terminal bar styles: solid, blocks, dots, line, segments and ascii">
</div>

Four more in the desktop app and the VS Code extension, drawn as graphics:

<div align="center">
<img src="docs/en/bars-desktop.webp" width="820" alt="The four graphical bar styles: candy, stripes, glossy and neon">
</div>

Five color themes, and a dashed track if you prefer a lighter look:

<div align="center">
<img src="docs/en/themes.webp" width="820" alt="The five color themes (default, ocean, sunset, neon, mono) and the dashed track style">
</div>

Short on space? Two one-line layouts:

<div align="center">
<img src="docs/en/layouts.webp" width="728" alt="The compact and header layouts, each a single line">
</div>

Set any of them in `~/.claude/settings.json`, then run `/reload-plugins`:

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

Every option is optional. [See all of them →](docs/guide.md#configuring-styles)

## Speaks your language

The panel follows Claude Code's language setting, then your system locale: **English, 繁體中文, 简体中文, 日本語, 한국어, Español, Deutsch, Français**. To choose one yourself, set `"language"` to `en`, `zh-TW`, `zh-CN`, `jp`, `kr`, `es`, `de` or `fr`. Task titles are written by Claude in the language it replies in.

## In the desktop app

In the Code tab of the Claude desktop app, the bars are drawn as graphics, with no extra setup:

<div align="center">
<img src="docs/en/desktop.webp" width="758" alt="The panel in the desktop app with glossy graphical bars">
</div>

## Install

**You need** Claude Code 2.1.275 or later.

**1. Install.** In Claude Code:

```
/plugin install task-progress --marketplace elvis-ntu/claude-code-task-progress
```

Or from a shell:

```bash
claude plugin install task-progress --marketplace elvis-ntu/claude-code-task-progress
```

Choose **user scope** when asked, and it is there in every project, in the terminal and in the desktop app.

**2. Reload.** Run `/reload-plugins`, or start a new session.

**3. See it work.** Load four sample tasks:

```
/task-progress demo
```

The panel appears above the prompt. `/task-progress clear` removes it. From now on it shows up by itself whenever Claude works through a job with several steps.

## Update

**Task Progress tells you when a new version is out.** It checks when a session starts, and shows one line that says exactly what to type:

```
task-progress: GitHub has 0.2.35, this computer has 0.2.34. Run /task-progress update
```

Then it takes two commands:

```
/task-progress update
/reload-plugins
```

| Command | What it does |
|---|---|
| `/task-progress version` | Shows the version that is running, the one installed and the latest, and what to do, if anything |
| `/task-progress update` | Installs the latest version and checks that it really is installed |
| `/task-progress clean` | Removes old versions from this computer right away |

**Rather not think about it?** Turn on auto-update: run `/plugin`, open **Marketplaces**, select `claude-code-task-progress`, and enable auto-update. Claude Code then fetches new versions in the background and tells you when to run `/reload-plugins`.

**Tidy by default.** Old versions are removed from your computer after each update, so they never pile up.

<details>
<summary>Update by hand from a shell</summary>

```bash
claude plugin marketplace update claude-code-task-progress
claude plugin update task-progress
```

Then run `/reload-plugins`, or start a new session. More in the [guide](docs/guide.md#update), and what changed in each version in the [release notes](docs/release-notes.md).

</details>

## Commands

| Command | What it does |
|---|---|
| `/task-progress demo` | Loads four sample tasks so you can see the panel |
| `/task-progress clear` | Empties the panel |
| `/task-progress list` | Prints every task in the conversation, however many there are |
| `/task-progress saver` | Turns token-saver mode on or off |
| `/task-progress version` · `update` · `clean` | See [Update](#update) |

## Questions

<details>
<summary><b>Does it cost tokens?</b></summary>

Drawing costs nothing: bars, timers, animation and styles all run on your computer. What Claude sees is small. Measured in a real session: about 580 tokens for the tool definition on each request (usually billed at the cached rate), about 130 tokens for a short reminder with each prompt, and 150 to 300 tokens each time Claude reports progress (that last figure is an estimate). Token-saver mode (`/task-progress saver`) trims the fixed part. [The measurements →](docs/guide.md#token-usage)

</details>

<details>
<summary><b>What does it read? Is anything sent anywhere?</b></summary>

It reads the tasks Claude creates: each task's title and status. While a command Claude started in the background is running, it also reads the end of that command's output to show how far it is; turn that off with `"backgroundOutput": "off"`. It does not read your prompts, files, code or any other command output, and it never calls the model itself. The only network request is the version check, which reads this plugin's own `plugin.json` from GitHub; turn it off with `"updateCheck": "off"`. All of the code is one file you can read, [`hooks/register.tsx`](hooks/register.tsx). [Privacy in detail →](docs/guide.md#privacy-and-security)

</details>

<details>
<summary><b>Where do the percentages come from?</b></summary>

From Claude. Before it starts, Claude counts the work (files, steps, items) and reports how many are done as it goes, so 3 of 10 shows as 30%. Nothing is estimated from time. If one step takes a long time, its number stays put until that step is finished; the "Working" row keeps counting seconds so you can see it is still running. [How progress is calculated →](docs/guide.md#how-progress-is-calculated)

</details>

<details>
<summary><b>The panel does not show up</b></summary>

Run `/task-progress demo`. If it appears, the plugin works and there are simply no tasks yet: the panel shows up when Claude works on a job with several steps. If it does not, run `/reload-plugins` and check that `claude plugin list` includes `task-progress`. Note that plugins load in Claude Code sessions only, not in the Chat tab. [More troubleshooting →](docs/guide.md#troubleshooting)

</details>

<details>
<summary><b>Which platforms is it tested on?</b></summary>

Windows 11, in the Claude Code terminal, VS Code's terminal and the Code tab of the desktop app. macOS and Linux have not been tested yet. If something looks off on your setup, please [open an issue](https://github.com/elvis-ntu/claude-code-task-progress/issues) with a screenshot. [Tested environment →](docs/guide.md#tested-environment)

</details>

## Learn more

- **[The complete guide](docs/guide.md)**: every option, how progress is counted, token cost, privacy, troubleshooting, and notes for maintainers.
- **[Issues](https://github.com/elvis-ntu/claude-code-task-progress/issues)**: bug reports and ideas are welcome.

If Task Progress saves you some guessing, a ⭐ on GitHub helps other people find it.

## License

[MIT](LICENSE). Free to use, change and share.

<sub>Task Progress is a community plugin and is not affiliated with Anthropic. The pictures on this page are drawn from the plugin's own output for a sample job.</sub>
