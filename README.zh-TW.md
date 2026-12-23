# task-progress

**[English](README.md)** | **繁體中文**

> 非官方專案：這是社群製作的 Claude Code plugin，與 Anthropic 無關。

在 Claude Code 輸入框上方顯示**任務進度面板**：每個任務一條進度條、整體完成百分比，以及預估剩餘時間。

桌面版（SVG 圖形進度條，`candy` 樣式）：

![desktop](docs/desktop.png)

終端機（字元進度條，`solid` 樣式）：

![terminal](docs/terminal.png)

## 功能

- 每個任務一條進度條，標示狀態：等待中 ⏸、進行中 ⚡、已完成 💎（桌面版 `candy` 樣式）。
- 標題列顯示整體進度（`2/4`、`63%`）與預估剩餘時間。
- 顯示每個任務花了多久，精確到秒：進行中顯示「已 3m5s」，完成後顯示「用 42s」。`set_tasks` 把任務標成完成時，對話裡的結果列也會列出每個完成的任務與耗時（例如「已更新 2 個任務；完成：修正程式（用 1m12s）」）。
- 所有任務都標成完成時，跑馬燈停下，標題列變成綠底藍字的「✔ 全部完成 n/n」徽章，並附上總共花的時間；回覆結束時還有沒做完的任務，就改顯示「⚠ 還有 n 項沒做完」。
- 10 種進度條樣式、5 種圖示組、3 種版面、5 種配色，全都可以自己選。
- 桌面版畫成圖形（SVG）；終端機自動退回字元樣式，不用另外設定。
- 欄位固定寬度，中文任務名稱長短不一也會對齊。
- Claude 處理中時，面板最下方多一列「處理中」，顯示真實經過的秒數和一段來回移動的亮塊。處理時間沒有總量可算，所以不給假的百分比。
- 你送出新的提問時，上一件工作留下的任務會自動清掉。
- Claude Code 內建的轉圈提示（例如 `Unfurling… (56s · ↓ 5.6k tokens)`）後面會接上真實的任務進度，變成 `Unfurling… 任務 2/5，進行中 3/10 (56s · …)`。

## 安裝

需要 Claude Code 2.1.275 或更新版本。

在 Claude Code 的輸入框執行：

```
/plugin install task-progress --marketplace elvis-ntu/claude-code-task-progress
```

或在終端機（shell）執行：

```bash
claude plugin install task-progress --marketplace elvis-ntu/claude-code-task-progress
```

安裝時選使用者層級（user scope），之後每個專案、終端機和桌面版的 Code 分頁都會載入。

安裝後執行 `/reload-plugins`，或開一個新的 session。

### 更新

**外掛會告訴你它是不是舊的。** 同時有三個版本：GitHub 上最新的、這台電腦裝的、這個 session 正在跑的（`claude plugin update` 只換裝好的那份，正在跑的要 `/reload-plugins` 才換）。開 session 時（之後每 6 小時）外掛會比對這三個，對不上時在提示列下方釘一行，講清楚該打什麼：

- `task-progress：GitHub 上是 0.2.29，這台電腦是 0.2.28。請打 /task-progress update`
- `task-progress：已裝 0.2.29，但這個 session 還在跑 0.2.28。請打 /reload-plugins`

| 指令 | 做什麼 |
|---|---|
| `/task-progress version` | 列出三個版本，以及要不要做什麼 |
| `/task-progress update` | 先更新 marketplace 再更新外掛，並確認新版真的裝上了，再刪掉這台電腦上的舊版；之後打 `/reload-plugins` |
| `/task-progress clean` | 馬上刪掉這台電腦上的舊版（不管 `cleanOld` 開或關） |

**舊版不會一直留在電腦裡。** Claude Code 每次更新都把新版裝進新的資料夾（`~/.claude/plugins/cache/<marketplace>/task-progress/<版本>/`），舊的只標成孤立、先留著；換過 marketplace 的話，舊 marketplace 底下那份也留著。外掛在開 session、`/reload-plugins` 之後（之後每 6 小時）和 `/task-progress update` 之後，會刪掉這些舊版資料夾，有刪東西時跳一則通知。裝好的那份和這個 session 正在跑的那份一定留著（還沒 `/reload-plugins` 的話，舊的那份等 reload 後才刪）。可用選項「Remove old versions」（`cleanOld`）關掉。

第三方 marketplace 預設不會自動更新，沒打開的話不會收到新版，也不會有任何更新提醒。想自動收到更新：執行 `/plugin`，進 **Marketplaces** 分頁，選 `claude-code-task-progress`，把 auto-update 打開。之後 Claude Code 會在 session 開始後於背景檢查新版，裝好時顯示 `Plugin updated: … · Run /reload-plugins to apply`。

或手動更新：

```bash
claude plugin marketplace update claude-code-task-progress
claude plugin update task-progress
```

然後執行 `/reload-plugins`，或開一個新的 session。

> 給維護者：Claude Code 靠 `.claude-plugin/plugin.json` 的 `version` 判斷要不要重新抓取。改了程式卻沒升版號，每台電腦都會留著舊版、還以為自己是最新的。不要手動發版，用一個指令：
>
> ```bash
> scripts/release.sh -m "這版改了什麼"          # 0.2.28 → 0.2.29；也可以 minor、major 或指定版本
> ```
>
> 它只從 `main` 發，而且這份不能落後 GitHub；先跑測試和 `claude plugin validate`，任何一項失敗就停；升版號；提交並推上去；等到 GitHub 真的是新版；再更新這台電腦並確認裝上了。剩下只要在每個開著的 session 打 `/reload-plugins`（reload 後舊版資料夾會自動刪掉）；別台電腦會看到上面那行提示，打 `/task-progress update` 就跟上。

## 使用

### 1. 先確認它有在運作

輸入：

```
/task-progress demo
```

會載入 4 個範例任務，輸入框上方就會出現進度面板。清除請輸入：

```
/task-progress clear
```

想在對話裡看全部任務（不受面板高度和最多 6 列的限制）：

```
/task-progress list
```

### 2. 讓它顯示真正的任務進度

面板的資料來源有三種，任何一種有任務更新，面板就會自動出現：

| 來源 | 說明 |
|---|---|
| `TodoWrite` | Claude 的待辦清單工具 |
| `TaskCreate` / `TaskUpdate` | 新版的任務工具 |
| `mcp__ccd_turn__update_plan` | 桌面版 app 內建的計畫工具（每次傳完整清單，只有標題和狀態） |
| `set_tasks` | 這個 mod 自己提供的工具（`mcp__task-progress__set_tasks`），Claude 傳入任務清單，只需要傳有變動的任務；進行中的任務**必須**同時傳 `total`（總共幾件）和 `done`（已完成幾件），缺少會被拒絕；預設合併更新（用 `title` 對應），傳 `reset: true` 才清掉舊任務 |

只要請 Claude 做多步驟的工作，並說明「用待辦清單追蹤」，面板就會跟著更新。Claude 沒有建立任務時，面板不會出現，這是正常的。

### 進度怎麼算

> 進度只在 Claude 回報時才會更新。一個耗時很久的單一步驟（例如一次寫入一大份檔案）在做完之前，數字會停在原地，做完才一次跳上去。這是真實的，不是卡住；面板最下方的「處理中」列會持續顯示經過的秒數，證明它還在跑。步驟拆得越細、回報越勤，進度條就越平順。

> 每一步的耗時，是從它變成「進行中」算到 Claude 回報它完成為止。Claude 漏報一次，那段時間就會算到上一步頭上，所以：
> - 一個工具跑超過 10 秒，「處理中」列會寫出「正在跑 Bash 2m10s」，看得到時間實際花在哪裡（0.2.16 起）；
> - 沒經過「進行中」、和上一項在同一次回報裡一起完成的任務，寫「和上一項一起完成」，不再顯示假的 `0s`；遇到這種情況，或「上次回報後超過 1 分鐘又跑過工具」，`set_tasks` 的回覆會提醒 Claude 下次把回報放在那一批工具的第一個（0.2.16 起）；
> - 回答進行中，目前那一項的圖示會轉，那一列也會數上次回報後跑了幾個工具（「3 個工具未回報」）。百分比照樣只用真實數字，但面板不會看起來像當掉（0.2.17 起）；
> - 連跑 6 個工具（或超過 90 秒、跑了 3 個工具）都沒呼叫 `set_tasks`，會在下一個工具結果後面提醒 Claude 一次，請它把進度往前推或把這一步拆細；每段沒回報的空檔只提醒一次，你看不到這段提醒（0.2.17 起）；
> - 回答結束時，正常答完就把還在進行中的那一步標完成，Claude 不用為了收尾再單獨多花一個回合；被你中斷、出錯或拒答時，那一步改標「中斷」，不假裝做完（0.2.18 起）。
> - 只給 Claude 讀的提醒一律用英文，比中文省一半左右的 token；面板照你的語言顯示，任務標題由 Claude 照它回覆的語言寫（0.2.19 起）。
> - 面板文字多了簡體中文、日文、韓文、西班牙文、德文、法文，`auto` 會從 Claude Code 的語言設定（例如「日本語」「Deutsch」）或系統 locale 自動判斷；`track-progress` 這個 skill 不再出現在你的 `/` 選單，Claude 照樣會自動使用（0.2.20 起）。
> - 回答進行中插入排隊的訊息時，面板不再整個消失：那是同一件工作的補充，任務照樣留著（0.2.21 起）。
> - 前面步驟留下的背景代理（完成通知在回答進行中送達、被漏掉）不會再讓下一步在回答結束後一直停在「進行中」、秒數一直跑：只有這一步自己發出去的背景工作才會讓它等（0.2.22 起）。
> - Claude 在等你的時候（回答以問句結尾、正在問選擇題或等計畫核准、跳出權限確認），面板停表、不轉圈，改顯示琥珀色的「⏸ 等待你回應」徽章，一眼分得出「做完了」和「輪到你回答」（0.2.23 起）。
> - set_tasks 的工具說明多一句英文：需要你回答或給東西時，Claude 要用問句結尾，所以「把截圖丟給我」這類請求也會顯示「等待你回應」（放在會被快取的工具說明裡，約 35 token）（0.2.24 起）。
> - 回答正常結束（不是問句）時，從沒開始的步驟（計畫中途改了、Claude 忘了拿掉）標成「↷ 略過（用不到）」，不再顯示「⚠ 還有 n 項沒做完」：略過的不算進百分比和完成數，所以會出現綠色的完成徽章。問句結尾的會留著，等你回答後接著做；被中斷的照樣標「未結算」（0.2.25 起）。
> - 面板該出現時一定出現：回答以問句結尾時，就算沒有任務（例如只是聊天）也會顯示「⏸ 等待你回應」；Claude 沒回報任何任務就想用工具時，那次呼叫會被擋下並請它先 set_tasks，所以用到工具的工作一定有面板（ToolSearch、其他任務工具、問你的工具不擋；同一輪最多擋 4 次；可用新選項「Require a progress report before tools」關掉）（0.2.26 起）。
> - 每則回覆結束時，終端機裡收尾的那行（`Baked for 3s`）前面會加上一個有顏色的徽章，就算是沒有面板的純聊天，也一眼看得出已經結束、怎麼結束的：綠色「✔ 完成」、以問句結尾時琥珀色「⏸ 等待你回應」、被中斷或出錯時紅色「✖ 中斷」；原本那行照樣保留，還在等背景工作的那行不加；可用新選項「Color the line that ends each reply」關掉（0.2.27 起）。
> - 回覆結束徽章改成跟 `Worked for 22s` 在同一行，不再自己佔一行、把那行字擠到下一行還往右縮；以問句結尾的回覆也不再把進行中那步打勾：它多半正在等你回答（「要我提交並推上去嗎？」），面板不會再一邊寫「全部完成 3/3」、一邊掛著「⏸ 等待你回應」（0.2.28 起）。
> - 外掛會自己檢查版本：開 session 時（之後每 6 小時）比對這個 session 正在跑的、這台電腦裝的、GitHub 上最新的三個版本，對不上時在提示列下方釘一行，講清楚該打什麼（`/task-progress update` 或 `/reload-plugins`）；`/task-progress version` 列出三個版本，`/task-progress update` 依序更新 marketplace 和外掛並確認真的裝上；可用新選項「Check for updates」關掉。給維護者：`scripts/release.sh` 一個指令發版（0.2.29 起）。
> - 正常答完的回覆，不再把沒做完的那步打勾。進行中那步裡只要有工具被拒絕（權限規則、auto mode 的分類器，例如「Blocked by auto mode」、hook），或回覆最後一段說還有沒做的（「剩下 push」「還沒部署」、not yet…），那步就留著不打勾，標「被擋下，沒做完」或「沒做完（回覆說還有剩）」；標題列寫「⚠ 還有 1 項沒做完」而不是「全部完成」，還沒開始的步驟也不標略過，回覆結束徽章改成橘色「⚠ 沒做完」，不是綠色「✔ 完成」。被擋後重試成功的同一個呼叫、子代理被擋、上一則回覆被擋，都不算；Claude 若用別的方法做完，會自己標完成。提醒和工具說明也這樣告訴 Claude，並要它在步驟沒做完時用問句結尾（0.2.30 起）。
> - 更新後自動刪掉舊版：開 session、`/reload-plugins` 和 `/task-progress update` 之後，刪掉 `~/.claude/plugins/cache` 裡這個外掛的舊版資料夾（包括舊 marketplace 底下留下的那份），只留裝好的和正在跑的；`/task-progress clean` 可手動清；可用新選項「Remove old versions」關掉（0.2.31 起）。
> - VS Code 終端機裡各欄對齊：「處理中」列的跑馬燈和上面的進度條一樣寬（預設的 solid 條時多 2 格，後面的「—」和工具數往右偏）；終端機裡任務名稱的全形「：；！？」改畫成半形加空格（一樣佔 2 格），因為 VS Code 關掉 GPU 加速時照字型實際寬度畫字，UI 字型把「：」壓成半形寬，那一列後面全部往左偏 1 格；桌面版照原樣（0.2.32 起）。
> - VS Code 擴充裡每個任務只佔一行：以前在側邊欄那種窄面板（約 60 格寬），每個任務的時間（「用 4m39s」）會被擠到下一行，中間還空一整行，一個任務佔掉三行的高度（列距約 58px，現在 22px）。原因是擴充的橫列預設「放不下就換行」、欄距同時是一整行高的行距，而進度條固定 180px，沒留位置給後面的時間。現在桌面版和 VS Code 擴充的任務列不換行、行距 0，進度條照面板寬度縮短（最短 84px），先留 17 格給時間，剩下的分給名稱和進度條；真的放不下時，時間以「…」收尾，和終端機一樣。面板 87 格以上時和以前一樣（名稱 30 格、進度條 180px），終端機不變（0.2.33 起）。

待辦 0%、完成 100%。進行中的任務用 `set_tasks` 回報時，百分比是 `done ÷ total` 算出來的真實數字（上限 99%，完成後才變 100%），右側也會顯示 `3/10` 這樣的數量。

`set_tasks` 對進行中的任務**強制**要有 `total` 和 `done`，所以 Claude 開始工作前一定要先數出總量（檔案數、步驟數、項目數），數不出來就要先把工作拆成可數的子步驟。`total` 要數的是 Claude 會逐一完成並回報的單位：一次工具呼叫就做完的步驟（例如寫一支之後要處理 22 個檔案的腳本）是 `1`，不是 `22`，否則會一直停在 `0/22`，做完才一次跳到 100%。

`TodoWrite`、`TaskCreate`/`TaskUpdate` 和桌面版的 `update_plan` 本身沒有數量欄位，用它們時進行中的任務沒有真實進度：百分比欄顯示 `—`，進度條保持空的，也不計入整體百分比，不會假裝做到一半。想要真實進度條，請 Claude 用 `set_tasks`。

整體百分比是所有任務的平均。

### 任務的順序與保留

- 列的順序固定，依任務加入的先後排列，**不會**因為狀態改變而跳動。
- `set_tasks` 預設是**合併更新**：用 `title` 對應已存在的任務，沒提到的任務保持原樣。所以做完的任務會留在面板上，不會被下一批蓋掉。
- 開始一件全新的工作時，Claude 應傳 `reset: true`，清掉舊的所有任務。也可以用 `/task-progress clear` 手動清空。
- 你送出新的提問時，面板上的任務**全部清掉**（不論有沒有做完），因為新的提問就是新的一件工作；還需要的，Claude 會重新回報。
- 任務超過 6 個時，只顯示最近的 6 個，較早的折疊成「前面還有 N 個較早的任務」。
- 輸入框上方空間不夠時（例如執行中的工具佔滿畫面），面板會先拿掉「處理中」列。還是放不下但有 3 列以上時，完整清單可以捲動：下方會出現「↓ n more」，用滑鼠滾輪，或按 ctrl+x tab 聚焦面板後用方向鍵捲動。只剩 2 列時顯示標題列和目前的任務（其餘在標題列寫「另有 N 個未列出」），只剩 1 列時改用單行的 `compact` 版面。任何時候都可以用 `/task-progress list` 看全部任務。

預估剩餘時間 = 已完成任務的平均耗時 × 剩餘任務數。至少要有一個完成的任務才會顯示。

## 設定樣式

在 `~/.claude/settings.json` 加上 `pluginConfigs`。key 的格式是 `task-progress@<marketplace 名稱>`，這個 repo 的 marketplace 名稱是 `claude-code-task-progress`（寫在 `.claude-plugin/marketplace.json`）：

```json
{
  "pluginConfigs": {
    "task-progress@claude-code-task-progress": {
      "options": {
        "language": "auto",
        "barStyle": "candy",
        "iconSet": "symbols",
        "layout": "detailed",
        "theme": "default",
        "trackStyle": "filled",
        "showWorking": "on",
        "spinnerProgress": "on",
        "turnBadge": "on",
        "updateCheck": "on",
        "cleanOld": "on"
      }
    }
  }
}
```

改完執行 `/reload-plugins` 生效。每個欄位都是選填，沒填就用預設值。

> 這個 mod 也把這些選項宣告成 `userConfig`，所以 Claude Code 的 `/config` 設定畫面也可能有下拉選單。但我沒有確認過選單裡實際顯示的位置，確定能用的是改 `settings.json`。

### 語言 `language`

| 值 | 效果 |
|---|---|
| `auto`（預設） | 先看 Claude Code 自己的語言設定（若有提供），再看 `LC_ALL` / `LC_MESSAGES` / `LANG` 環境變數，最後看系統 locale；都認不出來就用英文 |
| `en` | English |
| `zh-TW` | 繁體中文 |
| `zh-CN` | 简体中文 |
| `ja` | 日本語 |
| `ko` | 한국어 |
| `es` | Español |
| `de` | Deutsch |
| `fr` | Français |

這會影響你看到的文字：面板文字、`/task-progress` 的訊息、`set_tasks` 的回傳。只給 Claude 讀的提醒（附在提問旁邊的提醒、太久沒回報的提醒、漏報警告）0.2.19 起不管這裡設什麼都用英文：Claude 一樣看得懂，英文的 token 大約只有中文的一半。任務標題是 Claude 寫的，它會照自己回覆的語言寫，所以你設 Claude 用日文回覆，標題就是日文；面板本身的固定文字目前只有英文和繁中，其他語言顯示英文。如果面板的語言不對，請明確指定 `language`。

### 進度條樣式 `barStyle`

| 值 | 效果 | 適用 |
|---|---|---|
| `auto`（預設） | 桌面版用 `candy`，終端機用 `solid` | 全部 |
| `solid` | 實心色塊 | 全部 |
| `blocks` | `█░` | 全部 |
| `dots` | `●○` | 全部 |
| `line` | `━─` | 全部 |
| `segments` | `▰▱` | 全部 |
| `ascii` | `[###---]` | 全部 |
| `candy` | 光澤圓角條，左邊有圖示 | 桌面版 |
| `stripes` | 圓角膠囊，裡面是斜紋方塊 | 桌面版 |
| `glossy` | 深色底的十格漸層方塊 | 桌面版 |
| `neon` | 深色管狀條，有發光效果 | 桌面版 |

最後四種是 SVG 圖形，只有桌面版（和 VS Code 擴充）畫得出來。在終端機裡選它們會自動退回最接近的字元樣式：`candy` → `solid`、`stripes` 和 `glossy` → `segments`、`neon` → `line`。字元樣式在桌面版會改畫成單純的圓角 SVG 條，因為比例字型下字元進度條無法對齊。

### 圖示組 `iconSet`

| 值 | 等待中 / 進行中 / 完成 |
|---|---|
| `symbols`（預設） | ⏸ ● ✓ |
| `emoji` | ⏳ 🔄 ✅ |
| `circles` | ○ ◐ ● |
| `minimal` | `-` `>` `+` |
| `none` | 不顯示圖示 |

`candy` 樣式有自己的圖示：等待中 ⏸、進行中 ⚡、完成 💎，不受 `iconSet` 影響。

### 版面 `layout`

| 值 | 效果 |
|---|---|
| `detailed`（預設） | 標題列加上每個任務一列，最多顯示 6 列 |
| `compact` | 單行摘要：整體進度、整體進度條、目前的任務 |
| `header` | 只顯示整體進度那一行 |

### 配色 `theme`

`default`、`ocean`、`sunset`、`neon`、`mono`。

### 處理中列 `showWorking`

| 值 | 效果 |
|---|---|
| `on`（預設） | Claude 處理時顯示「處理中」列與經過秒數 |
| `off` | 只顯示任務，不顯示處理中列 |

### 轉圈提示 `spinnerProgress`

| 值 | 效果 |
|---|---|
| `on`（預設） | 在內建的轉圈提示後面加上任務進度；沒有任務時維持原樣 |
| `off` | 不修改轉圈提示 |

### 回覆結束徽章 `turnBadge`

| 值 | 效果 |
|---|---|
| `on`（預設） | 在終端機每則回覆收尾的那行（`Baked for 3s`）前面加上有顏色的徽章：綠色「✔ 完成」、以問句結尾時琥珀色「⏸ 等待你回應」、工具被擋或回覆說還有剩時橘色「⚠ 沒做完」、被中斷或出錯時紅色「✖ 中斷」。沒有任務時也會顯示 |
| `off` | 不修改那一行 |

### 檢查更新 `updateCheck`

| 值 | 效果 |
|---|---|
| `on`（預設） | 開 session 時和之後每 6 小時，比對正在跑的、這台裝的、GitHub 上的版本；對不上時在提示列下方釘一行說該打什麼（見[更新](#更新)） |
| `off` | 不檢查（不連 GitHub，也不執行 `claude` 指令） |

### 刪除舊版 `cleanOld`

| 值 | 效果 |
|---|---|
| `on`（預設） | 開 session、`/reload-plugins` 之後（之後每 6 小時）和 `/task-progress update` 之後，刪掉外掛快取裡這個外掛的舊版資料夾；裝好的和這個 session 正在跑的那份留著（見[更新](#更新)） |
| `off` | 不刪（Claude Code 會把它們標成孤立並留一陣子）；`/task-progress clean` 仍可手動清 |

### 未完成部分的樣式 `trackStyle`

| 值 | 效果 |
|---|---|
| `filled`（預設） | 灰底。終端機裡是灰底加 `╱` 斜線 |
| `dashed` | 灰色虛線 |

## 讓 Claude 主動用 `set_tasks`

桌面版 app 有自己內建的任務工具（`update_plan`），Claude 沒被提醒的話可能會優先用內建的，這個 mod 就不會有動靜。

- `set_tasks` 的工具說明已經寫明「即使有內建的任務或計畫工具，也優先用這個」，Claude 選工具時看得到。
- 這個 mod **沒辦法**改系統提示：在目前的 Claude Code 版本，使用者安裝的 plugin 的 `prompt.compose` hook 會被內建的安全外掛跳過，這是刻意的防護，所以我們沒有繞過它。
- 改成：你每送出一個提問，mod 就在旁邊附上一句固定的短提醒（透過 `prompt.submit` hook 的 `context`）。這句只給模型看，你看不到，也不會讀取或修改你輸入的文字；斜線指令不會附。省 token 模式也會附（0.2.18 起，另加一句「先用 ToolSearch 載入工具」），因為沒有這句提醒，Claude 常常不回報，面板就空了。我的實測（載入這個 plugin 的無頭模式）中，Claude 在沒有被特別指示的情況下，兩次都用 `set_tasks` 回報了 4 個步驟的工作。這只是兩次實測，不是保證。
  - 這句提醒也要求 Claude **讓進度條一路前進又不多花回合**：先一次列完整個任務，之後每一批開始新步驟的工具，都把 `set_tasks` 放第一個；寫回覆不算一步，回答結束時進行中的那步會自動完成，所以不用為了收尾再呼叫一次。和其他工具同一回合的 `set_tasks` 不會多出一個回合；只有單獨佔一個回合的呼叫，才會讓模型再重讀一次整段對話。
  - 0.2.18 起這句提醒只留最關鍵的規則（繁中約 150 字），細節（`total` 怎麼算、更新的時機）搬進 `set_tasks` 的工具說明。原因：提醒每問一次就在對話裡多留一份，之後每次請求都會重讀；工具說明只有一份，還會被快取。
- 這個 plugin 另外附了一個 skill `track-progress`。skill 是否載入由 Claude 自己判斷，我在實際使用中它**沒有**載入，所以不要只靠它。
- 如果上面的提醒還不夠，可以另外在你自己的 `CLAUDE.md` 加一行（選用），終端機和桌面版都讀得到：

```
多步驟工作請先數出總量，並用 set_tasks 回報進度，不要用 update_plan。
```

## Token 用量

這個 plugin 對 Claude 的 token 用量影響很小。下面分成「量到的」和「估計的」，請分開看。

**實測（2026-12-16）**：在一個空資料夾用無頭模式（`claude -p`，加 `--strict-mcp-config` 關掉其他 MCP 伺服器，排除續接對話時重送工具清單的雜訊）連送兩個提問「Reply with just: OK」，看 Claude Code 回報的輸入 token（`input + cache_creation + cache_read`）。不裝外掛、裝 0.2.17、裝 0.2.20 各跑兩輪，兩輪的數字相同或只差約 20。Claude Code 的語言設成繁中，模型是 Opus。

| | 不裝 | 0.2.17 | 0.2.20 |
|---|---|---|---|
| 第 1 個提問的輸入 | 34,232 | 34,985 | 34,943 |
| 第 2 個提問比第 1 個多 | 15 | 300 到 319 | 143 |

拆開來看（每次發生的量）：

| 項目 | 什麼時候送出 | 0.2.17 | 0.2.20 | 怎麼得出 |
|---|---|---|---|---|
| 固定部分：`set_tasks` 工具定義、skill 條目 | 每次請求（多半是快取價） | 約 **460** | 約 **580** | 實測：第 1 個提問比「不裝」多的量，減掉一份提醒 |
| 附在你提問旁邊的提醒 | 每個提問一份，**之後留在對話裡** | 約 **285 到 305**（繁中） | 約 **128**（英文，含 Claude Code 包在外面的標籤） | 實測：第 2 個提問多出的量，減掉「不裝」的 15 |
| 收尾的 `set_tasks` 回合 | 0.2.17 常在每個提問最後多一個 | 一整個回合（重讀整段對話） | 0（正常答完自動完成） | 沒有單獨量 |
| Claude 呼叫 `set_tasks` 回報進度 | 每次回報 | 約 150 到 300 | 約 150 到 300 | **估計** |
| 太久沒回報時附在工具結果後的提醒 | 每段空檔最多一次 | 約 120 到 180（繁中） | 約 60（英文） | **估計** |

0.2.20 的固定部分比 0.2.17 多約 120：細節從提醒搬進了工具說明（只有一份、有快取）。換來的是每個提問的提醒少約 170，而且提醒會一直留在對話裡，後面每次請求都要重讀。

**不會用到 token（0）的項目：** 進度條、動畫、計時、轉圈提示上的任務進度、樣式與配色，全都在本機畫面上執行，不會送給模型；面板用哪種語言也一樣（只載入你那一種）。讀取 `update_plan`、`TodoWrite`、`TaskCreate`/`TaskUpdate` 的任務清單也是 0：這些工具本來就在工具清單裡，mod 只是用它們已經建立的任務標題與狀態來畫面板。

### 怎麼算

```
每次請求帶著的外掛 token = 固定部分 + 已經問過的提問數 × 提醒
                          0.2.17：460 + k × 295
                          0.2.20：580 + k × 128
另外每次回報 + 150~300（set_tasks 呼叫）
```

| 對話進行到第 k 個提問 | 0.2.17 每次請求帶著 | 0.2.20 每次請求帶著 |
|---|---|---|
| k = 1 | 約 755 | 約 708 |
| k = 10 | 約 3,410 | 約 1,860 |
| k = 30 | 約 9,310 | 約 4,420 |

從第一個提問起 0.2.20 就比較少，對話越長差越多（第 30 個提問時約少一半）；這還沒算 0.2.17 每個提問常多出的收尾回合。以每次請求本來就帶著 3 萬到幾十萬 token 的對話內容來看，這些都只佔一小部分。

這些都只是 token 數量，我沒有換算成金額：價格取決於你用的模型和方案。想知道實際花費，請在 Claude Code 裡執行 `/cost`（按用量計費），或 `/usage`（訂閱方案的用量額度）。

### 怎麼降低

- **別讓回報單獨佔一個回合**：真正會累積的是回合數，不是固定成本。每次回報都附在下一批工具呼叫裡，並且只傳有變動的任務。內建的提醒已經這樣要求（整個任務一次列完、每一批開始新步驟就先更新、一律與其他工具同一回合）。最後一步不用回報：正常答完時會自動完成（0.2.18 起）。
- **成本真正在哪**：和其他工具同一回合的 `set_tasks` 幾乎不增加成本；單獨佔一個回合的呼叫，會讓模型再重讀整段對話（通常是較便宜的快取價）。實際上這種單獨呼叫只占一個 session 用量的一小部分：看得到，但遠小於超長 session 與 sub-agent 的成本。我沒有量過通用的數字。
- **優先用內建的任務工具**：`update_plan`、`TodoWrite` 不會增加任何成本，代價是進行中的任務沒有真實百分比。
- **短對話多的時候開省 token 模式**：進度條照常運作，見下一節。

## 省 token 模式

`set_tasks` 的完整說明和參數格式（上面實測約 580 token 固定部分的大半）預設會附在每一次對話請求裡。想省的時候，輸入：

```
/task-progress saver
```

每輸入一次就切換開／關（也可以明確寫 `saver on`、`saver off`）。只想看目前是開還是關、不切換，輸入 `/task-progress saver status`。開啟後，這個工具只有名字在請求裡，Claude 需要時才用 ToolSearch 載入完整定義；下一個提問起生效，設定會記住，換 session 也保留。

**進度條照常運作**（0.2.18 起）：提問旁邊的提醒照樣附上，另外告訴 Claude 先用 ToolSearch 載入工具；每個對話載入一次就好，之後跟平常一樣回報。0.2.17 以前省 token 模式連提醒都拿掉，Claude 常常不回報，面板就空了。

什麼時候適合開：一個對話裡很多是不用工具的問答。什麼時候不必開：長任務、一開始就會回報進度，因為載入後定義還是會留在每次請求裡，還多了一次載入，省不到。

這個指令是斜線指令，在終端機和桌面版的 Code 分頁都可以用。網頁版（claude.ai/code）我沒有測過，不確定 plugin 的指令是否可用。

## 隱私與安全

這個 plugin 只拿**任務清單**來畫進度面板，下面是它實際做的事，以及你怎麼自己驗證。

**它讀什麼：** Claude 用 `update_plan`、`TodoWrite`、`TaskCreate`/`TaskUpdate` 或 `set_tasks` 建立的任務，也就是每個任務的**標題**和**狀態**（待辦、進行中、已完成）。

**它不讀什麼：** 你的對話內容、檔案、程式碼、命令的輸出。你送出新提問時，它只做一件事：把面板上的舊任務清掉，不會讀你提問的文字。

**它不做什麼：**
- 不上傳或傳送你的任何資料給任何人。唯一的網路請求是檢查更新：從 GitHub（`api.github.com`）讀這個外掛自己的 `.claude-plugin/plugin.json`，除了任何網路請求都會帶的 IP 位址，不送出你的任何東西。用 `updateCheck: off` 可以關掉。
- 不寫你的檔案。只讀一個檔案：自己的 `plugin.json`，用來知道正在跑哪一版。唯一會刪的是 Claude Code 外掛快取（`~/.claude/plugins/cache`）裡這個外掛自己的舊版資料夾，而且不刪任何外掛裝好或正在跑的那份；用 `cleanOld: off` 可以關掉。只執行一個命令 `claude`：列出已裝的外掛和 marketplace（檢查更新、找出哪些舊版可以刪），以及你打 `/task-progress update` 時更新這個外掛。
- 不自己呼叫模型。

**你可以自己驗證：**
- 全部程式只有一個檔案：`hooks/register.tsx`，約六百行，可以直接讀。
- 執行 `claude plugin validate <資料夾>`，引擎會列出這個 plugin 用到的所有功能。目前只有：計時器、讀取目前時間、註冊斜線指令與 `set_tasks` 工具、讀寫這個 session 的任務狀態、一個本機設定值（省 token 開關）、畫面元件。0.2.29 起另外有：讀自己的 `plugin.json`、為了檢查更新執行 `claude`、連線 `api.github.com`；沒有別的。
- 唯一會留存的資料是 `/task-progress saver` 的開關（一個開或關），存在 Claude Code 的 plugin 儲存空間。任務本身只存在這個 session 裡。

**兩個要誠實說明的技術細節：**
1. 為了認得桌面版的 `update_plan`，這個 plugin 掛了一個「每次工具呼叫都會經過」的處理程式。它只看工具的名稱，不是上面那幾個任務工具就原樣放行，不會讀其他工具的內容。
2. 程式不改系統提示（使用者 plugin 的 `prompt.compose` 會被 Claude Code 跳過，所以早先那段沒作用的程式已經刪掉）。提醒 Claude 用 `set_tasks` 的是 `prompt.submit` 處理程式：在每個提問旁邊附上同一句固定文字，當作只給模型看的隱藏上下文。它只加這句固定內容，不讀也不改你輸入的文字。如果你不放心，可以刪掉這個處理程式，不影響其他功能，只是 Claude 比較不會主動回報進度。

## 疑難排解

- **完全沒有面板**：先輸入 `/task-progress demo`。有出現代表 mod 正常，只是目前沒有任務資料；沒出現請執行 `/reload-plugins`，再確認 `claude plugin list` 裡有 `task-progress`。
- **是在 Claude 聊天（claude.ai 或桌面版的 Chat 分頁）裡輸入的**：plugin 只在 Claude Code 的 session 裡載入，聊天介面不會，要切到桌面版的 **Code** 分頁。
- **`⏸` 或斜線顯示成方框、寬度跑掉**：這是終端機字型缺字。換一個有支援的字型，或把 `iconSet` 改成 `minimal`、`barStyle` 改成 `blocks`。
- **更新「沒有成功」**：打 `/task-progress version`，它會指出三個版本裡哪一個落後：GitHub 比這台新 → `/task-progress update`；裝好的比這個 session 新 → `/reload-plugins`。如果 `/task-progress update` 回報卡在哪一步（例如抓不到 marketplace），處理好再打一次。
- **畫面出現 `task-progress: This mod reloaded after a change to its files.`**：這是 Claude Code 在你改了 mod 檔案後的正常提示。

## 測試環境

Windows 11；Claude Code 終端機（CLI）與 Claude 桌面版的 Code 分頁，在家中與公司兩台電腦上都能正常使用。`solid`（終端機）和 `candy`（桌面版）已經實際在畫面上確認。`stripes`、`glossy`、`neon`、其他字元樣式與 `emoji`、`circles`、`minimal`、`compact`、`header`、`dashed` 只通過型別檢查與 SVG 格式檢查，還沒有逐一在畫面上看過。VS Code 擴充（Windows）：0.2.33 的單行版面是照擴充 2.1.353 的排版規則在瀏覽器裡模擬確認的（同一套模擬重現了 0.2.32 的截圖），還沒有在擴充裡逐一看過。macOS、Linux 還沒測。如果遇到問題，歡迎開 issue 並附上截圖。

## 檔案結構

```
.claude-plugin/plugin.json        # plugin 資訊與 userConfig 選項
.claude-plugin/marketplace.json   # 讓這個 repo 能當 marketplace 安裝
hooks/hooks.json                  # 指向 hooks 模組
hooks/register.tsx                # mod 本體
scripts/release.sh                # 一個指令發版（測試、升版號、推上去、確認 GitHub、更新這台電腦）
skills/track-progress/SKILL.md    # 提醒 Claude 用 set_tasks 回報進度
types/index.d.ts                  # 狀態的型別宣告
docs/                             # README 用的截圖
```

## 授權

[MIT](LICENSE)
