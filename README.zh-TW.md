<div align="center">

# Task Progress for Claude Code

### Claude 在做什麼、做到哪，一眼就知道。

每個任務一條即時進度條，附上真實的百分比與花費時間，<br>
就顯示在輸入框上方。免費、開放原始碼。

[![版本](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Felvis-ntu%2Fclaude-code-task-progress%2Fmain%2F.claude-plugin%2Fplugin.json&query=%24.version&label=%E7%89%88%E6%9C%AC&color=5b6cff)](docs/release-notes.zh-TW.md)
[![授權：MIT](https://img.shields.io/badge/%E6%8E%88%E6%AC%8A-MIT-22c55e)](LICENSE)
[![價格：免費](https://img.shields.io/badge/%E5%83%B9%E6%A0%BC-%E5%85%8D%E8%B2%BB-22c55e)](#安裝)
[![Claude Code 2.1.275+](https://img.shields.io/badge/Claude%20Code-2.1.275%2B-d97757)](#安裝)
[![8 種語言](https://img.shields.io/badge/%E8%AA%9E%E8%A8%80-8%20%E7%A8%AE-8a5cf6)](#會說你的語言)

**最新版本：<!-- version -->0.2.41<!-- /version -->** · [版本更新說明：每一版改了什麼](docs/release-notes.zh-TW.md)

[English](README.md) · **繁體中文** · [简体中文](README.zh-CN.md) · [日本語](README.jp.md) · [한국어](README.kr.md)

<img src="docs/zh-TW/hero.gif" width="836" alt="Claude Code 的畫面，輸入框上方是 Task Progress 面板：五個任務各有一條進度條，一路推進到出現綠色的「全部完成」徽章">

</div>

## 一行指令就裝好

```
/plugin install task-progress --marketplace elvis-ntu/claude-code-task-progress
```

再執行 `/reload-plugins` 就完成了。不用註冊帳號、不用 API key，也不用做任何設定。[逐步說明 ↓](#安裝)

## 為什麼需要 Task Progress

Claude Code 跑長一點的工作時，你只能猜：是不是卡住了？做到哪了？來得及去倒杯咖啡嗎？Task Progress 讓你看一眼就有答案。

| | |
|---|---|
| 📊 **每個任務一條進度條** | Claude 規劃的每一步各有一條進度條，標題列顯示整體進度與百分比。 |
| 🎯 **只用真實數字，不用猜的** | 百分比來自 Claude 實際回報的數量：12 個檔案做完 7 個就是 58%。沒有數量的步驟顯示 `—`，不會編一個數字。 |
| ⏱️ **時間一目了然** | 每個任務花了多久，精確到秒。剩餘時間是依已完成的任務推估的，僅供參考。 |
| 🚦 **輪到誰一目了然** | 看徽章就知道該等還是該回：做完了、背景還在做、在等你回答，或停下來還沒做完。 |
| 🎨 **樣式隨你挑** | 10 種進度條樣式、5 種配色、5 組圖示、3 種版面。 |
| 🌏 **會說你的語言** | 繁體中文、简体中文、English、日本語、한국어、Español、Deutsch、Français，自動判斷。 |
| 🖥️ **在哪用 Claude Code 都行** | 終端機、VS Code，以及桌面版的 Code 分頁。 |
| 🔒 **重視隱私** | 只讀任務的標題、狀態，和背景指令做到哪，其他都不碰。沒有遙測，不上傳任何東西。 |
| 🪶 **幾乎不花 token** | 畫面板不花任何 token：進度條、計時、動畫全在你的電腦上執行。 |

## 現在是什麼狀況，一看就懂

面板會跟著工作的狀態改變，看一眼就知道接下來該做什麼：繼續等、回答問題，還是接手沒做完的部分。

<div align="center">
<img src="docs/zh-TW/states.webp" width="820" alt="面板的六種狀態：Claude 處理中、背景還在做、Claude 在等你回答、全部做完、沒做完停下來等你、被擋下等你決定">
</div>

Claude 處理中時，會有一段來回移動的亮塊和持續跳動的秒數，證明它還在跑。回覆結束後，看徽章就知道該等還是該回：

| 徽章 | Claude 還在做嗎 | 你要做什麼 |
|---|---|---|
| 🟢 **✔ 完成** | 沒有，做完了 | 不用做什麼 |
| 🔵 **◐ 還在做：…（背景）** | 還在做，會自己接著做完 | 不用做什麼，想等就等 |
| 🟡 **⏸ 等待你回應** | 沒有，它問了你問題 | 回答它 |
| 🟡 **⏸ 等待你回應** 🔵 **◐ 背景還有 2 個在跑** | 背景的還在做，但它問了你問題 | 回答它；背景的不用管 |
| 🟠 **⚠ 沒做完，等你回覆** | 沒有，已經停下來 | 回「繼續」，或決定被擋下的那一步 |
| 🔴 **✖ 中斷** | 沒有，被中斷或出錯 | 回一句話讓它接著做 |

在終端機裡，徽章加在每則回覆收尾的那一行，就算只是純聊天，也看得出這一輪是怎麼結束的。背景還在做時，面板也會寫它在做什麼、做到第幾個（12/45）、跑了多久。

## 樣式隨你挑

終端機有六種進度條樣式：

<div align="center">
<img src="docs/zh-TW/bars.webp" width="820" alt="終端機的六種進度條樣式：solid、blocks、dots、line、segments、ascii">
</div>

桌面版和 VS Code 擴充另外多四種，畫成圖形：

<div align="center">
<img src="docs/zh-TW/bars-desktop.webp" width="820" alt="四種圖形進度條樣式：candy、stripes、glossy、neon">
</div>

五種配色；想要清爽一點，未完成的部分可以改成虛線：

<div align="center">
<img src="docs/zh-TW/themes.webp" width="820" alt="五種配色（default、ocean、sunset、neon、mono）與虛線的未完成樣式">
</div>

畫面空間不夠？有兩種單行版面：

<div align="center">
<img src="docs/zh-TW/layouts.webp" width="728" alt="compact 和 header 兩種版面，各佔一行">
</div>

在 `~/.claude/settings.json` 設定，改完執行 `/reload-plugins`：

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

每個選項都可以不填。[查看全部選項 →](docs/guide.zh-TW.md#設定樣式)

## 會說你的語言

面板會先看 Claude Code 的語言設定，再看系統語系：**繁體中文、简体中文、English、日本語、한국어、Español、Deutsch、Français**。想自己指定，把 `"language"` 設成 `zh-TW`、`zh-CN`、`en`、`jp`、`kr`、`es`、`de` 或 `fr`。任務標題是 Claude 寫的，會跟著它回覆你的語言。

## 桌面版

在 Claude 桌面版的 Code 分頁，進度條會畫成圖形，不用另外設定：

<div align="center">
<img src="docs/zh-TW/desktop.webp" width="758" alt="桌面版裡的面板，進度條是有光澤的圖形">
</div>

## 安裝

**需要** Claude Code 2.1.275 或更新版本。

**1. 安裝。** 在 Claude Code 裡輸入：

```
/plugin install task-progress --marketplace elvis-ntu/claude-code-task-progress
```

或在終端機（shell）執行：

```bash
claude plugin install task-progress --marketplace elvis-ntu/claude-code-task-progress
```

詢問安裝範圍時選**使用者層級（user scope）**，之後每個專案、終端機和桌面版都會有。

**2. 重新載入。** 執行 `/reload-plugins`，或開一個新的 session。

**3. 看它動起來。** 載入四個範例任務：

```
/task-progress demo
```

輸入框上方就會出現面板，`/task-progress clear` 可以清掉。之後只要 Claude 在做多步驟的工作，面板就會自己出現。

## 更新

**有新版時，Task Progress 會自己告訴你。** 開 session 時它會檢查一次，並顯示一行字，直接告訴你該打什麼：

```
task-progress：GitHub 上是 0.2.35，這台電腦是 0.2.34。請打 /task-progress update
```

接著只要兩個指令：

```
/task-progress update
/reload-plugins
```

| 指令 | 做什麼 |
|---|---|
| `/task-progress version` | 列出正在跑的、這台電腦裝的、最新的三個版本，以及需不需要做什麼 |
| `/task-progress update` | 裝上最新版，並確認真的裝上了 |
| `/task-progress clean` | 馬上刪掉這台電腦上的舊版 |

**不想自己管？** 打開自動更新：執行 `/plugin`，進 **Marketplaces** 分頁，選 `claude-code-task-progress`，把 auto-update 打開。之後 Claude Code 會在背景抓新版，並提醒你執行 `/reload-plugins`。

**預設就保持整潔。** 每次更新後，舊版會從你的電腦刪掉，不會越積越多。

<details>
<summary>在終端機手動更新</summary>

```bash
claude plugin marketplace update claude-code-task-progress
claude plugin update task-progress
```

然後執行 `/reload-plugins`，或開一個新的 session。更多細節見[完整說明](docs/guide.zh-TW.md#更新)，每一版改了什麼見[版本更新說明](docs/release-notes.zh-TW.md)。

</details>

## 指令

| 指令 | 做什麼 |
|---|---|
| `/task-progress demo` | 載入四個範例任務，看看面板長什麼樣子 |
| `/task-progress clear` | 清空面板 |
| `/task-progress list` | 在對話裡列出全部任務，再多也列得完 |
| `/task-progress saver` | 開啟或關閉省 token 模式 |
| `/task-progress version` · `update` · `clean` | 見[更新](#更新) |

## 常見問題

<details>
<summary><b>會多花 token 嗎？</b></summary>

畫面不花任何 token：進度條、計時、動畫和樣式都在你的電腦上執行。Claude 看到的部分很少。實際量到的數字：每次請求帶著的工具定義約 580 token（多半是快取價）、每個提問附的一句短提醒約 130 token；Claude 每回報一次進度約 150 到 300 token（這一項是估計）。省 token 模式（`/task-progress saver`）可以再減少固定的部分。[查看實測數字 →](docs/guide.zh-TW.md#token-用量)

</details>

<details>
<summary><b>它讀了什麼？會把資料傳出去嗎？</b></summary>

它讀 Claude 建立的任務：每個任務的標題和狀態。Claude 放到背景跑的指令還在跑時，也會讀它輸出的結尾，用來顯示做到哪；用 `"backgroundOutput": "off"` 可以關掉。不讀你的提問、檔案、程式碼或其他命令的輸出，也不會自己呼叫模型。唯一的網路請求是檢查更新，從 GitHub 讀這個外掛自己的 `plugin.json`；用 `"updateCheck": "off"` 可以關掉。全部程式只有一個檔案，可以直接讀：[`hooks/register.tsx`](hooks/register.tsx)。[隱私的完整說明 →](docs/guide.zh-TW.md#隱私與安全)

</details>

<details>
<summary><b>百分比是怎麼來的？</b></summary>

是 Claude 回報的。開始之前，Claude 會先數出總量（檔案、步驟、項目），做的過程中回報完成了幾個，所以 10 個做完 3 個就是 30%。沒有任何數字是用時間推估的。某一步要花很久時，數字會停在原地，做完才往前跳；「處理中」那一列會持續計秒，讓你看得出它還在跑。[進度怎麼算 →](docs/guide.zh-TW.md#進度怎麼算)

</details>

<details>
<summary><b>面板沒有出現</b></summary>

先輸入 `/task-progress demo`。有出現代表外掛正常，只是目前沒有任務：Claude 在做多步驟的工作時面板才會出現。沒出現的話，執行 `/reload-plugins`，再確認 `claude plugin list` 裡有 `task-progress`。另外，外掛只在 Claude Code 的 session 裡載入，Chat 分頁不會有。[更多疑難排解 →](docs/guide.zh-TW.md#疑難排解)

</details>

<details>
<summary><b>在哪些平台測試過？</b></summary>

Windows 11：Claude Code 終端機、VS Code 的終端機，以及桌面版的 Code 分頁。macOS 和 Linux 還沒有測過。如果在你的環境看起來不對，歡迎[開 issue](https://github.com/elvis-ntu/claude-code-task-progress/issues) 並附上截圖。[測試環境 →](docs/guide.zh-TW.md#測試環境)

</details>

## 了解更多

- **[完整說明](docs/guide.zh-TW.md)**：每一個選項、進度怎麼算、token 用量、隱私、疑難排解，以及給維護者的說明。
- **[Issues](https://github.com/elvis-ntu/claude-code-task-progress/issues)**：歡迎回報問題或提出想法。

如果 Task Progress 讓你少猜一點，歡迎到 GitHub 按一顆 ⭐，讓更多人找得到它。

## 授權

[MIT](LICENSE)。可以自由使用、修改與分享。

<sub>Task Progress 是社群製作的外掛，與 Anthropic 無關。本頁的圖片是用外掛實際畫出的內容，搭配一份範例工作繪製而成。</sub>
