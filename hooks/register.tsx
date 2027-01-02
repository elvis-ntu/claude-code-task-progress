import { atom, read, update } from 'claude-code'
import type { ElementConstructor, EngineInterface, Register, SvgProps, ToolSpec } from 'claude-code'

import type { AskState, BackgroundJob, BlockedCall, LastUpdate, ProgressTask, RunningTool, TurnEnding } from '../types'

const tasksAtom = atom({ plugin: 'task-progress', key: 'tasks' } as const, [] as ProgressTask[])
// 本輪（一次提問到回答結束）開始的時間；沒有在處理時為 null
const turnAtom = atom({ plugin: 'task-progress', key: 'turnStartedAt' } as const, null as number | null)
// 處理中時每個間隔加一，讓面板重畫（動畫）
// 動畫更新間隔（毫秒）：太慢會像卡住
const TICK_MS = 120
const tickAtom = atom({ plugin: 'task-progress', key: 'tick' } as const, 0)
// 本輪已執行的工具次數：由 plugin 自己數（不經過模型、不花 token），讓進度列在模型還沒回報時也看得出有在動
const toolCountAtom = atom({ plugin: 'task-progress', key: 'toolCount' } as const, 0)
// 主對話正在等的背景工作（背景 shell、背景代理）：回答結束後仍要讓跑馬燈繼續動，直到收到完成通知
const bgAtom = atom({ plugin: 'task-progress', key: 'background' } as const, [] as BackgroundJob[])
// 主對話正在跑的工具（開始時間）：跑超過 RUNNING_SHOW_MS 就在工作列顯示「正在跑 Bash 2m10s」，
// 模型漏報進度時，面板照樣看得出時間花在哪裡
const runningAtom = atom({ plugin: 'task-progress', key: 'running' } as const, [] as RunningTool[])
const RUNNING_SHOW_MS = 10_000
// Claude 在等使用者：回答以問句結尾（question）、正在問選擇題或等計畫核准（tool）、跳出權限確認（permission）。
// 這時面板不再計時、不轉圈，改顯示「等待你回應」（2026-12-17 Elvis：看起來在等我回答，但面板一直在算時間，看不出來）
const askAtom = atom({ plugin: 'task-progress', key: 'ask' } as const, null as AskState | null)
const ASK_TOOLS = ['AskUserQuestion', 'ExitPlanMode']
// 強制回報（2026-12-17 Elvis：「如何防止 claude 不照做！一定要照做！」）：主對話這一輪還沒有任何任務就要用工具，
// 先擋下並請它 set_tasks。這些工具不擋：載入 set_tasks 要用的 ToolSearch、別的任務工具（外掛也會畫）、問使用者／計畫模式
const ENFORCE_EXEMPT = ['ToolSearch', 'TodoWrite', 'TaskCreate', 'TaskUpdate', 'mcp__ccd_turn__update_plan', 'EnterPlanMode', ...ASK_TOOLS]
// 同一輪最多擋這麼多次：set_tasks 本身被擋（例如計畫模式不准）時不會整輪卡死
const MAX_ENFORCE_DENIES = 4
let enforceTurn: number | null = null
let enforceDenies = 0
// 上一次 set_tasks 的時間與之後跑了幾個工具：拿來提醒模型「這段時間全算在剛完成的那一項」
const lastUpdateAtom = atom({ plugin: 'task-progress', key: 'lastUpdate' } as const, { at: null, tools: 0 } as LastUpdate)
// 每輪怎麼結束的（正常答完、問句等你回答、被中斷／出錯），連同那輪的長度：
// 結束行（Baked for 3s · done 2:22 PM）前面依此加一個有顏色的徽章，沒有進度條的純對話也看得出這輪已經結束
// （2026-12-17 Elvis：純對話沒有進度條，至少讓結束那行有顏色）。結束行只帶 durationMs，用它對回是哪一輪
const endingsAtom = atom({ plugin: 'task-progress', key: 'endings' } as const, [] as TurnEnding[])
// 這一輪主對話最後一個被拒絕的工具（權限規則、auto mode 的分類器、hook）：結算時，進行中那步若在它開始之後
// 有工具被擋，就不算做完（2026-12-17 Elvis 截圖：push 被 auto mode 擋下，面板還寫「commit / push / 部署」打勾、
// 「全部完成 4/4」——「明明在等我部署，卻顯示部署完成」）。每輪開始清空
const blockedAtom = atom({ plugin: 'task-progress', key: 'blocked' } as const, null as BlockedCall | null)
// 面板被收起來了（ctrl+x ctrl+a 或點 [-]）：這時面板的樹照樣要回，但一格都不會畫出來，Claude Code 只留一行灰色的
// 「▸ plugin panel hidden · ctrl+x ctrl+a or click to show」，那行是引擎畫的，plugin 改不了字也改不了顏色
// （2026-12-23 Elvis：收起來時這行可以是黃色的嗎？再把左右移動的 bar 放同一行，才知道有在工作不是當機了）。
// 所以收起來時改在輸入框下方的狀態列自己畫一行黃色的摘要。狀態列的 hook 拿不到 isCollapsed，由面板的 hook 記在這裡
const collapsedAtom = atom({ plugin: 'task-progress', key: 'collapsed' } as const, false)
// 面板的 hook 上次看到的收合狀態：有變才寫 atom（每次重畫都寫會一直叫狀態列重畫）。
// null＝這份模組還沒畫過面板（剛載入或 reload）：第一次一定寫，蓋掉 $.state 裡可能過期的值
let bandCollapsed: boolean | null = null
// 黃色摘要行的顏色（跟主題無關：使用者要的就是黃色）
const COLLAPSED_COLOR = '#facc15'
// 最多記這麼多輪（更早的結束行照內建畫）
const MAX_ENDINGS = 200
// 結束行的 durationMs 和 turn.complete 的應該一樣；保險起見容許這麼多毫秒的差
const ENDING_MATCH_MS = 1500
// 哪一條結束行（requestId）已經對到哪一輪：同樣長度的兩輪不會搶同一筆。模組變數，reload 後重新對
const endingClaims = new Map<string, TurnEnding>()
// 上次回報到現在超過這麼久、又跑過工具，就在 set_tasks 的結果裡提醒
const GAP_WARN_MS = 60_000
// 主對話連跑這麼多個工具、或這麼久又跑過幾個工具都沒 set_tasks，就在下一個工具結果後面提醒模型一次
const NUDGE_TOOLS = 6
const NUDGE_MS = 90_000
const NUDGE_MIN_TOOLS = 3
let runSeq = 0
// 背景工作最多記多久：漏接完成通知時的保險，超過就不再顯示
const BG_MAX_MS = 6 * 60 * 60 * 1000
// 背景 shell 的輸出檔每隔這麼久看一次、只讀檔尾這麼多位元組：拿來顯示做到哪（12/45）或最新一行輸出
// （2026-12-26 Elvis：「shell still running 沒有寫在 task 上面，常常不知道現在到底發生什麼事」）
const BG_POLL_MS = 3_000
const BG_TAIL_BYTES = 4_096
// 在等背景工作時，面板最多列這麼多個背景工作（放不下時縮成一列）
const BG_ROWS = 3
let bgPolling = false

// ---------- i18n：所有會顯示給使用者（或模型）的文字都放在這裡 ----------
type Lang = 'en' | 'zh-TW' | 'zh-CN' | 'ja' | 'ko' | 'es' | 'de' | 'fr'
type Strings = {
  /** 回答被中斷（或出錯、拒答）時還在進行中的任務 */
  interrupted: string
  panelTitle: (done: number, total: number) => string
  allDone: string
  /** 整件工作做完後，標題列右邊的總結（幾項、總共花多久） */
  doneSummary: (n: number, took: string) => string
  /** 回答結束了但還有任務沒做完 */
  notFinished: (left: number) => string
  working: string
  /** 回答已結束、還在等背景工作時的列名 */
  waitingBg: (shells: number, agents: number) => string
  /** 背景工作那列的列名：它在做什麼（指令或代理的說明文字） */
  bgJob: (what: string) => string
  /** 背景工作沒印出可數的進度時：它最新印出的一行 */
  bgLatest: (line: string) => string
  /** 背景指令到現在什麼都還沒印 */
  bgSilent: string
  hiddenEarlier: (n: number) => string
  /** 空間不夠時，標題列上「另有幾個任務沒列出」 */
  outside: (n: number) => string
  /** /task-progress list 沒有任務時 */
  noTasks: string
  /** 已經過多久（含單位的字串，例如 12s、3m） */
  elapsed: (t: string) => string
  toolsUsed: (n: number) => string
  /** 已完成的任務花了多久 */
  took: (t: string) => string
  /** 回答結束時仍沒開始的任務 */
  unsettled: string
  /** 回答正常結束（不是問句）時還沒開始的任務：計畫中途改了、用不到，不算沒做完 */
  skipped: string
  /** 回答結束時還在進行中、而且這步裡有工具被擋下（權限、auto mode、hook）：沒做完，不打勾 */
  unfinishedBlocked: string
  /** 回答結束時還在進行中、而且回覆最後一段說還有沒做的（剩下、還沒、not yet…）：不打勾 */
  unfinishedSaid: string
  /** 跟別的任務在同一次回報裡一起完成，沒有自己的計時 */
  lumped: string
  /** 工作列：某個工具已經跑了一陣子 */
  running: (tool: string, t: string) => string
  /** Claude 在等使用者回答（問句結尾、選擇題、權限確認）：取代計時 */
  waitingUser: string
  /** 每輪結束行（Baked for 3s）前的徽章：正常答完 */
  turnDone: string
  /** 每輪結束行前的徽章：被中斷、出錯或拒答 */
  turnStopped: string
  /** 每輪結束行前的徽章：正常答完，但有工具被擋下、或回覆說還有沒做完的。Claude 已經停下來，要使用者回覆才會動：
   * 要寫出輪到誰，只寫「沒做完」看不出該等還是該回（2026-12-26 Elvis） */
  turnUnfinished: string
  /** 每輪結束行前的徽章：回覆答完了，但這件工作發出去的背景 shell／代理還在跑（what 是它在做什麼，不知道時是空字串） */
  turnBackground: (what: string) => string
  /** 接在「等待你回應」後面的藍色那塊：在等使用者回答的同時，背景還有幾個工作在跑。那幾個不用使用者做什麼，
   * 但只寫「等待你回應」看不出背景還沒跑完（2026-12-31 Elvis 截圖：「在等我什麼？真的在等我還是沒有在等我？」） */
  alsoBackground: (n: number) => string
  /** 進行中那列：上次 set_tasks 之後跑了幾個工具（面板就算百分比沒動，也看得出在做事） */
  sinceUpdate: (n: number) => string
  eta: (t: string) => string
  /** 內建轉圈提示後面接的任務進度 */
  spinner: (done: number, total: number, cur?: { done: number; total: number }) => string
  updated: (n: number) => string
  /** 接在 updated 後面：這次剛完成的任務與耗時 */
  finished: (items: { title: string; took: string }[]) => string
  commandDesc: string
  cleared: string
  demoLoaded: string
  saverOn: string
  saverOff: string
  /** /task-progress saver status：只查目前開或關，不切換 */
  saverStatus: (on: boolean) => string
  demoTitles: readonly [string, string, string, string]
}

const STR: Record<Lang, Strings> = {
  en: {
    interrupted: 'interrupted',
    panelTitle: (d, n) => `Task progress ${d}/${n}`,
    allDone: 'All done',
    doneSummary: (n, t) => `${n} task${n === 1 ? '' : 's'} · took ${t}`,
    notFinished: n => `⚠ ${n} not finished, waiting for you`,
    working: 'Working',
    waitingBg: (sh, ag) =>
      `Waiting: ${[sh ? `${sh} shell${sh === 1 ? '' : 's'}` : '', ag ? `${ag} agent${ag === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ')}`,
    hiddenEarlier: n => `… ${n} earlier task${n === 1 ? '' : 's'} hidden`,
    outside: n => `+${n} not shown (/task-progress list)`,
    noTasks: 'No tasks right now.',
    elapsed: t => `${t} elapsed`,
    toolsUsed: n => `${n} tool${n === 1 ? '' : 's'}`,
    took: t => `took ${t}`,
    unsettled: 'not settled',
    skipped: 'skipped (not needed)',
    unfinishedBlocked: 'blocked — not done, your call',
    unfinishedSaid: 'not done — reply "continue" to go on',
    lumped: 'done with the one above',
    running: (tool, t) => `running ${tool} ${t}`,
    waitingUser: '⏸ Waiting for your reply',
    turnDone: '✔ Done',
    turnStopped: '✖ Stopped',
    turnUnfinished: '⚠ Not finished, waiting for you',
    turnBackground: w => (w === '' ? '◐ Running in background' : `◐ Still working: ${w} (background)`),
    alsoBackground: n => `◐ ${n} still running in background`,
    bgJob: w => `Background: ${w}`,
    bgLatest: l => `latest output: ${l}`,
    bgSilent: 'no output yet',
    sinceUpdate: n => `${n} tool${n === 1 ? '' : 's'} since update`,
    eta: t => `~${t} left`,
    spinner: (d, n, cur) => `… tasks ${d}/${n}${cur ? `, current ${cur.done}/${cur.total}` : ''}`,
    updated: n => `Updated ${n} task${n === 1 ? '' : 's'}`,
    finished: items => `; done: ${items.map(i => `${i.title} (took ${i.took})`).join(', ')}`,
    commandDesc: 'Task progress panel: list prints every task, demo shows a sample, clear empties it, saver toggles token-saver mode, saver status shows whether it is on, version shows the running, installed and GitHub versions, update installs the GitHub version, clean removes old versions from this computer',
    cleared: 'Task progress cleared.',
    demoLoaded: 'Sample tasks loaded; look above the prompt.',
    saverOn:
      'Token-saver mode: ON. The set_tasks definition is no longer attached to every request; Claude loads it once per conversation, and the progress bar keeps working. Takes effect from the next prompt. Run /task-progress saver again to turn it off.',
    saverOff:
      'Token-saver mode: OFF. The set_tasks definition is attached to every request. Takes effect from the next prompt. Run /task-progress saver again to turn it on.',
    saverStatus: on => `Token-saver mode is ${on ? 'ON' : 'OFF'}. Run /task-progress saver to turn it ${on ? 'off' : 'on'}.`,
    demoTitles: ['Survey the folder', 'Reorganize the files', 'Add a README', 'Verify the result'],
  },
  'zh-TW': {
    interrupted: '中斷',
    panelTitle: (d, n) => `任務進度 ${d}/${n}`,
    allDone: '全部完成',
    doneSummary: (n, t) => `${n} 項 · 共用 ${t}`,
    notFinished: n => `⚠ 還有 ${n} 項沒做完，等你回覆`,
    working: '處理中',
    waitingBg: (sh, ag) => `等背景 ${[sh ? `${sh} 個 shell` : '', ag ? `${ag} 個代理` : ''].filter(Boolean).join('、')}`,
    hiddenEarlier: n => `… 前面還有 ${n} 個較早的任務`,
    outside: n => `另有 ${n} 個未列出（/task-progress list）`,
    noTasks: '目前沒有任務。',
    elapsed: t => `已 ${t}`,
    toolsUsed: n => `${n} 個工具`,
    took: t => `用 ${t}`,
    unsettled: '未結算',
    skipped: '略過（用不到）',
    unfinishedBlocked: '被擋下，沒做完，等你決定',
    unfinishedSaid: '沒做完，回「繼續」就接著做',
    lumped: '和上一項一起完成',
    running: (tool, t) => `正在跑 ${tool} ${t}`,
    waitingUser: '⏸ 等待你回應',
    turnDone: '✔ 完成',
    turnStopped: '✖ 中斷',
    turnUnfinished: '⚠ 沒做完，等你回覆',
    turnBackground: w => (w === '' ? '◐ 背景還在跑' : `◐ 還在做：${w}（背景）`),
    alsoBackground: n => `◐ 背景還有 ${n} 個在跑`,
    bgJob: w => `背景：${w}`,
    bgLatest: l => `最新輸出：${l}`,
    bgSilent: '還沒有輸出',
    sinceUpdate: n => `${n} 個工具未回報`,
    eta: t => `預估剩餘 ~${t}`,
    spinner: (d, n, cur) => `… 任務 ${d}/${n}${cur ? `，進行中 ${cur.done}/${cur.total}` : ''}`,
    updated: n => `已更新 ${n} 個任務`,
    finished: items => `；完成：${items.map(i => `${i.title}（用 ${i.took}）`).join('、')}`,
    commandDesc: '任務進度面板：list 列出全部任務，demo 顯示範例，clear 清空，saver 切換省 token 模式，saver status 查看目前開或關，version 看正在跑、這台裝的、GitHub 上的版本，update 更新到 GitHub 上的版本，clean 刪掉這台電腦上的舊版',
    cleared: '已清空任務進度。',
    demoLoaded: '已載入範例任務，請看輸入框上方。',
    saverOn:
      '省 token 模式：開。set_tasks 的定義不再附在每次請求裡，Claude 每個對話載入一次，進度條照常運作，下一個提問起生效。再輸入一次 /task-progress saver 可關閉。',
    saverOff:
      '省 token 模式：關。set_tasks 的定義會附在每次請求裡，下一個提問起生效。再輸入一次 /task-progress saver 可開啟。',
    saverStatus: on => `省 token 模式目前是${on ? '開' : '關'}。輸入 /task-progress saver 可${on ? '關閉' : '開啟'}。`,
    demoTitles: ['盤點資料夾', '整理檔案結構', '補上 README', '驗證結果'],
  },
  'zh-CN': {
    interrupted: '中断',
    panelTitle: (d, n) => `任务进度 ${d}/${n}`,
    allDone: '全部完成',
    doneSummary: (n, t) => `${n} 项 · 共用时 ${t}`,
    notFinished: n => `⚠ 还有 ${n} 项未完成，等你回复`,
    working: '处理中',
    waitingBg: (sh, ag) => `等待后台 ${[sh ? `${sh} 个 shell` : '', ag ? `${ag} 个代理` : ''].filter(Boolean).join('、')}`,
    hiddenEarlier: n => `… 前面还有 ${n} 个较早的任务`,
    outside: n => `另有 ${n} 个未列出（/task-progress list）`,
    noTasks: '当前没有任务。',
    elapsed: t => `已 ${t}`,
    toolsUsed: n => `${n} 个工具`,
    took: t => `用时 ${t}`,
    unsettled: '未结算',
    skipped: '跳过（用不到）',
    unfinishedBlocked: '被拦下，没做完，等你决定',
    unfinishedSaid: '没做完，回“继续”就接着做',
    lumped: '与上一项一起完成',
    running: (tool, t) => `正在运行 ${tool} ${t}`,
    waitingUser: '⏸ 等待你回复',
    turnDone: '✔ 完成',
    turnStopped: '✖ 中断',
    turnUnfinished: '⚠ 没做完，等你回复',
    turnBackground: w => (w === '' ? '◐ 后台还在跑' : `◐ 还在做：${w}（后台）`),
    alsoBackground: n => `◐ 后台还有 ${n} 个在跑`,
    bgJob: w => `后台：${w}`,
    bgLatest: l => `最新输出：${l}`,
    bgSilent: '还没有输出',
    sinceUpdate: n => `${n} 个工具未汇报`,
    eta: t => `预计剩余 ~${t}`,
    spinner: (d, n, cur) => `… 任务 ${d}/${n}${cur ? `，进行中 ${cur.done}/${cur.total}` : ''}`,
    updated: n => `已更新 ${n} 个任务`,
    finished: items => `；完成：${items.map(i => `${i.title}（用时 ${i.took}）`).join('、')}`,
    commandDesc: '任务进度面板：list 列出全部任务，demo 显示示例，clear 清空，saver 切换省 token 模式，saver status 查看当前是否开启，version 查看正在跑、这台装的、GitHub 上的版本，update 更新到 GitHub 上的版本，clean 删掉这台电脑上的旧版',
    cleared: '已清空任务进度。',
    demoLoaded: '已加载示例任务，请看输入框上方。',
    saverOn:
      '省 token 模式：开。set_tasks 的定义不再附在每次请求中，Claude 每个对话加载一次，进度条照常工作，从下一个提问起生效。再输入一次 /task-progress saver 可关闭。',
    saverOff:
      '省 token 模式：关。set_tasks 的定义会附在每次请求中，从下一个提问起生效。再输入一次 /task-progress saver 可开启。',
    saverStatus: on => `省 token 模式当前为${on ? '开' : '关'}。输入 /task-progress saver 可${on ? '关闭' : '开启'}。`,
    demoTitles: ['盘点文件夹', '整理文件结构', '补上 README', '验证结果'],
  },
  ja: {
    interrupted: '中断',
    panelTitle: (d, n) => `タスク進捗 ${d}/${n}`,
    allDone: 'すべて完了',
    doneSummary: (n, t) => `${n} 件 · 所要 ${t}`,
    notFinished: n => `⚠ ${n} 件が未完了、あなたの返答待ち`,
    working: '処理中',
    waitingBg: (sh, ag) => `バックグラウンド待ち ${[sh ? `シェル ${sh}` : '', ag ? `エージェント ${ag}` : ''].filter(Boolean).join('、')}`,
    hiddenEarlier: n => `… 以前のタスク ${n} 件を非表示`,
    outside: n => `ほか ${n} 件（/task-progress list）`,
    noTasks: '現在タスクはありません。',
    elapsed: t => `経過 ${t}`,
    toolsUsed: n => `ツール ${n} 回`,
    took: t => `所要 ${t}`,
    unsettled: '未確定',
    skipped: 'スキップ（不要）',
    unfinishedBlocked: 'ブロックされ未完了、判断待ち',
    unfinishedSaid: '未完了、「続けて」と返すと再開',
    lumped: '上と一緒に完了',
    running: (tool, t) => `${tool} を実行中 ${t}`,
    waitingUser: '⏸ あなたの返答待ち',
    turnDone: '✔ 完了',
    turnStopped: '✖ 中断',
    turnUnfinished: '⚠ 未完了、あなたの返答待ち',
    turnBackground: w => (w === '' ? '◐ バックグラウンド実行中' : `◐ 作業中：${w}（裏で実行）`),
    alsoBackground: n => `◐ バックグラウンドで ${n} 件実行中`,
    bgJob: w => `裏で実行中：${w}`,
    bgLatest: l => `最新の出力：${l}`,
    bgSilent: '出力はまだありません',
    sinceUpdate: n => `未報告のツール ${n} 回`,
    eta: t => `残り約 ${t}`,
    spinner: (d, n, cur) => `… タスク ${d}/${n}${cur ? `、進行中 ${cur.done}/${cur.total}` : ''}`,
    updated: n => `${n} 件のタスクを更新`,
    finished: items => `；完了：${items.map(i => `${i.title}（${i.took}）`).join('、')}`,
    commandDesc: 'タスク進捗パネル：list で全タスクを表示、demo でサンプル表示、clear で消去、saver で token 節約モードを切り替え、saver status で現在の状態を表示、version で実行中・インストール済み・GitHub のバージョンを表示、update で GitHub の版に更新、clean で古いバージョンを削除',
    cleared: 'タスク進捗を消去しました。',
    demoLoaded: 'サンプルタスクを読み込みました。入力欄の上をご覧ください。',
    saverOn:
      'token 節約モード：オン。set_tasks の定義を毎回のリクエストに付けず、Claude が会話ごとに一度だけ読み込みます。進捗バーはそのまま動きます。次の質問から有効です。もう一度 /task-progress saver でオフにできます。',
    saverOff:
      'token 節約モード：オフ。set_tasks の定義を毎回のリクエストに付けます。次の質問から有効です。もう一度 /task-progress saver でオンにできます。',
    saverStatus: on => `token 節約モードは現在${on ? 'オン' : 'オフ'}です。/task-progress saver で${on ? 'オフ' : 'オン'}にできます。`,
    demoTitles: ['フォルダを確認', 'ファイルを整理', 'README を追加', '結果を検証'],
  },
  ko: {
    interrupted: '중단됨',
    panelTitle: (d, n) => `작업 진행 ${d}/${n}`,
    allDone: '모두 완료',
    doneSummary: (n, t) => `${n}개 · ${t} 소요`,
    notFinished: n => `⚠ ${n}개 미완료, 답변 대기 중`,
    working: '처리 중',
    waitingBg: (sh, ag) => `백그라운드 대기: ${[sh ? `셸 ${sh}개` : '', ag ? `에이전트 ${ag}개` : ''].filter(Boolean).join(', ')}`,
    hiddenEarlier: n => `… 이전 작업 ${n}개 숨김`,
    outside: n => `+${n}개 더 있음 (/task-progress list)`,
    noTasks: '현재 작업이 없습니다.',
    elapsed: t => `${t} 경과`,
    toolsUsed: n => `도구 ${n}회`,
    took: t => `${t} 소요`,
    unsettled: '미확정',
    skipped: '건너뜀(불필요)',
    unfinishedBlocked: '차단됨 — 미완료, 결정해 주세요',
    unfinishedSaid: '미완료, "계속"이라고 답하면 이어서 진행',
    lumped: '위 항목과 함께 완료',
    running: (tool, t) => `${tool} 실행 중 ${t}`,
    waitingUser: '⏸ 답변을 기다리는 중',
    turnDone: '✔ 완료',
    turnStopped: '✖ 중단됨',
    turnUnfinished: '⚠ 미완료, 답변 대기 중',
    turnBackground: w => (w === '' ? '◐ 백그라운드 실행 중' : `◐ 작업 중: ${w} (백그라운드)`),
    alsoBackground: n => `◐ 백그라운드에서 ${n}개 실행 중`,
    bgJob: w => `백그라운드: ${w}`,
    bgLatest: l => `최근 출력: ${l}`,
    bgSilent: '아직 출력 없음',
    sinceUpdate: n => `업데이트 후 도구 ${n}회`,
    eta: t => `약 ${t} 남음`,
    spinner: (d, n, cur) => `… 작업 ${d}/${n}${cur ? `, 현재 ${cur.done}/${cur.total}` : ''}`,
    updated: n => `작업 ${n}개 업데이트됨`,
    finished: items => `; 완료: ${items.map(i => `${i.title} (${i.took} 소요)`).join(', ')}`,
    commandDesc: '작업 진행 패널: list는 모든 작업 표시, demo는 예시 표시, clear는 비우기, saver는 토큰 절약 모드 전환, saver status는 현재 상태 표시, version은 실행 중·설치됨·GitHub 버전 표시, update는 GitHub 버전으로 업데이트, clean은 이전 버전 삭제',
    cleared: '작업 진행을 비웠습니다.',
    demoLoaded: '예시 작업을 불러왔습니다. 입력창 위를 보세요.',
    saverOn:
      '토큰 절약 모드: 켜짐. set_tasks 정의를 매 요청에 붙이지 않고, Claude가 대화마다 한 번 불러옵니다. 진행 표시줄은 그대로 작동합니다. 다음 질문부터 적용됩니다. /task-progress saver를 다시 입력하면 꺼집니다.',
    saverOff:
      '토큰 절약 모드: 꺼짐. set_tasks 정의를 매 요청에 붙입니다. 다음 질문부터 적용됩니다. /task-progress saver를 다시 입력하면 켜집니다.',
    saverStatus: on => `토큰 절약 모드는 현재 ${on ? '켜짐' : '꺼짐'}입니다. /task-progress saver로 ${on ? '끌' : '켤'} 수 있습니다.`,
    demoTitles: ['폴더 살펴보기', '파일 정리', 'README 추가', '결과 확인'],
  },
  es: {
    interrupted: 'interrumpida',
    panelTitle: (d, n) => `Progreso de tareas ${d}/${n}`,
    allDone: 'Todo listo',
    doneSummary: (n, t) => `${n} tarea${n === 1 ? '' : 's'} · ${t} en total`,
    notFinished: n => `⚠ ${n} sin terminar, te toca a ti`,
    working: 'Trabajando',
    waitingBg: (sh, ag) =>
      `Esperando: ${[sh ? `${sh} shell${sh === 1 ? '' : 's'}` : '', ag ? `${ag} agente${ag === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ')}`,
    hiddenEarlier: n => `… ${n} tarea${n === 1 ? ' anterior oculta' : 's anteriores ocultas'}`,
    outside: n => `+${n} sin mostrar (/task-progress list)`,
    noTasks: 'No hay tareas ahora.',
    elapsed: t => `${t} transcurridos`,
    toolsUsed: n => `${n} herramienta${n === 1 ? '' : 's'}`,
    took: t => `tardó ${t}`,
    unsettled: 'sin cerrar',
    skipped: 'omitida (no hizo falta)',
    unfinishedBlocked: 'bloqueada — sin terminar, tú decides',
    unfinishedSaid: 'sin terminar — responde «continúa» para seguir',
    lumped: 'hecha junto con la anterior',
    running: (tool, t) => `ejecutando ${tool} ${t}`,
    waitingUser: '⏸ Esperando tu respuesta',
    turnDone: '✔ Listo',
    turnStopped: '✖ Detenido',
    turnUnfinished: '⚠ Sin terminar, te toca a ti',
    turnBackground: w => (w === '' ? '◐ En segundo plano' : `◐ Sigue en marcha: ${w} (segundo plano)`),
    alsoBackground: n => `◐ ${n} en marcha en segundo plano`,
    bgJob: w => `Segundo plano: ${w}`,
    bgLatest: l => `última salida: ${l}`,
    bgSilent: 'sin salida todavía',
    sinceUpdate: n => `${n} herramienta${n === 1 ? '' : 's'} sin actualizar`,
    eta: t => `quedan ~${t}`,
    spinner: (d, n, cur) => `… tareas ${d}/${n}${cur ? `, actual ${cur.done}/${cur.total}` : ''}`,
    updated: n => `${n} tarea${n === 1 ? ' actualizada' : 's actualizadas'}`,
    finished: items => `; hechas: ${items.map(i => `${i.title} (tardó ${i.took})`).join(', ')}`,
    commandDesc: 'Panel de progreso: list muestra todas las tareas, demo muestra un ejemplo, clear lo vacía, saver activa o desactiva el modo de ahorro de tokens, saver status indica si está activo, version muestra las versiones en uso, instalada y de GitHub, update instala la de GitHub, clean elimina las versiones antiguas de este equipo',
    cleared: 'Progreso de tareas borrado.',
    demoLoaded: 'Tareas de ejemplo cargadas; mira encima del cuadro de texto.',
    saverOn:
      'Modo de ahorro de tokens: ACTIVADO. La definición de set_tasks ya no se adjunta a cada solicitud; Claude la carga una vez por conversación y la barra de progreso sigue funcionando. Se aplica desde la próxima pregunta. Ejecuta /task-progress saver otra vez para desactivarlo.',
    saverOff:
      'Modo de ahorro de tokens: DESACTIVADO. La definición de set_tasks se adjunta a cada solicitud. Se aplica desde la próxima pregunta. Ejecuta /task-progress saver otra vez para activarlo.',
    saverStatus: on => `El modo de ahorro de tokens está ${on ? 'ACTIVADO' : 'DESACTIVADO'}. Ejecuta /task-progress saver para ${on ? 'desactivarlo' : 'activarlo'}.`,
    demoTitles: ['Revisar la carpeta', 'Reorganizar los archivos', 'Añadir un README', 'Verificar el resultado'],
  },
  de: {
    interrupted: 'abgebrochen',
    panelTitle: (d, n) => `Aufgabenfortschritt ${d}/${n}`,
    allDone: 'Alles erledigt',
    doneSummary: (n, t) => `${n} Aufgabe${n === 1 ? '' : 'n'} · Dauer ${t}`,
    notFinished: n => `⚠ ${n} nicht fertig, wartet auf dich`,
    working: 'Arbeitet',
    waitingBg: (sh, ag) =>
      `Warte auf: ${[sh ? `${sh} Shell${sh === 1 ? '' : 's'}` : '', ag ? `${ag} Agent${ag === 1 ? '' : 'en'}` : ''].filter(Boolean).join(', ')}`,
    hiddenEarlier: n => `… ${n} frühere Aufgabe${n === 1 ? '' : 'n'} ausgeblendet`,
    outside: n => `+${n} nicht angezeigt (/task-progress list)`,
    noTasks: 'Derzeit keine Aufgaben.',
    elapsed: t => `${t} vergangen`,
    toolsUsed: n => `${n} Tool${n === 1 ? '' : 's'}`,
    took: t => `Dauer ${t}`,
    unsettled: 'nicht abgeschlossen',
    skipped: 'übersprungen (nicht nötig)',
    unfinishedBlocked: 'blockiert — nicht fertig, du entscheidest',
    unfinishedSaid: 'nicht fertig — mit „weiter“ antworten',
    lumped: 'zusammen mit der vorigen erledigt',
    running: (tool, t) => `${tool} läuft seit ${t}`,
    waitingUser: '⏸ Wartet auf deine Antwort',
    turnDone: '✔ Fertig',
    turnStopped: '✖ Abgebrochen',
    turnUnfinished: '⚠ Nicht fertig, wartet auf dich',
    turnBackground: w => (w === '' ? '◐ Läuft im Hintergrund' : `◐ Läuft noch: ${w} (Hintergrund)`),
    alsoBackground: n => `◐ ${n} ${n === 1 ? 'läuft' : 'laufen'} noch im Hintergrund`,
    bgJob: w => `Hintergrund: ${w}`,
    bgLatest: l => `letzte Ausgabe: ${l}`,
    bgSilent: 'noch keine Ausgabe',
    sinceUpdate: n => `${n} Tool${n === 1 ? '' : 's'} seit Update`,
    eta: t => `noch ~${t}`,
    spinner: (d, n, cur) => `… Aufgaben ${d}/${n}${cur ? `, aktuell ${cur.done}/${cur.total}` : ''}`,
    updated: n => `${n} Aufgabe${n === 1 ? '' : 'n'} aktualisiert`,
    finished: items => `; erledigt: ${items.map(i => `${i.title} (Dauer ${i.took})`).join(', ')}`,
    commandDesc: 'Fortschrittsanzeige: list zeigt alle Aufgaben, demo zeigt ein Beispiel, clear leert sie, saver schaltet den Token-Sparmodus um, saver status zeigt, ob er an ist, version zeigt laufende, installierte und GitHub-Version, update installiert die GitHub-Version, clean entfernt alte Versionen von diesem Rechner',
    cleared: 'Aufgabenfortschritt geleert.',
    demoLoaded: 'Beispielaufgaben geladen; schau über das Eingabefeld.',
    saverOn:
      'Token-Sparmodus: AN. Die Definition von set_tasks wird nicht mehr jeder Anfrage beigefügt; Claude lädt sie einmal pro Unterhaltung, und der Fortschrittsbalken funktioniert weiter. Gilt ab der nächsten Eingabe. Mit /task-progress saver wieder ausschalten.',
    saverOff:
      'Token-Sparmodus: AUS. Die Definition von set_tasks wird jeder Anfrage beigefügt. Gilt ab der nächsten Eingabe. Mit /task-progress saver wieder einschalten.',
    saverStatus: on => `Der Token-Sparmodus ist ${on ? 'AN' : 'AUS'}. Mit /task-progress saver ${on ? 'ausschalten' : 'einschalten'}.`,
    demoTitles: ['Ordner sichten', 'Dateien neu ordnen', 'README hinzufügen', 'Ergebnis prüfen'],
  },
  fr: {
    interrupted: 'interrompue',
    panelTitle: (d, n) => `Progression des tâches ${d}/${n}`,
    allDone: 'Tout est terminé',
    doneSummary: (n, t) => `${n} tâche${n === 1 ? '' : 's'} · durée ${t}`,
    notFinished: n => `⚠ ${n} non terminée${n === 1 ? '' : 's'}, à toi de répondre`,
    working: 'En cours',
    waitingBg: (sh, ag) =>
      `En attente : ${[sh ? `${sh} shell${sh === 1 ? '' : 's'}` : '', ag ? `${ag} agent${ag === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ')}`,
    hiddenEarlier: n => `… ${n} tâche${n === 1 ? ' précédente masquée' : 's précédentes masquées'}`,
    outside: n => `+${n} non affichée${n === 1 ? '' : 's'} (/task-progress list)`,
    noTasks: 'Aucune tâche pour le moment.',
    elapsed: t => `écoulé : ${t}`,
    toolsUsed: n => `${n} outil${n === 1 ? '' : 's'}`,
    took: t => `durée ${t}`,
    unsettled: 'non clôturée',
    skipped: 'ignorée (inutile)',
    unfinishedBlocked: 'bloquée — pas finie, à toi de décider',
    unfinishedSaid: 'pas finie — réponds « continue » pour reprendre',
    lumped: 'terminée avec la précédente',
    running: (tool, t) => `${tool} en cours depuis ${t}`,
    waitingUser: '⏸ En attente de ta réponse',
    turnDone: '✔ Terminé',
    turnStopped: '✖ Interrompu',
    turnUnfinished: '⚠ Pas fini, à toi de répondre',
    turnBackground: w => (w === '' ? '◐ En arrière-plan' : `◐ Toujours en cours : ${w} (arrière-plan)`),
    alsoBackground: n => `◐ ${n} encore en cours en arrière-plan`,
    bgJob: w => `Arrière-plan : ${w}`,
    bgLatest: l => `dernière sortie : ${l}`,
    bgSilent: 'pas encore de sortie',
    sinceUpdate: n => `${n} outil${n === 1 ? '' : 's'} depuis la mise à jour`,
    eta: t => `encore ~${t}`,
    spinner: (d, n, cur) => `… tâches ${d}/${n}${cur ? `, en cours ${cur.done}/${cur.total}` : ''}`,
    updated: n => `${n} tâche${n === 1 ? ' mise' : 's mises'} à jour`,
    finished: items => `; terminées : ${items.map(i => `${i.title} (durée ${i.took})`).join(', ')}`,
    commandDesc: 'Panneau de progression : list affiche toutes les tâches, demo montre un exemple, clear le vide, saver active ou désactive le mode économie de tokens, saver status indique s’il est actif, version affiche les versions en cours, installée et sur GitHub, update installe celle de GitHub, clean supprime les anciennes versions de cet ordinateur',
    cleared: 'Progression des tâches effacée.',
    demoLoaded: 'Tâches d’exemple chargées ; regardez au-dessus de la zone de saisie.',
    saverOn:
      'Mode économie de tokens : ACTIVÉ. La définition de set_tasks n’est plus jointe à chaque requête ; Claude la charge une fois par conversation et la barre de progression continue de fonctionner. Effectif dès la prochaine question. Relancez /task-progress saver pour le désactiver.',
    saverOff:
      'Mode économie de tokens : DÉSACTIVÉ. La définition de set_tasks est jointe à chaque requête. Effectif dès la prochaine question. Relancez /task-progress saver pour l’activer.',
    saverStatus: on => `Le mode économie de tokens est ${on ? 'ACTIVÉ' : 'DÉSACTIVÉ'}. Lancez /task-progress saver pour ${on ? 'le désactiver' : 'l’activer'}.`,
    demoTitles: ['Parcourir le dossier', 'Réorganiser les fichiers', 'Ajouter un README', 'Vérifier le résultat'],
  },
}

// 只給模型讀的文字一律用英文：不管介面是什麼語言，模型都看得懂；英文比中文、日文少一半左右的 token，
// 而提醒每問一次就在對話裡多留一份。介面語言照 STR；任務標題由模型照它回覆的語言寫（工具說明裡要求）
const PROMPT = {
  /** 附在每個提問旁邊的提醒（越短越好：它每問一次就在對話裡多留一份，細節放工具說明） */
  guide:
    'If this reply uses tools, list the whole task with mcp__task-progress__set_tasks first (not update_plan), then make set_tasks the first call of every batch that starts a new step; never spend a turn on it alone. Writing the reply is not a step: when the reply ends, the in-progress step completes by itself, unless a call in it was blocked or your reply says work is left. If a step is not done (blocked, denied, left for later), say so and end the reply with a question.',
  /** 省 token 模式時接在 guide 後面：set_tasks 是延遲載入的工具，要先用 ToolSearch 載入 */
  guideSaver: ' (set_tasks is deferred: load it once with ToolSearch "select:mcp__task-progress__set_tasks".)',
  /** 附在工具結果後：太久沒回報進度 */
  nudge: (title: string, n: number, t: string, cur: string) =>
    `[task-progress] ${n} tools and ${t} without set_tasks; the panel looks stuck on "${title}" at ${cur}. Make set_tasks first in your next batch: move done forward or start the next step (for a long step, set total to parts you finish one by one).`,
  /** 接在 set_tasks 結果後：這幾項沒有自己的計時（沒經過進行中、或同一次一起完成） */
  lumpWarn: (titles: string[]) => ` ⚠ No timing of their own: ${titles.join(', ')}. Update each step first in the next batch.`,
  /** 接在 set_tasks 結果後：上次回報到現在很久、跑了很多工具，全算在剛完成的那一項 */
  gapWarn: (title: string, t: string, n: number) =>
    ` ⚠ ${t} and ${n} tool(s) all went to "${title}"; if some belonged to the next step, put set_tasks first in the batch that starts it.`,
  /** 強制回報：這一輪還沒列任務就用工具時，擋下的理由 */
  denyNoTasks: (saver: boolean) =>
    `[task-progress] Refused: no progress reported yet. First call mcp__task-progress__set_tasks with every step (the first in_progress with total and done), then make this call again.${saver ? ' (Load it with ToolSearch "select:mcp__task-progress__set_tasks".)' : ''}`,
  denyInProgress: (title: string) =>
    `"${title}" is in_progress, so it must also report total (how many items in all, at least 1) and done (how many are finished, 0 to total). Count the work first, then call again.`,
}

// 把一段文字（語言設定或 locale）對應到支援的語言；認不出來回傳 null
function toLang(v: unknown): Lang | null {
  if (typeof v !== 'string' || v.trim() === '') return null
  const s = v.trim()
  if (/繁|台灣|臺灣|traditional|^zh[-_]?(tw|hk|mo|hant)/i.test(s)) return 'zh-TW'
  // 簡體：明說簡體，或只說「中文／Chinese／zh」沒說繁體
  if (/简|簡|simplified|^zh([-_.]|$)|^chinese$|^中文$/i.test(s)) return 'zh-CN'
  // 語言設定可能是語言名（日本語、Deutsch…）或 locale（ja_JP.UTF-8、de-DE…）
  // jp / kr 是國碼，不是語言碼，但很多人用它們指日文、韓文（2026-12-23 Elvis：「韓國是 KR，日本是 JP」）
  if (/^(ja|jp)([-_.]|$)|japanese|日本語/i.test(s)) return 'ja'
  if (/^(ko|kr)([-_.]|$)|korean|한국어/i.test(s)) return 'ko'
  if (/^es([-_.]|$)|spanish|español|espanol/i.test(s)) return 'es'
  if (/^de([-_.]|$)|german|deutsch/i.test(s)) return 'de'
  if (/^fr([-_.]|$)|french|français|francais/i.test(s)) return 'fr'
  if (/^en|english|英文/i.test(s)) return 'en'
  return null
}

// language 選項寫 jp / kr 就是日文、韓文；ja / ko 照舊可用。程式裡面一律用 ja / ko。
// 引擎只放行 plugin.json options 列出的值（其他的一律當成預設 auto），所以四個都要列在那裡，大寫 JP / KR 進不來
const LANG_ALIAS: Record<string, Lang> = { jp: 'ja', kr: 'ko' }

// 決定介面語言：外掛設定 language（en / zh-TW / jp…）優先；auto 時依序看
// Claude Code 自己的語言設定、環境變數 LC_ALL / LC_MESSAGES / LANG、系統 locale；都沒有就用英文
async function resolveLang($: EngineInterface, pref: unknown): Promise<Lang> {
  if (typeof pref === 'string') {
    const p = LANG_ALIAS[pref] ?? pref
    if (Object.prototype.hasOwnProperty.call(STR, p)) return p as Lang
  }
  try {
    const row = (await $.config.list()).find(r => r.key === 'language' || r.key === 'responseLanguage')
    if (typeof row?.value === 'string' && row.value.trim() !== '') return toLang(row.value) ?? 'en'
  } catch {
    // 讀不到就往下
  }
  try {
    const g = globalThis as {
      process?: { env?: Record<string, string | undefined> }
      Intl?: { DateTimeFormat: () => { resolvedOptions: () => { locale: string } } }
    }
    const env = g.process?.env
    for (const k of ['LC_ALL', 'LC_MESSAGES', 'LANG']) {
      const v = env?.[k]
      if (v && v !== 'C' && v !== 'POSIX') return toLang(v) ?? 'en'
    }
    return toLang(g.Intl?.DateTimeFormat().resolvedOptions().locale) ?? 'en'
  } catch {
    return 'en'
  }
}

// 語言只在第一次用到時解析一次（reload 後模組重新載入，會重算）。
// 必須是頂層的函式宣告：驗證器只允許把 $ 傳給這種函式
let stringsCache: Promise<Strings> | undefined
function getS($: EngineInterface, pref: unknown): Promise<Strings> {
  return (stringsCache ??= resolveLang($, pref).then(l => STR[l]))
}

// ---------- 版本檢查（2026-12-17 Elvis：「常常更新失敗，在不同電腦上更新失敗，電腦又以為我更新了」）----------
// 同時有三個版本：GitHub 上最新的、這台電腦裝好的、這個 session 正在跑的。`claude plugin update` 只換裝好的那份，
// 正在跑的要 /reload-plugins 才換；自動更新要等第一則訊息後再隨機等最多 10 分鐘，失敗也不吭聲。
// 所以外掛自己比對三個版本，對不上時在提示列下方釘一行，講清楚落後在哪一層、該打什麼
type VersionInfo = { running: string | null; installed: string | null; latest: string | null; id: string | null; repo: string | null }
type UpdStrings = {
  behind: (latest: string, have: string) => string
  reload: (installed: string, running: string) => string
  report: (running: string, installed: string, latest: string) => string
  upToDate: string
  unknown: string
  notInstalled: string
  updated: (v: string) => string
  already: (v: string) => string
  failed: (step: string, why: string) => string
  stillBehind: (installed: string, latest: string) => string
  /** 刪掉的舊版本 */
  cleaned: (versions: string[]) => string
  nothingToClean: string
}
const UPD: Record<Lang, UpdStrings> = {
  en: {
    behind: (l, h) => `task-progress: GitHub has ${l}, this computer has ${h}. Run /task-progress update`,
    reload: (i, r) => `task-progress: ${i} is installed, but this session still runs ${r}. Run /reload-plugins`,
    report: (r, i, l) => `task-progress versions\n  running in this session: ${r}\n  installed on this computer: ${i}\n  latest on GitHub: ${l}`,
    upToDate: 'All three match: up to date.',
    unknown: 'unknown',
    notInstalled: 'task-progress is not installed from a marketplace on this computer (perhaps loaded with --plugin-dir), so there is nothing to update.',
    updated: v => `Installed ${v}. Run /reload-plugins to switch this session to it.`,
    already: v => `This computer already has the latest (${v}).`,
    failed: (s, w) => `Update failed at "${s}": ${w}`,
    stillBehind: (i, l) => `After updating, this computer still has ${i} while GitHub has ${l}. Run: claude plugin marketplace update, then claude plugin update.`,
    cleaned: v => `Removed old versions from this computer: ${v.join(', ')}`,
    nothingToClean: 'No old versions to remove: only the installed one (and the one this session runs) are left.',
  },
  'zh-TW': {
    behind: (l, h) => `task-progress：GitHub 上是 ${l}，這台電腦是 ${h}。請打 /task-progress update`,
    reload: (i, r) => `task-progress：已裝 ${i}，但這個 session 還在跑 ${r}。請打 /reload-plugins`,
    report: (r, i, l) => `task-progress 版本\n  這個 session 正在跑：${r}\n  這台電腦裝的：${i}\n  GitHub 上最新的：${l}`,
    upToDate: '三個一致：已是最新。',
    unknown: '不明',
    notInstalled: '這台電腦的 task-progress 不是從 marketplace 安裝的（可能是用 --plugin-dir 載入），沒有東西可以更新。',
    updated: v => `已安裝 ${v}。請打 /reload-plugins，讓這個 session 換成新版。`,
    already: v => `這台電腦已經是最新的（${v}）。`,
    failed: (s, w) => `更新失敗，卡在「${s}」：${w}`,
    stillBehind: (i, l) => `更新後這台電腦還是 ${i}，GitHub 上是 ${l}。請手動執行 claude plugin marketplace update，再 claude plugin update。`,
    cleaned: v => `已刪除這台電腦上的舊版：${v.join('、')}`,
    nothingToClean: '沒有舊版可刪：只剩裝好的這份（和這個 session 正在跑的那份）。',
  },
  'zh-CN': {
    behind: (l, h) => `task-progress：GitHub 上是 ${l}，这台电脑是 ${h}。请输入 /task-progress update`,
    reload: (i, r) => `task-progress：已装 ${i}，但这个 session 还在跑 ${r}。请输入 /reload-plugins`,
    report: (r, i, l) => `task-progress 版本\n  这个 session 正在跑：${r}\n  这台电脑装的：${i}\n  GitHub 上最新的：${l}`,
    upToDate: '三个一致：已是最新。',
    unknown: '未知',
    notInstalled: '这台电脑的 task-progress 不是从 marketplace 安装的（可能是用 --plugin-dir 加载），没有东西可以更新。',
    updated: v => `已安装 ${v}。请输入 /reload-plugins，让这个 session 换成新版。`,
    already: v => `这台电脑已经是最新的（${v}）。`,
    failed: (s, w) => `更新失败，卡在「${s}」：${w}`,
    stillBehind: (i, l) => `更新后这台电脑还是 ${i}，GitHub 上是 ${l}。请手动执行 claude plugin marketplace update，再 claude plugin update。`,
    cleaned: v => `已删除这台电脑上的旧版：${v.join('、')}`,
    nothingToClean: '没有旧版可删：只剩装好的这份（和这个 session 正在跑的那份）。',
  },
  ja: {
    behind: (l, h) => `task-progress：GitHub は ${l}、このコンピューターは ${h} です。/task-progress update を実行してください`,
    reload: (i, r) => `task-progress：${i} をインストール済みですが、このセッションはまだ ${r} です。/reload-plugins を実行してください`,
    report: (r, i, l) => `task-progress のバージョン\n  このセッションで実行中：${r}\n  このコンピューターにインストール済み：${i}\n  GitHub の最新：${l}`,
    upToDate: '3 つとも一致：最新です。',
    unknown: '不明',
    notInstalled: 'このコンピューターの task-progress はマーケットプレイスからインストールされていません（--plugin-dir で読み込んでいる可能性があります）。更新するものはありません。',
    updated: v => `${v} をインストールしました。/reload-plugins でこのセッションを切り替えてください。`,
    already: v => `このコンピューターは最新です（${v}）。`,
    failed: (s, w) => `「${s}」で更新に失敗しました：${w}`,
    stillBehind: (i, l) => `更新後もこのコンピューターは ${i}、GitHub は ${l} です。claude plugin marketplace update の後に claude plugin update を実行してください。`,
    cleaned: v => `このコンピューターから古いバージョンを削除しました：${v.join('、')}`,
    nothingToClean: '削除する古いバージョンはありません：インストール済みの版（とこのセッションで実行中の版）だけです。',
  },
  ko: {
    behind: (l, h) => `task-progress: GitHub는 ${l}, 이 컴퓨터는 ${h}입니다. /task-progress update를 실행하세요`,
    reload: (i, r) => `task-progress: ${i}이(가) 설치되었지만 이 세션은 아직 ${r}입니다. /reload-plugins를 실행하세요`,
    report: (r, i, l) => `task-progress 버전\n  이 세션에서 실행 중: ${r}\n  이 컴퓨터에 설치됨: ${i}\n  GitHub 최신: ${l}`,
    upToDate: '세 개 모두 일치: 최신입니다.',
    unknown: '알 수 없음',
    notInstalled: '이 컴퓨터의 task-progress는 마켓플레이스에서 설치되지 않았습니다(--plugin-dir로 불러왔을 수 있음). 업데이트할 것이 없습니다.',
    updated: v => `${v}을(를) 설치했습니다. /reload-plugins로 이 세션을 전환하세요.`,
    already: v => `이 컴퓨터는 이미 최신입니다(${v}).`,
    failed: (s, w) => `"${s}" 단계에서 업데이트 실패: ${w}`,
    stillBehind: (i, l) => `업데이트 후에도 이 컴퓨터는 ${i}, GitHub는 ${l}입니다. claude plugin marketplace update 후 claude plugin update를 실행하세요.`,
    cleaned: v => `이 컴퓨터에서 이전 버전을 삭제했습니다: ${v.join(', ')}`,
    nothingToClean: '삭제할 이전 버전이 없습니다: 설치된 버전(과 이 세션에서 실행 중인 버전)만 남아 있습니다.',
  },
  es: {
    behind: (l, h) => `task-progress: GitHub tiene ${l} y este equipo ${h}. Ejecute /task-progress update`,
    reload: (i, r) => `task-progress: ${i} está instalada, pero esta sesión sigue con ${r}. Ejecute /reload-plugins`,
    report: (r, i, l) => `Versiones de task-progress\n  en esta sesión: ${r}\n  instalada en este equipo: ${i}\n  última en GitHub: ${l}`,
    upToDate: 'Las tres coinciden: está al día.',
    unknown: 'desconocida',
    notInstalled: 'task-progress no está instalado desde un marketplace en este equipo (quizá se cargó con --plugin-dir), así que no hay nada que actualizar.',
    updated: v => `Instalada la ${v}. Ejecute /reload-plugins para pasar esta sesión a ella.`,
    already: v => `Este equipo ya tiene la última (${v}).`,
    failed: (s, w) => `La actualización falló en «${s}»: ${w}`,
    stillBehind: (i, l) => `Tras actualizar, este equipo sigue con ${i} y GitHub tiene ${l}. Ejecute claude plugin marketplace update y luego claude plugin update.`,
    cleaned: v => `Versiones antiguas eliminadas de este equipo: ${v.join(', ')}`,
    nothingToClean: 'No hay versiones antiguas que eliminar: solo queda la instalada (y la que usa esta sesión).',
  },
  de: {
    behind: (l, h) => `task-progress: GitHub hat ${l}, dieser Rechner ${h}. Führen Sie /task-progress update aus`,
    reload: (i, r) => `task-progress: ${i} ist installiert, diese Sitzung läuft aber noch mit ${r}. Führen Sie /reload-plugins aus`,
    report: (r, i, l) => `task-progress-Versionen\n  in dieser Sitzung: ${r}\n  auf diesem Rechner installiert: ${i}\n  neueste auf GitHub: ${l}`,
    upToDate: 'Alle drei stimmen überein: aktuell.',
    unknown: 'unbekannt',
    notInstalled: 'task-progress ist auf diesem Rechner nicht aus einem Marketplace installiert (vielleicht mit --plugin-dir geladen), es gibt also nichts zu aktualisieren.',
    updated: v => `${v} installiert. Führen Sie /reload-plugins aus, um diese Sitzung umzustellen.`,
    already: v => `Dieser Rechner hat bereits die neueste (${v}).`,
    failed: (s, w) => `Aktualisierung bei „${s}“ fehlgeschlagen: ${w}`,
    stillBehind: (i, l) => `Nach der Aktualisierung hat dieser Rechner noch ${i}, GitHub ${l}. Führen Sie claude plugin marketplace update und dann claude plugin update aus.`,
    cleaned: v => `Alte Versionen von diesem Rechner entfernt: ${v.join(', ')}`,
    nothingToClean: 'Keine alten Versionen zu entfernen: nur die installierte (und die dieser Sitzung) sind übrig.',
  },
  fr: {
    behind: (l, h) => `task-progress : GitHub a la ${l}, cet ordinateur la ${h}. Lancez /task-progress update`,
    reload: (i, r) => `task-progress : la ${i} est installée, mais cette session tourne encore en ${r}. Lancez /reload-plugins`,
    report: (r, i, l) => `Versions de task-progress\n  dans cette session : ${r}\n  installée sur cet ordinateur : ${i}\n  dernière sur GitHub : ${l}`,
    upToDate: 'Les trois concordent : à jour.',
    unknown: 'inconnue',
    notInstalled: 'task-progress n’est pas installé depuis un marketplace sur cet ordinateur (peut-être chargé avec --plugin-dir) : rien à mettre à jour.',
    updated: v => `${v} installée. Lancez /reload-plugins pour y passer cette session.`,
    already: v => `Cet ordinateur a déjà la dernière (${v}).`,
    failed: (s, w) => `La mise à jour a échoué à « ${s} » : ${w}`,
    stillBehind: (i, l) => `Après la mise à jour, cet ordinateur a encore la ${i} et GitHub la ${l}. Lancez claude plugin marketplace update puis claude plugin update.`,
    cleaned: v => `Anciennes versions supprimées de cet ordinateur : ${v.join(', ')}`,
    nothingToClean: 'Aucune ancienne version à supprimer : il ne reste que celle installée (et celle de cette session).',
  },
}
// 開 session 後等一下再查（不拖慢開場），之後每隔這麼久再查一次（長時間開著的 session 也會知道有新版）
const VERSION_FIRST_MS = 8_000
const VERSION_RECHECK_MS = 6 * 60 * 60 * 1000
// 跑 claude CLI 的時間上限：查版本要快；更新要 clone，給久一點
const CLI_LIST_MS = 60_000
const CLI_UPDATE_MS = 180_000

let updCache: Promise<UpdStrings> | undefined
function getU($: EngineInterface, pref: unknown): Promise<UpdStrings> {
  return (updCache ??= resolveLang($, pref).then(l => UPD[l]))
}

// 版本比大小：0.2.10 > 0.2.9（不能用字串比）
function cmpVer(a: string, b: string): number {
  const pa = a.split(/[.+-]/).map(n => parseInt(n, 10) || 0)
  const pb = b.split(/[.+-]/).map(n => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d !== 0) return d
  }
  return 0
}

// 跑 claude CLI 拿 JSON；跑不起來（例如桌面版找不到 claude）或不是 JSON 就回 null
async function claudeJson($: EngineInterface, args: string[]): Promise<unknown> {
  try {
    const r = await $.process.run(['claude', ...args], { timeoutMs: CLI_LIST_MS })
    return r.exitCode === 0 ? (JSON.parse(r.stdout) as unknown) : null
  } catch {
    return null
  }
}

// 正在跑的版本：讀這個模組所在資料夾的 plugin.json（更新會裝進新的版本資料夾，所以這就是載入中的那份）
async function runningVersion($: EngineInterface): Promise<string | null> {
  try {
    const j = JSON.parse(String(await $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`))) as { version?: unknown }
    return typeof j.version === 'string' ? j.version : null
  } catch {
    return null
  }
}

// GitHub 上的版本：用 API 讀預設分支的 plugin.json（raw.githubusercontent.com 有幾分鐘的快取，剛推的會讀到舊的）
async function latestVersion($: EngineInterface, repo: string): Promise<string | null> {
  try {
    const r = await $.http.fetch(`https://api.github.com/repos/${repo}/contents/.claude-plugin/plugin.json`, {
      headers: { Accept: 'application/vnd.github.raw', 'User-Agent': 'task-progress-plugin' },
      timeoutMs: 15_000,
    })
    if (!r.ok) return null
    const v = (JSON.parse(r.text) as { version?: unknown }).version
    return typeof v === 'string' ? v : null
  } catch {
    return null
  }
}

async function checkVersions($: EngineInterface): Promise<VersionInfo> {
  const running = await runningVersion($)
  const name = $.plugin.name
  type Row = { id?: unknown; version?: unknown; enabled?: unknown; name?: unknown; source?: unknown; repo?: unknown }
  const list = await claudeJson($, ['plugin', 'list', '--json'])
  const mine = (Array.isArray(list) ? (list as Row[]) : []).filter(p => typeof p.id === 'string' && p.id.startsWith(`${name}@`))
  // 同名外掛可能從兩個 marketplace 裝過（例如資料夾版和 GitHub 版）：以啟用中的為準
  const entry = mine.find(p => p.enabled === true) ?? mine[0]
  const id = typeof entry?.id === 'string' ? entry.id : null
  const installed = typeof entry?.version === 'string' ? entry.version : null
  let repo: string | null = null
  if (id !== null) {
    const mkts = await claudeJson($, ['plugin', 'marketplace', 'list', '--json'])
    const m = (Array.isArray(mkts) ? (mkts as Row[]) : []).find(x => x.name === id.slice(name.length + 1))
    if (m?.source === 'github' && typeof m.repo === 'string') repo = m.repo
  }
  const latest = repo !== null ? await latestVersion($, repo) : null
  return { running, installed, latest, id, repo }
}

// 該打什麼：GitHub 比這台新 → /task-progress update；這台裝的比正在跑的新 → /reload-plugins；都對得上 → null
function versionAdvice(v: VersionInfo, u: UpdStrings): string | null {
  const have = v.installed ?? v.running
  if (v.latest !== null && have !== null && cmpVer(v.latest, have) > 0) return u.behind(v.latest, have)
  if (v.installed !== null && v.running !== null && cmpVer(v.installed, v.running) > 0) return u.reload(v.installed, v.running)
  return null
}

// 查一次，把結果釘在提示列下方（對得上就拿掉）。失敗一律安靜：查版本不能弄壞面板
async function refreshVersionStatus($: EngineInterface, pref: unknown): Promise<VersionInfo | null> {
  try {
    const v = await checkVersions($)
    $.ui.status(versionAdvice(v, await getU($, pref)) ?? undefined)
    return v
  } catch {
    return null
  }
}

async function versionReport($: EngineInterface, pref: unknown): Promise<string> {
  const u = await getU($, pref)
  const v = (await refreshVersionStatus($, pref)) ?? { running: null, installed: null, latest: null, id: null, repo: null }
  const q = (x: string | null) => x ?? u.unknown
  return `${u.report(q(v.running), q(v.installed), q(v.latest))}\n${versionAdvice(v, u) ?? u.upToDate}`
}

// /task-progress update：先更新 marketplace（不然 plugin update 看的是舊的清單，會說已是最新），
// 再更新外掛，最後再查一次確認真的裝上了
async function runUpdate($: EngineInterface, pref: unknown, clean: boolean): Promise<string> {
  const text = await runUpdateSteps($, pref)
  if (!clean) return text
  // 更新完順手清掉舊版；這個 session 正在跑的那份留著，/reload-plugins 後的 session.start 會再清
  const removed = await cleanOldVersions($)
  return removed.length > 0 ? `${text}\n${(await getU($, pref)).cleaned(removed)}` : text
}

async function runUpdateSteps($: EngineInterface, pref: unknown): Promise<string> {
  const u = await getU($, pref)
  const before = await checkVersions($)
  if (before.id === null) return u.notInstalled
  const mkt = before.id.slice(before.id.indexOf('@') + 1)
  for (const argv of [
    ['plugin', 'marketplace', 'update', mkt],
    ['plugin', 'update', before.id],
  ]) {
    const step = `claude ${argv.join(' ')}`
    try {
      const r = await $.process.run(['claude', ...argv], { timeoutMs: CLI_UPDATE_MS })
      if (r.exitCode !== 0) return u.failed(step, (r.stderr || r.stdout).trim().split('\n').slice(-3).join(' ') || `exit ${r.exitCode}`)
    } catch (err) {
      return u.failed(step, err instanceof Error ? err.message : String(err))
    }
  }
  const after = (await refreshVersionStatus($, pref)) ?? before
  if (after.latest !== null && after.installed !== null && cmpVer(after.latest, after.installed) > 0) return u.stillBehind(after.installed, after.latest)
  const now = after.installed ?? u.unknown
  if (before.installed !== after.installed) return u.updated(now)
  const reload = versionAdvice(after, u)
  return reload !== null ? `${u.already(now)}\n${reload}` : u.already(now)
}

// ---------- 清掉舊版（2026-12-17 Elvis：「每做一次新的更新，就把舊版的快取跟舊版的檔案一起刪除，不然一直殘留在本機」）----------
// Claude Code 每次更新都裝進新的 cache/<marketplace>/<plugin>/<version>/，舊資料夾只標 .orphaned_at 留著；
// 換過 marketplace 的話，舊 marketplace 底下那份也留著。這裡刪掉這個外掛在 cache 裡的每個版本資料夾，除了：
//   - `claude plugin list` 列出的任何 installPath（任何外掛、任何 scope 正在用的）
//   - 這個 session 正在跑的那份（$.plugin.root）：還沒 /reload-plugins 的話，它的檔案還要用
// 任何一步讀不到（CLI 跑不起來、路徑不是 cache 的樣子）就什麼都不刪
type PluginRow = { id?: unknown; installPath?: unknown }

// 比對路徑用：統一斜線、去掉結尾斜線、不分大小寫（寧可多留，不會誤刪）
function samePathKey(p: string): string {
  return p.replace(/[\\/]+/g, '/').replace(/\/$/, '').toLowerCase()
}

// $.fs.remove 只刪一個名字或空資料夾：由下往上逐一刪。連結只刪連結本身，不跟進去
async function removeTree($: EngineInterface, path: string, sep: string): Promise<void> {
  for (const ent of await $.fs.list(path)) {
    const p = `${path}${sep}${ent.name}`
    if (ent.kind === 'dir' && !ent.isLink) await removeTree($, p, sep)
    else await $.fs.remove(p)
  }
  await $.fs.remove(path)
}

// 回傳刪掉的版本（別的 marketplace 的會附上名字，例如「0.2.28 (old-mkt)」）
async function cleanOldVersions($: EngineInterface): Promise<string[]> {
  const name = $.plugin.name
  const list = await claudeJson($, ['plugin', 'list', '--json'])
  if (!Array.isArray(list)) return []
  const rows = list as PluginRow[]
  const keep = new Set<string>([samePathKey($.plugin.root)])
  for (const r of rows) if (typeof r.installPath === 'string') keep.add(samePathKey(r.installPath))
  const mine = rows.find(r => typeof r.id === 'string' && r.id.startsWith(`${name}@`) && typeof r.installPath === 'string')
  if (mine === undefined) return []
  const installPath = mine.installPath as string
  const sep = installPath.includes('\\') ? '\\' : '/'
  // installPath 應是 …/cache/<marketplace>/<plugin>/<version>：不是這個樣子就不動
  const parts = installPath.replace(/[\\/]+$/, '').split(/[\\/]+/)
  if (parts.length < 5 || parts[parts.length - 2] !== name || parts[parts.length - 4]?.toLowerCase() !== 'cache') return []
  const cache = parts.slice(0, -3).join(sep)
  const ownMkt = parts[parts.length - 3]
  const removed: string[] = []
  let mkts: { name: string; kind: string; isLink: boolean }[]
  try {
    mkts = await $.fs.list(cache)
  } catch {
    return []
  }
  for (const mkt of mkts) {
    if (mkt.kind !== 'dir' || mkt.isLink) continue
    const mktDir = `${cache}${sep}${mkt.name}`
    const nameDir = `${mktDir}${sep}${name}`
    let vers: { name: string; kind: string; isLink: boolean }[]
    try {
      vers = await $.fs.list(nameDir)
    } catch {
      continue
    }
    let left = 0
    for (const ver of vers) {
      const p = `${nameDir}${sep}${ver.name}`
      if (ver.kind !== 'dir' || ver.isLink || keep.has(samePathKey(p))) {
        left++
        continue
      }
      try {
        await removeTree($, p, sep)
        removed.push(mkt.name === ownMkt ? ver.name : `${ver.name} (${mkt.name})`)
      } catch {
        left++
      }
    }
    // 整個舊 marketplace 底下都清空了，就把空資料夾也收掉
    if (left === 0) {
      try {
        await $.fs.remove(nameDir)
        if ((await $.fs.list(mktDir)).length === 0) await $.fs.remove(mktDir)
      } catch {
        // 留著空資料夾不礙事
      }
    }
  }
  return removed.sort((a, b) => cmpVer(a, b))
}

// 開 session／reload 後安靜地清一次；有刪東西才跳一則通知。失敗一律安靜
async function cleanQuietly($: EngineInterface, pref: unknown): Promise<void> {
  try {
    const removed = await cleanOldVersions($)
    if (removed.length > 0) $.ui.toast((await getU($, pref)).cleaned(removed))
  } catch {
    // 清不掉就下次再清
  }
}

export const register: Register = (on, options) => {
  stringsCache = undefined
  updCache = undefined
  endingClaims.clear()
  const style = readStyle(options)
  // 請 Claude 用 set_tasks 回報進度（桌面版另有內建的 update_plan，不指示的話它會優先用內建的）。
  // 系統提示改不了（使用者 plugin 的 prompt.compose 會被跳過），所以提醒只附在每個提問旁邊，見下面
  // 新的提問就是新的一件工作：清掉上一件留下的所有任務，不論有沒有做完（還需要的，Claude 會重新回報）
  on('prompt.submit', async ($, e, next) => {
    const kind = (e as { origin?: { kind?: string } }).origin?.kind
    if (kind === 'task-notification') {
      // 背景工作的完成通知不是新工作：不清任務，只把通知裡那個工作從等待清單拿掉
      const id = /<task-id>([^<]+)<\/task-id>/.exec(e.text)?.[1]?.trim()
      const st = /<status>([^<]+)<\/status>/.exec(e.text)?.[1]?.trim()
      if (id !== undefined && st !== 'running') await update($, bgAtom, prev => prev.filter(j => j.id !== id))
      return next(e)
    }
    if (kind === 'scheduled-trigger' || kind === 'peer' || kind === 'peer-send-message') return next(e)
    // 使用者開口了（不論是新提問還是回答進行中插進來的）：不再是「等待你回應」
    await update($, askAtom, () => null)
    // 回答進行中插進來的訊息（使用者排隊、中途送出）是同一件工作的補充，不是新工作：
    // 不清任務（不然面板會整個消失，直到下一次 set_tasks），也不再附提醒（模型已經在回報了）
    if ((await read($, turnAtom)) !== null) return next(e)
    await update($, tasksAtom, () => [])
    await update($, lastUpdateAtom, () => ({ at: null, tools: 0 }))
    // 在提問旁邊附一句固定提醒（只給模型看；不讀也不改使用者輸入的文字）。斜線指令、系統產生的提問不附。
    // 省 token 模式也附（沒有提醒，模型常常不回報，面板就空了）：只多一句「工具要先載入」
    if (e.command || e.isMeta) return next(e)
    const saver = (await $.store.get('tokenSaver')) === true
    return next({ ...e, context: [...(e.context ?? []), saver ? PROMPT.guide + PROMPT.guideSaver : PROMPT.guide] })
  })

  // 一輪處理的開始與結束（只看主對話，不看子代理）
  on('turn.start', async ($, e, next) => {
    if ((e as { agentId?: string }).agentId === undefined) {
      const at = await $.clock.now()
      await update($, turnAtom, () => at)
      await update($, toolCountAtom, () => 0)
      await update($, runningAtom, () => [])
      // Claude 又開始做事（例如背景工作回報後接著做）：先不算在等使用者，回答結束時再看一次
      await update($, askAtom, () => null)
      // 新的一輪：上一輪被擋的工具不算這一輪的（使用者多半已經回答「允許」或改了做法）
      await update($, blockedAtom, () => null)
    }
    return next(e)
  })
  on('turn.complete', async ($, e, next) => {
    if ((e as { agentId?: string }).agentId === undefined) {
      const turnStartedAt = await read($, turnAtom)
      await reconcileAgents($)
      await update($, turnAtom, () => null)
      // 回答以問句結尾＝在等使用者決定：面板改顯示「等待你回應」，不再像在跑
      const fin = e as { answer?: string; reason?: string; isAborted?: boolean }
      const answered = fin.isAborted !== true && (fin.reason === undefined || fin.reason === 'answer')
      const asked = answered && endsWithQuestion(fin.answer ?? '')
      const askAt = await $.clock.now()
      await update($, askAtom, () => (asked ? { kind: 'question' as const, at: askAt } : null))
      // 正常答完、不是問句，進行中那步卻其實沒做完（2026-12-17 Elvis：「明明在等我部署，卻顯示部署完成」，
      // push 被 auto mode 擋下、回覆也寫了「剩下 push 到 main，接著部署」，面板照樣打勾、寫全部完成）：
      // - 這步開始後有工具被擋下（權限規則、auto mode、hook 拒絕）→ blocked
      // - 回覆最後一段說這一步還沒做（剩下 push、還沒部署、not yet…）→ said
      // 兩種都不打勾、不寫全部完成，結束行也改成「沒做完」
      const all = await read($, tasksAtom)
      const blk = await read($, blockedAtom)
      const inProgress = all.filter(t => t.status === 'in_progress')
      const stepBlocked = blk !== null && inProgress.some(t => typeof t.startedAt !== 'number' || blk.at >= t.startedAt)
      const isBlocked = answered && !asked && stepBlocked
      // 回覆說還沒做的是哪幾步（進行中的、還沒開始的都看）：只留那幾步，其他照常打勾（見 leavesOpen）
      const saidOpen = new Set(
        answered && !asked ? all.filter(t => t.status !== 'completed' && leavesOpen(fin.answer ?? '', t.title)).map(t => t.title) : [],
      )
      // 沒有進行中的步驟但這輪有工具被擋、之後也沒有任何一步標完成：同樣不算做完
      const blockedAlone = answered && !asked && blk !== null && inProgress.length === 0 && !all.some(t => t.status === 'completed' && (t.doneAt ?? 0) >= blk.at)
      // Claude 已把所有任務標成完成＝它宣告整件工作做完了：不再等背景工作。
      // 背景代理的完成通知若在回答進行中送達，不會經過 prompt.submit，等待清單會漏清、跑馬燈就一直動
      if (all.length > 0 && all.every(t => t.status === 'completed')) await update($, bgAtom, () => [])
      // 還在等背景工作：任務其實沒做完，先不結算。
      // 只算「進行中那步開始之後才發出去」的背景工作：比這步還早的（前幾步留下的），完成通知可能早就漏掉
      // （回答進行中送達的通知不經過 prompt.submit），拿它們擋結算會變成死結——這步永遠停在進行中、
      // 「全部完成就清等待」也永遠等不到，面板一直計時到 BG_MAX_MS（2026-12-17：kb gate 0.5 秒做完，面板算了 9 分多）
      const cur = all.filter(t => t.status === 'in_progress' && typeof t.startedAt === 'number')
      const stepStart = cur.length > 0 ? Math.min(...cur.map(t => t.startedAt as number)) : null
      const live = await liveBg($)
      const blocking = live.filter(j => stepStart === null || j.since >= stepStart)
      // 記下這輪怎麼結束的，結束行據此上色（在等背景工作的提早 return 之前記，每輪都要有）。
      // 這件工作的背景 shell／代理還在跑就不是「完成」（2026-12-26 Elvis 截圖：45 張圖還在背景畫，
      // 結束行寫綠色「✔ 完成」，同一行後面又寫「1 shell still running」）。跟面板用同一份 blocking，兩邊不會各說各話；
      // 沒有任務的純對話只算這一輪發出去的：更早的對話留下的（例如 dev server）跟這則回覆無關。
      // 被擋下的排在前面（要使用者處理）；「回覆說還有剩」排在後面（剩的多半就是背景那份，它會自己接著做）
      const running = all.length > 0 ? blocking : blocking.filter(j => turnStartedAt !== null && j.since >= turnStartedAt)
      // 被擋之後 Claude 又發了背景工作、而且還在跑：它沒有停在被擋的地方（換了做法，或先做別的），背景跑完會自己接著做，
      // 這時寫「等你回覆」是錯的（前景 sleep 被 hook 擋下 → 改成背景等）。比被擋還早發出去的背景工作不算：
      // push 被擋時 dev server 還開著，Claude 是真的停下來了
      const movedOn = blk !== null && running.some(j => j.since > blk.at)
      const kind: TurnEnding['kind'] = asked
        ? 'ask'
        : !answered
          ? 'stopped'
          : (isBlocked || blockedAlone) && !movedOn
            ? 'unfinished'
            : running.length > 0
              ? 'background'
              : saidOpen.size > 0
                ? 'unfinished'
                : 'done'
      // 問句結尾、背景也還在跑：徽章兩件事都講（2026-12-31 Elvis 截圖：結束行只寫琥珀色「等待你回應」，
      // 面板下面卻有兩列背景工作在轉，「在等我什麼？真的在等我還是沒有在等我？」）。
      // 有任務時數面板會畫出來的那幾個（全部還在跑的），兩邊數字一樣；純對話照舊只算這一輪發出去的
      const beside = kind === 'ask' ? (all.length > 0 ? live : running).length : 0
      const durationMs = (e as { durationMs?: number }).durationMs
      if (typeof durationMs === 'number') {
        await update($, endingsAtom, prev => [
          ...prev.slice(-(MAX_ENDINGS - 1)),
          { seq: (prev[prev.length - 1]?.seq ?? 0) + 1, durationMs, kind, ...(kind === 'background' ? { what: bgNames(running) } : {}), ...(beside > 0 ? { bg: beside } : {}) },
        ])
      }
      if (blocking.length > 0) return next(e)
      // 回答結束時結算，模型就不用為了收尾單獨多花一個回合（提醒裡也這樣告訴它）：
      // 正常答完（reason 'answer'）：進行中的視為做完（補上完成時間）；
      // 被中斷、出錯、拒答：進行中的標「中斷」，不假裝完成；從沒開始的標「未結算」。
      // 正常答完、不是問句（不是在等使用者決定才繼續）：從沒開始的標「略過」——計畫中途改了、用不到，
      // 模型卻忘了把它拿掉；不標的話面板會一直寫「還有 n 項沒做完」（2026-12-17：已是最新版、不用更新，
      // 「拉最新版」「確認版本」兩步留在面板上）。問句結尾的留著，使用者回答後還要接著做
      // 問句結尾：進行中那步也留著（不補完成）。它多半正卡在等使用者回答（「要我提交並推上去嗎？」），
      // 標成完成會讓面板寫「全部完成 3/3」，旁邊卻掛著「等待你回應」，那步其實還沒做
      // （2026-12-17 Elvis 截圖：「跑測試、升版、提交」打勾了，提交根本還沒做）。等待時面板本來就不計時、不轉圈
      // 沒做完（被擋、回覆說還有剩）：進行中那步留在進行中、標「沒做完」；還沒開始的也不算「用不到」，標未結算
      // 問句結尾但問的是別的事（2026-12-23 Elvis 截圖：push 做完了，最後問的是 wt-4 那包要留還是丟，
      // 面板卻停在 0/1、0%）：這步照樣算做完，面板仍顯示「等待你回應」。只有這步被擋、或問句跟它有關才留著（見 questionHolds）
      const at = await $.clock.now()
      const answer = fin.answer ?? ''
      const holds = (t: ProgressTask): boolean =>
        (blk !== null && (typeof t.startedAt !== 'number' || blk.at >= t.startedAt)) || questionHolds(answer, t.title)
      await update($, tasksAtom, prev =>
        prev.map(t =>
          t.status === 'in_progress' && !answered
            ? { ...t, interrupted: true }
            : t.status === 'in_progress' && asked && holds(t)
            ? t
            : t.status === 'in_progress' && (isBlocked || saidOpen.has(t.title))
            ? { ...t, unfinished: isBlocked ? ('blocked' as const) : ('said' as const) }
            : t.status === 'in_progress'
            ? { ...t, status: 'completed' as const, doneAt: at, pct: undefined, done: undefined, total: undefined }
            : t.status === 'pending' && answered && !asked && !isBlocked && saidOpen.size === 0
              ? { ...t, status: 'completed' as const, skipped: true, startedAt: null, doneAt: null, unsettled: undefined }
              : t.status === 'pending'
                ? { ...t, unsettled: true }
                : t,
        ),
      )
      // 結算後全部完成：留下的舊背景工作不再等，跑馬燈停
      const after = await read($, tasksAtom)
      if (after.length > 0 && after.every(t => t.status === 'completed')) await update($, bgAtom, () => [])
    }
    return next(e)
  })

  // 工具被拒絕：權限規則或 PreToolUse 拒絕（tool.check）、auto mode 的分類器拒絕（tool.judge、classic.PermissionDenied）。
  // 只聽、不改結果；子代理的不算（主對話那步不一定因此沒做完）
  on('tool.check', async ($, e, next) => {
    const r = await next(e)
    if (e.agentId === undefined && r.decision === 'deny') await noteBlocked($, e.tool, e.tool_use_id, callTarget(inputOf(e)))
    return r
  })
  on('tool.judge', async ($, e, next) => {
    const r = await next(e)
    if (e.agentId === undefined && r.decision === 'deny') await noteBlocked($, e.tool, e.tool_use_id, callTarget(inputOf(e)))
    return r
  })
  on('classic.PermissionDenied', async ($, e, next) => {
    if (e.agent_id === undefined) await noteBlocked($, e.tool_name, e.tool_use_id, callTarget(inputOf({ input: (e as { tool_input?: unknown }).tool_input ?? {} })))
    return next(e)
  })

  // 跳出權限確認（或 MCP 要使用者填資料）：在等使用者按，不是在做事。那個工具結束時清掉（見 tool.call）
  on('classic.Notification', async ($, e, next) => {
    const type = (e as { notification_type?: string }).notification_type
    if (type === 'permission_prompt' || type === 'elicitation_dialog') {
      const at = await $.clock.now()
      await update($, askAtom, a => a ?? { kind: 'permission' as const, at })
    }
    return next(e)
  })

  // 內建的轉圈提示（Unfurling… (56s · 5.6k tokens)）：在後面接上真實的任務進度
  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    if (!style.spinner) return next(e)
    const tasks = await read($, tasksAtom)
    if (tasks.length === 0) return next(e)
    const real = countable(tasks)
    const doneN = real.filter(t => t.status === 'completed').length
    const cur = tasks.find(t => t.status === 'in_progress')
    const s = await getS($, options?.language)
    const progress = cur?.total !== undefined && cur.done !== undefined ? { done: cur.done, total: cur.total } : undefined
    return next({ ...e, props: { ...e.props, suffix: s.spinner(doneN, real.length, progress) } })
  })

  // 每輪結束那行（Baked for 3s · done 2:22 PM）：前面加一個有顏色的徽章，一眼看出這輪結束了、怎麼結束的。
  // 綠＝正常答完、琥珀＝問句結尾在等你回答、橘＝答完了但沒做完（工具被擋、回覆說還有剩）、
  // 藍＝答完了但背景工作還在跑（不用使用者做什麼，跑完會自己接著做）、紅＝被中斷或出錯。原本那行（next）原樣留著。
  // 只在終端機（桌面版等自己畫結尾）；整行只寫「Waiting for 2 background agents to finish」的那種（waitingFor）不加，它自己已經講了。
  // 「Baked for 7m 41s · 1 shell still running」這種不帶 waitingFor，要靠 turn.complete 記下的 background 判斷
  on('ui.render', { component: 'TurnDuration' }, async ($, e, next) => {
    if (!style.turnBadge || e.surface !== 'terminal' || e.props.waitingFor !== undefined) return next(e)
    const ending = claimEnding(e.requestId, e.props.durationMs, await read($, endingsAtom))
    if (ending === null) return next(e)
    const s = await getS($, options?.language)
    const th = THEMES[style.theme] ?? THEMES.default!
    const { Box, Text } = $.ui.resolve(e)
    const line = await next(e)
    const badge =
      ending.kind === 'done' ? (
        <Text backgroundColor={th.done} color="#1e40af" bold>{` ${s.turnDone} `}</Text>
      ) : ending.kind === 'ask' ? (
        <Text backgroundColor="#f59e0b" color="#1f2937" bold>{` ${s.waitingUser} `}</Text>
      ) : ending.kind === 'unfinished' ? (
        <Text backgroundColor="#f97316" color="#1f2937" bold>{` ${s.turnUnfinished} `}</Text>
      ) : ending.kind === 'background' ? (
        <Text backgroundColor="#2563eb" color="#ffffff" bold>{` ${halfPunct(s.turnBackground(ending.what ?? ''))} `}</Text>
      ) : (
        <Text backgroundColor="#ef4444" color="#ffffff" bold>{` ${s.turnStopped} `}</Text>
      )
    // 內建那行上面自帶一行空白（top margin）：靠上對齊時徽章會落在那行空白上、自己佔一行，
    // 原本的字被擠到下一行還縮排（2026-12-17 Elvis 截圖）。靠下對齊，徽章就跟「Worked for 22s」同一行
    // 徽章和後面那格空白不准被壓窄：內建那行佔整列寬，三樣加起來超出列寬，橫列會照原寬度的比例壓窄每一樣。
    // 「⏸ 等待你回應」14 格被壓成 13 格，尾端那格空白折到第二行，變成第二行開頭一小塊琥珀色，
    // 徽章自己留在空白那行（2026-12-23 Elvis 截圖）；「✔ 完成」只有 7 格，壓不到 1 格，所以之前沒事
    // 問句結尾、背景也還在跑：琥珀色那塊後面再接一塊藍色的「背景還有 2 個在跑」。琥珀＝要你回答，藍＝不用你做什麼
    const also =
      ending.kind === 'ask' && ending.bg !== undefined ? (
        <Box flexShrink={0}>
          <Text backgroundColor="#2563eb" color="#ffffff" bold>{` ${s.alsoBackground(ending.bg)} `}</Text>
        </Box>
      ) : null
    return (
      <Box flexDirection="row" alignItems="flex-end">
        <Box flexShrink={0}>{badge}</Box>
        {also}
        <Box flexShrink={0}>
          <Text> </Text>
        </Box>
        {line}
      </Box>
    )
  })

  // 背景代理交回報告＝做完了，當下就把那一列拿掉。不能靠完成通知：代理在回答進行中做完時，進來的是它的回報，
  // origin 是 'peer'（跟別的對話傳來的訊息一樣），不是 'task-notification'，面板就一直轉
  // （2027-01-02 Elvis 截圖：驗收早就回報完了，面板還列著三個在跑，「你又說你做完了，到底還要再等什麼？」）。
  // parentAgentId 有值的是子代理自己發的代理，本來就沒記。只聽、不改報告
  on('agent.report', async ($, e, next) => {
    if (e.parentAgentId === undefined) await update($, bgAtom, prev => (prev.some(j => j.id === e.agentId) ? prev.filter(j => j.id !== e.agentId) : prev))
    return next(e)
  })

  // 面板收起來時（見 collapsedAtom）：在輸入框下方的狀態列最上面加一行黃色摘要，
  // 「▸ 任務進度 2/5  40%  ┄┄━━━━┄┄  ● 目前的任務 · 已 1m20s」。回答進行中（或在等背景工作）時那段亮塊左右來回移動，
  // 看得出還在跑、不是當機；在等使用者時改成琥珀色「等待你回應」、不動也不計時；答完了寫全部完成或還有幾項沒做完。
  // 使用者自己的狀態列（statusLine 指令的輸出）原樣留在下面。面板沒收起來、或面板本來就不畫（沒任務也沒在做事）時不加
  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    if (!style.collapsedLine || e.props.maxRows < 1) return next(e)
    // 先讀 atom（訂閱：收合／展開時重畫）；這份模組畫過面板的話以它看到的為準
    const stored = await read($, collapsedAtom)
    if (!(bandCollapsed ?? stored)) return next(e)
    const tasks = await read($, tasksAtom)
    const startedAt = style.working ? await read($, turnAtom) : null
    const now = await $.clock.now()
    const bg = style.working ? (await read($, bgAtom)).filter(j => now - j.since < BG_MAX_MS) : []
    const allCompleted = tasks.length > 0 && tasks.every(t => t.status === 'completed')
    const waiting = startedAt === null && bg.length > 0 && !allCompleted
    const since = startedAt ?? (waiting ? Math.min(...bg.map(j => j.since)) : null)
    const ask = await read($, askAtom)
    // 和面板同一個條件：面板不畫的時候，引擎那行「plugin panel hidden」也不會出現
    if (tasks.length === 0 && since === null && ask === null) return next(e)

    const s = await getS($, options?.language)
    const th = THEMES[style.theme] ?? THEMES.default!
    const ic = ICONS[style.icons] ?? ICONS.symbols!
    const { Box, Text } = $.ui.resolve(e)
    const real = countable(tasks)
    const doneN = real.filter(t => t.status === 'completed').length
    const total = tasks.length === 0 ? 0 : real.length === 0 ? 100 : real.reduce((sum, t) => sum + eff(t), 0) / real.length
    const head = tasks.length === 0 ? '▸' : `▸ ${s.panelTitle(doneN, real.length)}  ${Math.round(total)}%`
    // 在動：回答進行中或在等背景工作，而且不是停下來等使用者。只有這時才讀 tick（訂閱＝每 120ms 重畫一次）
    // 問句結尾、背景也還在跑：不動（輪到使用者），琥珀色徽章後面寫背景還有幾個在跑。
    // 0.2.39 以前這時只畫來回移動的亮塊和背景工作的名字，完全沒寫在等使用者
    const moving = since !== null && ask === null
    const settled = startedAt === null && !waiting
    const tick = moving ? await read($, tickAtom) : 0
    // 和面板「處理中」列同一段亮塊：4 格寬，在 BAR_W 格裡來回
    const seg = 4
    const span = BAR_W - seg
    const k = tick % (span * 2)
    const pos = k <= span ? k : span * 2 - k
    const body = moving ? (
      <Box width={BAR_W} flexShrink={0}>
        <Text color={th.pending}>{'┄'.repeat(pos)}</Text>
        <Text color={COLLAPSED_COLOR} bold>{'━'.repeat(seg)}</Text>
        <Text color={th.pending}>{'┄'.repeat(span - pos)}</Text>
      </Box>
    ) : ask !== null ? (
      <Box flexShrink={0}>
        <Text backgroundColor="#f59e0b" color="#1f2937" bold>{` ${s.waitingUser} `}</Text>
      </Box>
    ) : null
    const cur = tasks.find(t => t.status === 'in_progress')
    const what = waiting
      ? `${halfPunct(bgTitle(bg, s))}${bg[0]?.total !== undefined ? ` ${bg[0].done}/${bg[0].total}` : ''}`
      : cur
        ? `${ic.in_progress} ${halfPunct(cur.title)}`.trim()
        : s.working
    const tail = moving
      ? `${what} · ${s.elapsed(fmt(Math.max(0, now - (since ?? now))))}`
      : ask !== null
        ? waiting
          ? s.alsoBackground(bg.length)
          : ''
        : settled && allCompleted
          ? `✔ ${s.allDone}`
          : settled && tasks.length > 0
            ? s.notFinished(real.length - doneN)
            : ''
    const rest = await next(e)
    return (
      <Box flexDirection="column">
        <Box flexDirection="row" gap={1}>
          <Box flexShrink={0}>
            <Text color={COLLAPSED_COLOR} bold>{head}</Text>
          </Box>
          {body}
          {tail !== '' ? <Text color={COLLAPSED_COLOR} wrap="truncate-end">{tail}</Text> : null}
        </Box>
        {rest}
      </Box>
    )
  })

  // /task-progress demo：填入範例任務；/task-progress clear：清空
  on('session.start', async ($, e, next) => {
    $.clock.every(TICK_MS, () => {
      void Promise.all([read($, turnAtom), read($, bgAtom)]).then(([t, bg]) => {
        if (t !== null || bg.length > 0) void update($, tickAtom, n => n + 1)
      })
    })
    // 背景 shell 做到哪：看它的輸出檔（沒有背景工作時什麼都不讀）
    if (style.backgroundOutput) $.clock.every(BG_POLL_MS, () => void pollBg($))
    // 省 token 模式（存在 $.store，換 session 也保留）：開啟時工具定義不再附在每次請求裡
    const saver = (await $.store.get('tokenSaver')) === true
    await $.tool.register(toolSpec(saver))
    await $.command.register({
      name: 'task-progress',
      description: (await getS($, options?.language)).commandDesc,
    })
    // 版本檢查：開場等一下再查，之後每 6 小時查一次；結果釘在提示列下方（見 refreshVersionStatus）
    // 清舊版：同一個時間點做（自動更新、/reload-plugins 後都會經過這裡），每 6 小時也順手清一次
    const housekeeping = async () => {
      if (style.updateCheck) await refreshVersionStatus($, options?.language)
      if (style.cleanOld) await cleanQuietly($, options?.language)
    }
    if (style.updateCheck || style.cleanOld) {
      $.clock.after(VERSION_FIRST_MS, () => void housekeeping())
      $.clock.every(VERSION_RECHECK_MS, () => void housekeeping())
    }
    return next(e)
  })

  on('command.run', { command: 'task-progress' }, async ($, e) => {
    const arg = String(e.args ?? '').trim()
    const s = await getS($, options?.language)
    if (arg === 'clear') {
      await update($, tasksAtom, () => [])
      return { text: s.cleared }
    }
    if (arg === 'list') {
      // 完整清單印在對話裡：不受面板高度與 MAX_ROWS 限制
      const tasks = await read($, tasksAtom)
      if (tasks.length === 0) return { text: s.noTasks }
      const now = await $.clock.now()
      const ic = ICONS[style.icons === 'none' ? 'symbols' : style.icons] ?? ICONS.symbols!
      const real = countable(tasks)
      const pct = real.length === 0 ? 100 : Math.round(real.reduce((sum, t) => sum + eff(t), 0) / real.length)
      const doneN = real.filter(t => t.status === 'completed').length
      const asking = (await read($, askAtom)) !== null
      const lines = tasks.map(t => {
        const time = rowTime(t, now, s, 0, asking)
        const p = t.skipped || (t.status === 'in_progress' && t.pct === undefined) ? '—' : `${eff(t)}%`
        return `${t.skipped ? SKIP_ICON : ic[t.status]} ${t.title}  ${p}${time ? `  ${time}` : ''}`
      })
      // 回答已結束、還在等的背景工作（和面板同一個條件）
      const bg = (await read($, turnAtom)) === null && doneN < real.length ? await liveBg($) : []
      const bgLines = bg.map(j => `◐ ${bgTitle([j], s)}  ${j.pct === undefined ? '—' : `${j.pct}%`}  ${bgTime(j, now, s)}`)
      return { text: [`${s.panelTitle(doneN, real.length)}  ${pct}%${asking ? `  ${s.waitingUser}` : ''}`, ...lines, ...bgLines].join('\n') }
    }
    // 三個版本（正在跑、這台裝的、GitHub 上的）並說該打什麼；update 替你更新到 GitHub 上的版本
    if (arg === 'version') return { text: await versionReport($, options?.language) }
    if (arg === 'update') return { text: await runUpdate($, options?.language, style.cleanOld) }
    // 手動清：不看 cleanOld 選項
    if (arg === 'clean') {
      const removed = await cleanOldVersions($)
      const u = await getU($, options?.language)
      return { text: removed.length > 0 ? u.cleaned(removed) : u.nothingToClean }
    }
    if (arg === 'saver status') {
      return { text: s.saverStatus((await $.store.get('tokenSaver')) === true) }
    }
    if (arg === 'saver' || arg === 'saver on' || arg === 'saver off') {
      const wasOn = (await $.store.get('tokenSaver')) === true
      const isOn = arg === 'saver on' ? true : arg === 'saver off' ? false : !wasOn
      await $.store.set('tokenSaver', isOn)
      await $.tool.register(toolSpec(isOn))
      return { text: isOn ? s.saverOn : s.saverOff }
    }
    const now = await $.clock.now()
    const min = 60000
    const [t1, t2, t3, t4] = s.demoTitles
    const demo: ProgressTask[] = [
      { title: t1, status: 'completed', startedAt: now - 6 * min, doneAt: now - 4 * min },
      { title: t2, status: 'completed', startedAt: now - 4 * min, doneAt: now - 1 * min },
      { title: t3, status: 'in_progress', startedAt: now - 1 * min, doneAt: null, pct: 50, done: 1, total: 2 },
      { title: t4, status: 'pending', startedAt: null, doneAt: null },
    ]
    await update($, tasksAtom, () => demo)
    return { text: s.demoLoaded }
  })

  // 每次待辦清單更新時，記錄各任務的開始／完成時間
  on('tool.call', { tool: 'TodoWrite' }, async ($, e, next) => {
    const now = await $.clock.now()
    await update($, tasksAtom, prev =>
      e.todos.map(t => {
        const old = prev.find(p => p.title === t.content)
        return {
          title: t.content,
          status: t.status,
          startedAt: t.status === 'pending' ? null : (old?.startedAt ?? now),
          doneAt: t.status === 'completed' ? (old?.doneAt ?? now) : null,
        }
      }),
    )
    return next(e)
  })

  // 同一個 mod 不能註冊兩個沒帶 matcher 的 on('tool.call')，所以計數也併在這裡
  on('tool.call', async ($, e, next) => {
    const isSet = (e.tool as string) === 'mcp__task-progress__set_tasks'
    const main = e.agentId === undefined
    // 強制回報：這一輪還沒列任務就用工具 → 擋下（被擋的不算工具次數）
    if (!isSet && main && style.enforce && !ENFORCE_EXEMPT.includes(String(e.tool))) {
      const turn = await read($, turnAtom)
      if (turn !== null && (await read($, tasksAtom)).length === 0) {
        if (enforceTurn !== turn) {
          enforceTurn = turn
          enforceDenies = 0
        }
        if (enforceDenies < MAX_ENFORCE_DENIES) {
          enforceDenies++
          return { deny: PROMPT.denyNoTasks((await $.store.get('tokenSaver')) === true) }
        }
      }
    }
    if (!isSet) {
      await update($, toolCountAtom, n => n + 1)
      if (main) await update($, lastUpdateAtom, u => ({ ...u, tools: u.tools + 1 }))
    }
    // 主對話正在跑的工具記下開始時間，跑完拿掉（工作列顯示「正在跑 Bash 2m10s」）
    const run = async (ev: typeof e) => {
      if (isSet || !main) return next(ev)
      const id = ++runSeq
      const since = await $.clock.now()
      await update($, runningAtom, prev => [...prev, { id, tool: String(e.tool), since }])
      // 選擇題、計畫核准：工具開著的這段時間是在等使用者，不是在做事
      if (ASK_TOOLS.includes(String(e.tool))) await update($, askAtom, () => ({ kind: 'tool' as const, at: since }))
      let ran: Awaited<ReturnType<typeof next>>
      try {
        ran = await next(ev)
      } finally {
        await update($, runningAtom, prev => prev.filter(r => r.id !== id))
        // 工具結束＝使用者已經回答（或權限已經按了）
        await update($, askAtom, a => (a !== null && a.kind !== 'question' ? null : a))
      }
      // 被底下拒絕（別的外掛、權限）：記下來，結算時這步不打勾。
      // 同一個呼叫後來跑成功（例如使用者按了允許後重試）：不算被擋。
      // 同一個動作重做一次、這次放行了，也不算（2026-12-31 Elvis 截圖：專案的 PreToolUse hook 擋下 Bash 和 Edit，
      // 照它說的先讀手冊再做就過了，重做的是新的 tool_use_id，整輪卻都算被擋，結束行寫「沒做完，等你回覆」）。見 redone
      const useId = (e as { tool_use_id?: string }).tool_use_id
      const target = callTarget(inputOf(e))
      if (ran.deny !== undefined) await noteBlocked($, String(e.tool), useId, target)
      else {
        const ok = ran.isError !== true
        await update($, blockedAtom, b =>
          b !== null && ((ok && useId !== undefined && b.id === useId) || redone(b, { tool: String(e.tool), id: useId, target, since, ok })) ? null : b,
        )
      }
      // 太久沒回報：面板會停在同一格，看起來像當掉。在這個工具結果後面提醒模型一次（每段空檔只提醒一次）
      if (ran.deny !== undefined || ran.isError === true) return ran
      const lu = await read($, lastUpdateAtom)
      const cur = (await read($, tasksAtom)).find(t => t.status === 'in_progress')
      if (cur === undefined || lu.at === null || lu.nudged === true) return ran
      const at = await $.clock.now()
      if (!(lu.tools >= NUDGE_TOOLS || (at - lu.at >= NUDGE_MS && lu.tools >= NUDGE_MIN_TOOLS))) return ran
      await update($, lastUpdateAtom, u => ({ ...u, nudged: true }))
      const shown = cur.total !== undefined && cur.done !== undefined ? `${cur.done}/${cur.total}` : `${cur.pct ?? 0}%`
      const note = PROMPT.nudge(cur.title, lu.tools, fmt(at - lu.at), shown)
      return { ...ran, context: [...(ran.context ?? []), note] }
    }
    // 背景工作：主對話的背景 shell／背景代理記下來；TaskStop 停掉的拿掉
    // PowerShell（Windows）的背景指令跟 Bash 一樣回 backgroundTaskId，漏記的話面板不會等它、結束行會寫完成
    if (main && (e.tool === 'Bash' || e.tool === 'PowerShell' || e.tool === 'Agent' || e.tool === 'TaskStop')) {
      const ran = await run(e)
      if (ran.deny !== undefined || ran.isError === true) return ran
      const r = ran.result as { backgroundTaskId?: string; backgroundOutputPath?: string; status?: string; agentId?: string }
      const at = await $.clock.now()
      // 它在做什麼（說明文字，沒寫就用指令第一行）、屬於哪一步：面板和徽章照這個寫，不再只寫「1 個 shell」
      const about = async (): Promise<Pick<BackgroundJob, 'label' | 'step'>> => {
        const label = bgLabel(e as { description?: unknown; command?: unknown })
        const step = (await read($, tasksAtom)).find(t => t.status === 'in_progress')?.title
        return { ...(label !== '' ? { label } : {}), ...(step !== undefined ? { step } : {}) }
      }
      if ((e.tool === 'Bash' || e.tool === 'PowerShell') && typeof r.backgroundTaskId === 'string') {
        const id = r.backgroundTaskId
        // backgroundOutput 關掉時不記路徑，也就不會去讀
        const out = style.backgroundOutput && typeof r.backgroundOutputPath === 'string' ? r.backgroundOutputPath : undefined
        const info = await about()
        await update($, bgAtom, prev => [...prev.filter(j => j.id !== id), { id, kind: 'shell' as const, since: at, ...info, ...(out !== undefined ? { out } : {}) }])
      } else if (e.tool === 'Agent' && r.status === 'async_launched' && typeof r.agentId === 'string') {
        const id = r.agentId
        const info = await about()
        await update($, bgAtom, prev => [...prev.filter(j => j.id !== id), { id, kind: 'agent' as const, since: at, ...info }])
      } else if (e.tool === 'TaskStop') {
        const id = e.task_id ?? e.shell_id
        await update($, bgAtom, prev => prev.filter(j => j.id !== id))
      }
      return ran
    }
    if ((e.tool as string) === 'mcp__ccd_turn__update_plan') {
      const ran = await run(e)
      if (ran.deny !== undefined || ran.isError === true) return ran
      const plan = e as unknown as { items?: { content?: string; status?: string }[] }
      const items = (plan.items ?? []).filter(i => typeof i.content === 'string' && i.content !== '')
      const at = await $.clock.now()
      await update($, tasksAtom, prev =>
        items.map(i => {
          const status: ProgressTask['status'] =
            i.status === 'completed' || i.status === 'in_progress' ? i.status : 'pending'
          const old = prev.find(p => p.title === i.content)
          // update_plan 沒有 done/total，進行中的任務不會有真實百分比
          return {
            title: i.content ?? '',
            status,
            startedAt: status === 'pending' ? null : (old?.startedAt ?? at),
            doneAt: status === 'completed' ? (old?.doneAt ?? at) : null,
          }
        }),
      )
      return ran
    }
    if (!isSet) return run(e)
    const input = e as unknown as {
      tasks?: { title: string; status: ProgressTask['status']; total?: number; done?: number }[]
      reset?: boolean
    }
    const list = input.tasks ?? []
    const bad = list.find(
      t => t.status === 'in_progress' && !(typeof t.total === 'number' && t.total >= 1 && typeof t.done === 'number' && t.done >= 0 && t.done <= t.total),
    )
    if (bad) {
      return { deny: PROMPT.denyInProgress(bad.title) }
    }
    const now = await $.clock.now()
    // 這次呼叫裡剛變成完成的任務與耗時，附在工具結果後面
    const finished: { title: string; ms: number }[] = []
    // 沒有自己計時的任務（和別的任務同一次完成）：面板寫「和上一項一起完成」，不顯示假的 0s
    const lumped: string[] = []
    const turnStart = (await read($, turnAtom)) ?? now
    const lastUpd = await read($, lastUpdateAtom)
    await update($, tasksAtom, prev => {
      finished.length = 0
      lumped.length = 0
      const out: ProgressTask[] = input.reset ? [] : [...prev]
      for (const t of list) {
        const idx = out.findIndex(p => p.title === t.title)
        let old = idx >= 0 ? out[idx] : undefined
        // 沒經過「進行中」就直接完成：開始時間補成上一個完成任務的完成時間（沒有就用本輪開始）
        let isLumped = false
        if (t.status === 'completed' && !old?.startedAt) {
          const prevDone = out.reduce((m, p) => (p.doneAt !== null && p.title !== t.title ? Math.max(m, p.doneAt) : m), 0)
          const start = Math.min(prevDone > 0 ? prevDone : turnStart, now)
          // 補出來的開始時間就是現在（同一次回報裡前一項剛完成）：這一項其實沒有計時
          isLumped = old?.status !== 'completed' && now - start < 1000
          old = { title: t.title, status: old?.status ?? 'pending', startedAt: start, doneAt: null }
        }
        if (isLumped) {
          lumped.push(t.title)
        } else if (t.status === 'completed' && old && old.status !== 'completed' && old.startedAt) {
          finished.push({ title: t.title, ms: now - old.startedAt })
        }
        const counted = t.status === 'in_progress' && typeof t.total === 'number' && typeof t.done === 'number'
        const pct = counted ? Math.min(99, Math.round(((t.done ?? 0) / (t.total ?? 1)) * 100)) : undefined
        const keepLumped = t.status === 'completed' && (isLumped || (old?.lumped === true && old.status === 'completed'))
        const item: ProgressTask = {
          title: t.title,
          status: t.status,
          startedAt: t.status === 'pending' || keepLumped ? null : (old?.startedAt ?? now),
          doneAt: t.status === 'completed' ? (old?.doneAt ?? now) : null,
          ...(pct === undefined ? {} : { pct, done: t.done, total: t.total }),
          ...(keepLumped ? { lumped: true } : {}),
        }
        if (idx >= 0) out[idx] = item
        else out.push(item)
      }
      return out
    })
    await update($, lastUpdateAtom, () => ({ at: now, tools: 0 }))
    const s = await getS($, options?.language)
    let text = s.updated(list.length) + (finished.length ? s.finished(finished.map(f => ({ title: f.title, took: fmt(f.ms) }))) : '')
    if (lumped.length) text += PROMPT.lumpWarn(lumped)
    // 上次回報到現在很久又跑過工具：那段時間全算在剛完成的第一項，提醒模型是不是漏報了
    if (finished.length && lastUpd.at !== null && lastUpd.tools > 0 && now - lastUpd.at > GAP_WARN_MS) {
      text += PROMPT.gapWarn(finished[0]!.title, fmt(now - lastUpd.at), lastUpd.tools)
    }
    return { result: text, text }
  })

  // 新版的任務工具：TaskCreate 建立、TaskUpdate 改狀態
  on('tool.call', { tool: 'TaskCreate' }, async ($, e, next) => {
    const ran = await next(e)
    if (ran.deny !== undefined || ran.isError === true) return ran
    const id = ran.result.task.id
    const created: ProgressTask = { id, title: e.subject, status: 'pending', startedAt: null, doneAt: null }
    await update($, tasksAtom, prev => [...prev, created])
    return ran
  })

  on('tool.call', { tool: 'TaskUpdate' }, async ($, e, next) => {
    const ran = await next(e)
    if (ran.deny !== undefined || ran.isError === true) return ran
    const now = await $.clock.now()
    await update($, tasksAtom, prev =>
      prev.flatMap(t => {
        if (t.id !== e.taskId) return [t]
        if (e.status === 'deleted') return []
        const status = e.status ?? t.status
        return [
          {
            ...t,
            title: e.subject ?? t.title,
            status,
            startedAt: status === 'pending' ? null : (t.startedAt ?? now),
            doneAt: status === 'completed' ? (t.doneAt ?? now) : null,
          },
        ]
      }),
    )
    return ran
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    // 記下面板有沒有被收起來，給狀態列那行黃色摘要用（見 collapsedAtom）。寫不進去就算了：面板照畫
    const isCollapsed = e.props.isCollapsed === true
    if (bandCollapsed !== isCollapsed) {
      bandCollapsed = isCollapsed
      void update($, collapsedAtom, () => isCollapsed).catch(() => {})
    }
    const tasks = await read($, tasksAtom)
    const startedAt = style.working ? await read($, turnAtom) : null
    const tick = await read($, tickAtom)
    const toolN = await read($, toolCountAtom)
    const now0 = await $.clock.now()
    // 跑超過 RUNNING_SHOW_MS 的工具：挑最早開始的那個顯示在工作列（MCP 工具只留最後一段名字）
    const longRun = (await read($, runningAtom)).filter(r => now0 - r.since >= RUNNING_SHOW_MS).sort((a, b) => a.since - b.since)[0]
    const runTxt = longRun ? ` · ${(await getS($, options?.language)).running(longRun.tool.split('__').pop() ?? longRun.tool, fmt(now0 - longRun.since))}` : ''
    const bg = style.working ? (await read($, bgAtom)).filter(j => now0 - j.since < BG_MAX_MS) : []
    // 回答結束但還在等背景工作：照樣顯示跑馬燈，秒數從最早的背景工作開始算
    const allCompleted = tasks.length > 0 && tasks.every(t => t.status === 'completed')
    // 任務全部完成時不顯示等待（保險：就算等待清單沒清掉，跑馬燈也不會在做完後繼續動）
    const waiting = startedAt === null && bg.length > 0 && !allCompleted
    const since = startedAt ?? (waiting ? Math.min(...bg.map(j => j.since)) : null)
    // 在等使用者（問句結尾、選擇題、權限確認）：停表、不轉圈，改顯示「等待你回應」
    const ask = await read($, askAtom)
    // 沒有任務、也沒在做事時不畫面板；但在等使用者回答時要畫（沒用工具、只以問句結尾的回覆也一樣，2026-12-17）
    if (e.props.hasSurvey || (tasks.length === 0 && since === null && ask === null)) return next(e)

    const now = await $.clock.now()
    const s = await getS($, options?.language)
    // 上次 set_tasks 之後主對話跑過的工具數（回答進行中才顯示在進行中那列）
    const sinceTools = startedAt !== null ? (await read($, lastUpdateAtom)).tools : 0
    const { Box, Text } = $.ui.resolve(e)
    // 桌面版／編輯器才有 Svg；終端機退回字元樣式
    const ui = $.ui.resolve(e) as unknown as { Svg?: ElementConstructor<SvgProps> }
    const Svg = e.surface === 'desktop' || e.surface === 'vscode' ? ui.Svg : undefined
    const th = THEMES[style.theme] ?? THEMES.default!
    const ic = ICONS[style.icons] ?? ICONS.symbols!
    const iconW = style.icons === 'none' ? 0 : 3
    // 桌面版／VS Code 擴充的進度條是像素寬的 SVG：名稱欄和進度條一起照面板寬度分配（見 svgLayout）；終端機照舊
    const lay = Svg ? svgLayout(e.props.bodyColumns, iconW) : null
    const nameW = lay ? lay.nameW : Math.max(10, Math.min(30, e.props.bodyColumns - BAR_W - 28))
    const barPx = lay ? lay.barPx : SVG_BAR_MAX
    // 橫列各欄之間空 1 格。桌面版／VS Code 擴充的橫列預設「放不下就換行」，而且 gap 同時是行距（一整行高）：
    // 2026-12-23 Elvis 截圖（VS Code 擴充）每個任務的時間被擠到下一行、中間再空一行，一個任務佔掉三行的高度。
    // 任務列不換行（尾端文字放不下時以「…」收尾，和終端機一樣）、行距 0、文字和進度條垂直置中；終端機的樹不變
    const rowP = Svg ? ({ columnGap: 1, rowGap: 0, flexWrap: 'nowrap', alignItems: 'center' } as const) : ({ gap: 1 } as const)
    // 單列版面（compact、header）：放不下時仍然換行，但換行後不留空白行
    const lineP = Svg ? ({ columnGap: 1, rowGap: 0, alignItems: 'center' } as const) : ({ gap: 1 } as const)
    // 略過的步驟（用不到）不算進百分比和完成數
    const real = countable(tasks)
    const total = tasks.length === 0 ? 0 : real.length === 0 ? 100 : real.reduce((s, t) => s + eff(t), 0) / real.length
    const doneN = real.filter(t => t.status === 'completed').length
    const color = (st: Status) => (st === 'completed' ? th.done : st === 'in_progress' ? th.active : th.pending)

    // 進度條：每欄固定寬度，桌面版（比例字型）也會對齊
    // auto：桌面版用 candy，終端機用 solid
    const chosen = style.bar === 'auto' ? (Svg ? 'candy' : 'solid') : style.bar
    // 終端機的任務名稱：全形冒號等標點換成半形加空格（一樣佔 2 格）。
    // 2026-12-19 Elvis 截圖：「右下角改成「出發」：滑到港口…」那列，「：」之後的字和整條進度條往左偏 1 格。
    // Claude Code 和 xterm.js 都把「：」算 2 格，但 VS Code 終端機關掉 GPU 加速時用 DOM 畫，照字型的實際寬度排，
    // UI 字型（微軟正黑體 UI 等）把「：；」壓成半形寬，於是那一列後面全部錯位。桌面版畫 SVG 條、比例字型，不用換
    const cellSafe = (t: string) => (Svg ? t : halfPunct(t))
    const barBoxW = (FALLBACK[chosen] ?? chosen) === 'solid' ? BAR_W : BAR_W + 2
    const bar =(pct: number, c: string, st: Status = 'in_progress') => {
      // 桌面版一律畫 SVG：比例字型下字元寬度不固定，字元進度條會超出欄寬、蓋到旁邊的百分比
      if (Svg) {
        const d = svgBar(SVG_KINDS.includes(chosen) ? chosen : 'flat', pct, c, st, style.track === 'dashed', barPx)
        return <Box flexShrink={0}><Svg source={d.source} alt={`${pct}%`} width={d.w} height={d.h} /></Box>
      }
      const kind = FALLBACK[chosen] ?? chosen
      const filled = Math.round((pct / 100) * BAR_W)
      if (kind === 'solid') {
        return (
          <Box width={BAR_W} flexShrink={0}>
            {filled > 0 ? <Text backgroundColor={c}>{' '.repeat(filled)}</Text> : null}
            {filled < BAR_W ? (
              style.track === 'dashed' ? (
                <Text color={th.pending}>{'┄'.repeat(BAR_W - filled)}</Text>
              ) : (
                <Text backgroundColor={th.track} color={th.pending}>{'╱'.repeat(BAR_W - filled)}</Text>
              )
            ) : null}
          </Box>
        )
      }
      const g = GLYPHS[kind] ?? GLYPHS.blocks!
      const off = kind === 'ascii' ? g.off : style.track === 'dashed' ? '┄' : '╱'
      const offBg = kind === 'ascii' || style.track === 'dashed' ? undefined : th.track
      return (
        <Box width={BAR_W + 2} flexShrink={0}>
          <Text color={c}>{`${g.l}${g.on.repeat(filled)}`}</Text>
          <Text color={th.pending} backgroundColor={offBg}>{`${off.repeat(BAR_W - filled)}${g.r}`}</Text>
        </Box>
      )
    }

    const header = `${s.panelTitle(doneN, real.length)}  ${Math.round(total)}%`
    const elapsed = since === null ? 0 : Math.max(0, Math.floor((now - since) / 1000))
    // 不確定總量的進度，不給百分比：只畫一段來回移動的亮塊，旁邊是真實經過的秒數
    const sweep = () => {
      if (Svg) {
        const d = svgSweep(tick, th.active, th.pending, barPx)
        return <Box flexShrink={0}><Svg source={d.source} alt={s.working} width={d.w} height={d.h} /></Box>
      }
      const w = BAR_W
      const seg = 4
      const span = w - seg
      const k = tick % (span * 2)
      const pos = k <= span ? k : span * 2 - k
      // 框寬要和上面任務列的進度條一樣：solid 是 BAR_W，字元條是 BAR_W + 2。
      // 0.2.31 以前固定 BAR_W + 2，solid（終端機預設）時「處理中」列後面的「—」和工具數往右多推 2 格
      return (
        <Box width={barBoxW} flexShrink={0}>
          <Text color={th.pending}>{'┄'.repeat(pos)}</Text>
          <Text color={th.active} bold>{'━'.repeat(seg)}</Text>
          <Text color={th.pending}>{'┄'.repeat(w - seg - pos)}</Text>
        </Box>
      )
    }
    const spin = ['◐', '◓', '◑', '◒'][tick % 4] ?? '◐'
    const eta = overallEta(tasks, s)

    // 收尾狀態：回答結束、沒在等背景工作時，標題列改成明顯的「做完了」或「沒做完」
    const settled = startedAt === null && !waiting
    const finished = settled && allCompleted
    const leftN = real.length - doneN
    const unfinished = settled && tasks.length > 0 && !allCompleted
    // 整件工作花的時間：最早開始到最晚完成
    const spanMs = (() => {
      const st = tasks.map(t => t.startedAt).filter((v): v is number => typeof v === 'number')
      const dn = tasks.map(t => t.doneAt).filter((v): v is number => typeof v === 'number')
      return st.length && dn.length ? Math.max(...dn) - Math.min(...st) : 0
    })()
    // 綠底黑字的徽章：一眼看出整件工作已完成（不靠進度條消失來表示）
    const doneBadge = <Text backgroundColor={th.done} color="#1e40af" bold>{` ✔ ${s.allDone} ${doneN}/${real.length} `}</Text>
    // 琥珀底深色字：一眼看出現在輪到使用者，不是 Claude 還在跑
    const askBadge = <Text backgroundColor="#f59e0b" color="#1f2937" bold>{` ${s.waitingUser} `}</Text>
    // 在等使用者、背景也還在跑：琥珀色後面接一塊藍色的「背景還有 2 個在跑」（和結束行的徽章一樣），
    // 看得出要回答的只有那個問句，下面在轉的那幾列不用管
    const askTail =
      ask !== null && waiting ? (
        <Box flexShrink={0}>
          {askBadge}
          <Text backgroundColor="#2563eb" color="#ffffff" bold>{` ${s.alsoBackground(bg.length)} `}</Text>
        </Box>
      ) : (
        askBadge
      )
    const tail = ask !== null ? (
      askTail
    ) : finished ? (
      <Text color={th.done} bold wrap="truncate-end">{s.doneSummary(real.length, fmt(spanMs))}</Text>
    ) : unfinished ? (
      <Text color={th.active} bold wrap="truncate-end">{s.notFinished(leftN)}</Text>
    ) : (
      <Text dimColor wrap="truncate-end">{eta}</Text>
    )

    // 沒有任務只在等使用者：只畫「等待你回應」那一列（各種版面都一樣）
    const askOnlyRow = () => (
      <Box paddingX={1} gap={1}>
        {askTail}
      </Box>
    )
    if (tasks.length === 0 && style.layout !== 'detailed') return ask !== null ? askOnlyRow() : next(e)

    const compactRow = () => {
      const cur = tasks.find(t => t.status === 'in_progress') ?? tasks.find(t => t.status === 'pending')
      return (
        <Box paddingX={1} {...lineP}>
          {finished ? doneBadge : <Text bold>{header}</Text>}
          {bar(total, total >= 100 ? th.done : th.active, total >= 100 ? 'completed' : 'in_progress')}
          {cur ? (
            <Text color={color(cur.status)}>{`${ic[cur.status]} ${clip(cellSafe(cur.title), 24)}`.trim()}</Text>
          ) : finished ? null : (
            <Text color={th.done}>{s.allDone}</Text>
          )}
          {tail}
        </Box>
      )
    }
    if (style.layout === 'compact') return compactRow()

    if (style.layout === 'header') {
      return (
        <Box paddingX={1} {...lineP}>
          {finished ? doneBadge : <Text bold>{header}</Text>}
          {bar(total, total >= 100 ? th.done : th.active, total >= 100 ? 'completed' : 'in_progress')}
          {tail}
        </Box>
      )
    }

    // 固定順序（依加入順序），列的位置不會因狀態改變而跳動；太多時只顯示最近的
    let shown = tasks.slice(-MAX_ROWS)
    let hidden = tasks.length - shown.length
    let showWorking = since !== null
    // 放不下時「處理中」列不拿掉，改放到標題正下方：長時間等待時最需要看到它在動
    let workingOnTop = false
    // 在等背景工作時，一個背景工作一列（最多 BG_ROWS 列）；放不下就縮回一列，其餘的寫「+n」
    let workN = !showWorking ? 0 : waiting ? Math.min(BG_ROWS, bg.length) : 1
    if (workN > 1 && 1 + (hidden > 0 ? 1 : 0) + shown.length + workN > e.props.maxRows) workN = 1
    // 放不下時（例如執行中的工具佔掉畫面）：
    // 先拿掉「處理中」列（轉圈提示已經有狀態）；
    // 還放不下但有 3 列以上：照常畫完整清單，交給 Claude Code 捲動（「↓ n more」，滾輪或 ctrl+x tab 後用方向鍵）；
    // 只剩 2 列：標題加目前任務，其餘的數量寫在標題列；只剩 1 列：單行的 compact。
    // 任何時候都能用 /task-progress list 看完整清單
    const room = e.props.maxRows
    let outside = 0
    if (tasks.length > 0 && 1 + (hidden > 0 ? 1 : 0) + shown.length + workN > room) {
      workingOnTop = showWorking
      if (1 + (hidden > 0 ? 1 : 0) + shown.length + workN > room && room < 3) {
        showWorking = false
        workingOnTop = false
        if (room < 2) return compactRow()
        const k = Math.min(MAX_ROWS, room - 1)
        let anchor = tasks.findIndex(t => t.status === 'in_progress')
        if (anchor < 0) anchor = tasks.findIndex(t => t.status === 'pending')
        if (anchor < 0) anchor = tasks.length - 1
        // 目前任務前面留一列（剛完成的），其餘往後
        const start = Math.max(0, Math.min(anchor - 1, tasks.length - k))
        shown = tasks.slice(start, start + k)
        hidden = 0
        outside = tasks.length - shown.length
      }
    }
    const workingRow =
      !showWorking ? null : ask !== null && !waiting ? (
        // 回答進行中卻在等使用者（選擇題、權限確認）：不跑馬燈、不計時
        <Box key="working" {...rowP}>
          {iconW > 0 ? <Box width={iconW} flexShrink={0} /> : null}
          {askBadge}
        </Box>
      ) : waiting ? (
        // 回答已結束、背景還在跑：寫出每個背景工作在做什麼、做到哪、跑多久
        <Box key="working" flexDirection="column">
          {bg.slice(0, workN).map((j, i) => (
            <Box key={j.id} {...rowP}>
              {iconW > 0 ? (
                <Box width={iconW} flexShrink={0}>
                  <Text color={th.active}>{spin}</Text>
                </Box>
              ) : null}
              <Box width={nameW} flexShrink={0}>
                <Text wrap="truncate-end">{cellSafe(bgTitle(i === workN - 1 ? bg.slice(i) : [j], s))}</Text>
              </Box>
              {j.pct === undefined ? sweep() : bar(j.pct, th.active)}
              <Box width={5} flexShrink={0}>
                <Text bold>{j.pct === undefined ? '—' : `${j.pct}%`}</Text>
              </Box>
              <Text dimColor wrap="truncate-end">{cellSafe(bgTime(j, now, s))}</Text>
            </Box>
          ))}
        </Box>
      ) : (
        <Box key="working" {...rowP}>
          {iconW > 0 ? (
            <Box width={iconW} flexShrink={0}>
              <Text color={th.active}>{spin}</Text>
            </Box>
          ) : null}
          <Box width={nameW} flexShrink={0}>
            <Text wrap="truncate-end">{s.working}</Text>
          </Box>
          {sweep()}
          <Box width={5} flexShrink={0}>
            <Text bold>—</Text>
          </Box>
          <Text dimColor wrap="truncate-end">{`${toolN > 0 ? `${s.toolsUsed(toolN)} · ` : ''}${s.elapsed(fmt(elapsed * 1000))}${runTxt}`}</Text>
        </Box>
      )
    if (tasks.length === 0) return workingRow === null ? askOnlyRow() : <Box flexDirection="column" paddingX={1}>{workingRow}</Box>

    return (
      <Box flexDirection="column" paddingX={1}>
        <Box {...rowP}>
          <Box width={iconW + (iconW > 0 ? 1 : 0) + nameW} flexShrink={0}>
            {finished ? (
              <Text wrap="truncate-end">{doneBadge}</Text>
            ) : (
              <Text bold wrap="truncate-end">{s.panelTitle(doneN, real.length)}</Text>
            )}
          </Box>
          {bar(total, total >= 100 ? th.done : th.active, total >= 100 ? 'completed' : 'in_progress')}
          <Box width={5} flexShrink={0}>
            <Text bold>{`${Math.round(total)}%`}</Text>
          </Box>
          {outside > 0 ? <Text dimColor>{s.outside(outside)}</Text> : null}
          {tail}
        </Box>
        {workingOnTop ? workingRow : null}
        {hidden > 0 ? <Text dimColor>{s.hiddenEarlier(hidden)}</Text> : null}
        {shown.map((t, i) => {
          const pct = eff(t)
          // 略過的步驟：灰色、空的進度條、「—」，看得出沒做但不算沒做完
          const st: Status = t.skipped ? 'pending' : t.status
          const c = color(st)
          return (
            <Box key={`${i}-${t.title}`} {...rowP}>
              {iconW > 0 ? (
                <Box width={iconW} flexShrink={0}>
                  {/* 回答進行中，進行中那項的圖示會轉：就算百分比還沒動，也看得出正在做 */}
                  <Text color={c}>{t.status === 'in_progress' && startedAt !== null && ask === null && style.icons !== 'none' ? spin : t.skipped && style.icons !== 'none' ? SKIP_ICON : ic[t.status]}</Text>
                </Box>
              ) : null}
              <Box width={nameW} flexShrink={0}>
                <Text dimColor={t.status === 'completed'} wrap="truncate-end">{cellSafe(t.title)}</Text>
              </Box>
              {bar(pct, c, st)}
              <Box width={5} flexShrink={0}>
                <Text bold>{t.skipped || (t.status === 'in_progress' && t.pct === undefined) ? '—' : `${pct}%`}</Text>
              </Box>
              <Text dimColor wrap="truncate-end">{rowTime(t, now, s, t.status === 'in_progress' ? sinceTools : 0, ask !== null)}</Text>
            </Box>
          )
        })}
        {workingOnTop ? null : workingRow}
      </Box>
    )
  })
}

type Status = ProgressTask['status']

// 回答的最後一段是問句（? 或 ？ 結尾，忽略結尾的粗體、引號、括號與空白）＝在等使用者回答
function endsWithQuestion(answer: string): boolean {
  const lines = answer.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0)
  const last = (lines[lines.length - 1] ?? '').replace(/[\s*_`"'」』）)\]]+$/u, '')
  return /[?？]$/u.test(last)
}

// 回覆最後一段說還有沒做完的事（剩下 push、還沒部署、not yet deployed…）：進行中那步不能當成做完。
// 只看最後一段（前面可能在講原因、講之前的狀態）；前面接了否定的不算（沒有剩下、nothing left）
const UNFINISHED_RE = [
  /(?<!沒有|没有|沒|没|無|无|不)(剩下|剩餘|剩余)/u,
  /還沒|还没|尚未|未完成|沒做完|没做完|還差|还差|待辦|待办|被擋|被挡|擋下|挡下|擋住|挡住|被拒|只在本機|只在本机/u,
  /まだ|未完了|残り|ブロックされ/u,
  /아직|남은 작업|차단/u,
  /todavía no|aún no|falta(n)? |pendiente|bloquead/iu,
  /noch nicht|fehlt noch|steht noch aus|ausstehend|blockiert/iu,
  /pas encore|reste à|il reste|en attente|bloqué/iu,
  /\b(not yet|still (?:need|needs|have|has) to|left to do|(?<!no |nothing )remaining|(?<!nothing )(?:is|are) left|blocked|(?:was|were) denied|(?:has|have)(?:n't| not)(?: been| yet)? (?:pushed|deployed|committed|merged|released|published)|(?<!no )pending)\b/iu,
]
// 明說事情還有剩（剩下…、還沒做完、left to do）：不用提到是哪一步，講的就是手上這件事。「剩下的測試都過了」不算
const LEFT_RE = [
  /(?<!沒有|没有|沒|没|無|无|不)(剩下|剩餘|剩余)(?!的[^，。,]*[都也])/u,
  /(?<!沒有|没有)((還沒|还没|尚未)[^，。,.\s]{0,4}[完好]|未完成|[沒没](全部)?做[完好]|還差|还差)/u,
  /未完了|残り/u,
  /남은 작업/u,
  /falta(n)? |sin terminar/iu,
  /fehlt noch|steht noch aus|ausstehend/iu,
  /reste à|il reste/iu,
  /\b(left to do|(?<!nothing )(?:is|are) left|(?<!no |nothing )unfinished|not (?:yet )?(?:done|finished|complete))\b/iu,
]
// 回覆最後一段是不是說這一步還沒做完。0.2.37 以前只要最後一段出現「還沒」「not yet」就算，不管講的是什麼
// （2026-12-26 Elvis 截圖：0.2.37 發佈好、也確認過了，最後一段寫「藍色徽章……我還沒在真的終端機上看過」，
// 「確認 GitHub 和這台電腦都是 0.2.37」就被標成沒做完：「這到底是要人家等待還是不要人家等待?」）。
// 現在一句一句看：明說還有剩（LEFT_RE）就算；只是「還沒…」「not yet…」，那一句要提到這一步才算（見 mentions）。
// 句子開頭是代名詞（it is not yet live、它還沒…），講的是前一句的東西，連前一句一起看
function leavesOpen(answer: string, title: string): boolean {
  const paras = answer.split(/\r?\n\s*\r?\n/).map(p => p.trim()).filter(p => p.length > 0)
  const sentences = (paras[paras.length - 1] ?? '').split(/(?<=[。！？!?])|(?<=\.)(?=\s)|\r?\n/u).map(x => x.trim()).filter(x => x !== '')
  return sentences.some((x, i) => {
    if (LEFT_RE.some(re => re.test(x))) return true
    if (!UNFINISHED_RE.some(re => re.test(x))) return false
    return mentions(/^(?:(?:it|this|that|they)\b|它|這|这|那)/iu.test(x) ? `${sentences[i - 1] ?? ''} ${x}` : x, title)
  })
}

// 問句結尾時，進行中那步是不是還卡在等使用者回答。0.2.28 起問句結尾一律不打勾，但問的常常是別的事
// （2026-12-23 Elvis 截圖：「把 wt-1 的兩筆 commit push 到 GitHub」做完了，最後問的是 wt-4 那包要留還是丟，
// 面板停在 0/1、0%）。只有問句那一段（最後一段）符合下面任何一項才留著，否則這步照樣算做完：
// - 說還有沒做的（還沒、not yet…，見 UNFINISHED_RE；問句本來就在等使用者，寧可多留，不看講的是哪一步）
// - 問要不要接著做（繼續、proceed、go ahead…）：指的就是手上這步
// - 提到這一步：跟標題有共同的詞（「跑測試、升版、提交」↔「要我提交並推上去嗎？」），
//   或講的是同一個動作但語言不同（標題寫 push、問句寫「推上去」）
// 標題抽不出任何詞（判斷不了）也留著：寧可多等，不要把沒做的打勾
const PROCEED_RE =
  /繼續|继续|接著做|接着做|往下做|動手|动手|開始做|开始做|続け|進めて|계속|진행할|\b(proceed|continue|go ahead|carry on|go on|seguir|continuar|fortfahren|weitermachen|continuer|poursuivre)\b/iu
// 最常需要先問過才做的動作：標題和問句常常一個寫英文、一個寫中文
const SAME_ACTION: readonly RegExp[] = [
  /commit|提交|コミット|커밋/iu,
  /push|推(?![薦荐測测論论理])|プッシュ|푸시/iu,
  /deploy|部署|佈署|上線|上线|デプロイ|배포|desplieg|déploie/iu,
  /merge|合併|合并|マージ|병합/iu,
  /release|publish|發版|发版|發布|发布|發佈|リリース|릴리스/iu,
  /delete|remove|刪|删|削除|삭제/iu,
]
// 不算詞的字：助詞、代名詞（含這些字的兩字組不拿來比）
const STOP_HAN = '的了嗎吗呢吧啊要我你您把和與与是在有到也都就還还不這这那個个一'
const STOP_WORDS = new Set(
  'the and for with this that you your from into are was were will can not all any its our has have had but una uno los las del por con que para der die das und mit für von den dem ein eine les des une pour avec dans sur est'.split(' '),
)
// 一段文字裡拿來比對的詞：拉丁字母的字（3 個字母以上，wt-1 這種連字號的整個算一個、拆開的也算）、
// 漢字／片假名／韓文的相鄰兩字組（中日韓文沒有空格，不斷詞，用兩字組代替）
function keywords(text: string): { words: string[]; grams: Set<string> } {
  const lower = text.toLowerCase()
  const words: string[] = []
  for (const m of lower.matchAll(/[\p{Script=Latin}\p{N}]+(?:[-_.][\p{Script=Latin}\p{N}]+)*/gu)) {
    for (const w of new Set([m[0], ...m[0].split(/[-_.]/)])) if (w.length >= 3 && !STOP_WORDS.has(w)) words.push(w)
  }
  const grams = new Set<string>()
  for (const m of lower.matchAll(/[\p{Script=Han}\p{Script=Katakana}\p{Script=Hangul}ー]+/gu)) {
    const run = [...m[0]]
    for (let i = 0; i + 1 < run.length; i++) {
      const a = run[i] as string
      const b = run[i + 1] as string
      if (!STOP_HAN.includes(a) && !STOP_HAN.includes(b)) grams.add(a + b)
    }
  }
  return { words, grams }
}
// 同一個字：一樣，或一個是另一個的開頭（push／pushed、test／tests）；wt-1 和 wt-4 不算
const sameWord = (a: string, b: string): boolean => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)))
function questionHolds(answer: string, title: string): boolean {
  const paras = answer.split(/\r?\n\s*\r?\n/).map(p => p.trim()).filter(p => p.length > 0)
  const q = paras[paras.length - 1] ?? ''
  if (UNFINISHED_RE.some(re => re.test(q)) || PROCEED_RE.test(q)) return true
  return mentions(q, title)
}
// 一段文字有沒有提到這一步：講同一個動作（push ↔ 推上去），或跟標題有共同的詞。標題抽不出詞時判斷不了，當作有
function mentions(text: string, title: string): boolean {
  if (SAME_ACTION.some(re => re.test(text) && re.test(title))) return true
  const inQ = keywords(text)
  const inTitle = keywords(title)
  if (inTitle.words.length === 0 && inTitle.grams.size === 0) return true
  return inTitle.words.some(w => inQ.words.some(v => sameWord(w, v))) || [...inTitle.grams].some(g => inQ.grams.has(g))
}

// 主對話有工具被拒絕：記下哪個、什麼時候（結算時比對進行中那步的開始時間）、對著什麼做的（之後重做成功就不算，見 redone）
async function noteBlocked($: EngineInterface, tool: string, id?: string, target?: string): Promise<void> {
  const at = await $.clock.now()
  await update($, blockedAtom, () => ({ tool, at, ...(id !== undefined ? { id } : {}), ...(target !== undefined ? { target } : {}) }))
}

// 一個工具呼叫是對著什麼做的：改檔、寫檔看哪個檔（斜線、大小寫、有沒有寫磁碟機代號不同也算同一個：引擎在 Windows 上會替沒寫的補上），
// 指令看整道指令（太長的只記長度和雜湊，不把整段存進狀態）。
// 其他工具認不出對象，回 undefined：只能靠同一個 tool_use_id 判斷
type CallInput = { file_path?: unknown; notebook_path?: unknown; command?: unknown }
// 工具的參數在哪：權限判斷（tool.check、tool.judge）放在 e.input 裡，執行（tool.call）是攤平在事件上
function inputOf(e: unknown): CallInput {
  const input = (e as { input?: unknown }).input
  return (typeof input === 'object' && input !== null ? input : e) as CallInput
}
function callTarget(input: CallInput): string | undefined {
  const path = typeof input.file_path === 'string' ? input.file_path : typeof input.notebook_path === 'string' ? input.notebook_path : undefined
  if (path !== undefined && path.trim() !== '') return `file:${path.trim().replace(/\\/g, '/').replace(/^[A-Za-z]:/, '').toLowerCase()}`
  if (typeof input.command !== 'string' || input.command.trim() === '') return undefined
  const cmd = input.command.trim()
  if (cmd.length <= 200) return `cmd:${cmd}`
  let hash = 5381
  for (let i = 0; i < cmd.length; i++) hash = ((hash << 5) + hash + cmd.charCodeAt(i)) | 0
  return `cmd:${cmd.length}:${hash}`
}

// 被擋下的那個動作，後來是不是重做而且放行了：同一個工具、同一個對象，而且不是被擋的那一個呼叫本身。
// 放行就算，就算指令自己跑失敗（那是別的問題，不是被擋）；push 被擋之後 git status 跑得過不算，對象不同。
// 兩邊都有 tool_use_id 時照 id 分辨是不是同一個呼叫；沒有 id 的看時間（被擋記在這個呼叫開始之前），而且要跑成功才算
function redone(b: BlockedCall, call: { tool: string; id?: string; target?: string; since: number; ok: boolean }): boolean {
  if (b.target === undefined || call.target === undefined || b.target !== call.target || b.tool !== call.tool) return false
  if (b.id !== undefined && call.id !== undefined) return b.id !== call.id
  return call.ok && b.at < call.since
}

// 還在有效期內的背景工作（頂層函式宣告：驗證器只允許把 $ 傳給這種函式）
async function liveBg($: EngineInterface): Promise<BackgroundJob[]> {
  const now = await $.clock.now()
  return (await read($, bgAtom)).filter(j => now - j.since < BG_MAX_MS)
}

// 保險：每次回答結束時，照引擎自己的代理清單（$.agent.list）拿掉已經結束的背景代理。做完的代理過一陣子會從清單消失，
// 所以不在清單上也算結束。只拿掉、不新增；背景 shell 不在這份清單裡，不動（它的完成通知在回答進行中也收得到）。
// 0.2.40 聽的是 classic.Stop 的 background_tasks，但引擎不把這個事件交給使用者裝的外掛（除錯紀錄寫
// 「classic.Stop bypassed by cc-plugin-sec-default (tier user)」），測試裡會跑、實際上一次都沒跑過
async function reconcileAgents($: EngineInterface): Promise<void> {
  if (!(await read($, bgAtom)).some(j => j.kind === 'agent')) return
  let live: Set<string>
  try {
    live = new Set((await $.agent.list()).filter(a => a.status !== 'completed' && a.status !== 'failed' && a.status !== 'killed').map(a => a.id))
  } catch {
    return // 拿不到清單就不動：寧可多轉一陣子，也不要把還在跑的說成做完
  }
  await update($, bgAtom, prev => (prev.every(j => j.kind !== 'agent' || live.has(j.id)) ? prev : prev.filter(j => j.kind !== 'agent' || live.has(j.id))))
}

// 背景工作在做什麼：說明文字（description），沒寫就用指令的第一行
function bgLabel(e: { description?: unknown; command?: unknown }): string {
  const text = typeof e.description === 'string' && e.description.trim() !== '' ? e.description : typeof e.command === 'string' ? e.command : ''
  return clip(plainLine(text.trim().split(/\r?\n/)[0] ?? ''), 80)
}

// 去掉終端機控制碼（顏色、游標移動、視窗標題）與控制字元：背景指令的輸出要畫在面板上，不能讓它改到畫面
function plainLine(line: string): string {
  return line
    .replace(/\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)?/gu, '')
    .replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/gu, '')
    .replace(/[\u0000-\u001f\u007f-\u009f]+/gu, ' ')
    .trim()
}

// 一行輸出裡的「做完幾個／共幾個」。只認兩種，其他的（日期、路徑、單張圖的步數 20/20）都不當成進度，寧可不畫也不畫錯：
// - 總數和這一步 set_tasks 報的 total 一樣（這一步 45 張 ↔ 輸出 12/45），在行裡哪個位置都算
// - 寫在行首：「12/45 fire.png」「[12/45] Building…」（工具說明請 Claude 讓長指令這樣印）；後面接時刻的是日期，不算
function countIn(line: string, stepTotal: number | undefined, isWhole: boolean): { done: number; total: number } | null {
  for (const m of line.matchAll(/(?<![\d./:-])(\d{1,7})\s?\/\s?(\d{1,7})(?![\d/]|\.\d)/gu)) {
    const done = Number(m[1])
    const total = Number(m[2])
    if (total < 2 || done > total) continue
    if (total === stepTotal) return { done, total }
    const atHead = /^[[(]?$/u.test(line.slice(0, m.index))
    if (isWhole && atHead && !/^[\s,]+\d{1,2}:\d{2}/u.test(line.slice((m.index ?? 0) + m[0].length))) return { done, total }
  }
  return null
}

// 輸出檔的檔尾 → 最新一行、最近一次印出的進度（往回看 20 行，進度後面可能又印了別的）
function readTail(text: string, isCut: boolean, stepTotal: number | undefined): { last?: string; done?: number; total?: number } {
  const isEnded = /[\r\n]$/u.test(text)
  let raw = text.split(/[\r\n]+/)
  // 從檔案中間讀起時，第一行多半是半截
  if (isCut && raw.length > 1) raw = raw.slice(1)
  const lines = raw.map((l, i) => ({ text: plainLine(l), isWhole: isEnded || i < raw.length - 1 })).filter(l => l.text !== '')
  const last = lines[lines.length - 1]?.text
  for (const l of lines.slice(-20).reverse()) {
    const c = countIn(l.text, stepTotal, l.isWhole)
    if (c !== null) return { ...(last !== undefined ? { last: clip(last, 200) } : {}), ...c }
  }
  return last !== undefined ? { last: clip(last, 200) } : {}
}

// 看每個背景 shell 的輸出檔：記下最新一行與進度。進度的總數和它所屬那一步的 total 一樣時，那一步也跟著往前
// （不然那一步停在 0/45，要等全部跑完才一次跳到 100%）。只在這台電腦上讀，內容只畫在面板上，不給模型、不送出去
async function pollBg($: EngineInterface): Promise<void> {
  if (bgPolling) return
  bgPolling = true
  try {
    for (const j of await liveBg($)) {
      if (j.out === undefined) continue
      const step = (await read($, tasksAtom)).find(t => t.title === j.step && t.status === 'in_progress')
      try {
        const { size } = await $.fs.stat(j.out)
        if (size > 0 && size !== j.size) {
          const offset = Math.max(0, size - BG_TAIL_BYTES)
          const got = readTail(await $.fs.read(j.out, { offset, length: BG_TAIL_BYTES }), offset > 0, step?.total)
          const at = await $.clock.now()
          await update($, bgAtom, prev =>
            prev.map(p =>
              p.id !== j.id
                ? p
                : {
                    ...p,
                    ...got,
                    size,
                    // 還在跑就不到 100%；at 是做到這個數字的時間，拿來估剩多久
                    ...(got.done !== undefined && got.total !== undefined
                      ? { pct: Math.min(99, Math.round((got.done / got.total) * 100)), ...(got.done !== p.done ? { at } : {}) }
                      : {}),
                  },
            ),
          )
        }
      } catch {
        // 輸出檔還沒建好、或已經被清掉：下次再看
      }
      const now = (await read($, bgAtom)).find(p => p.id === j.id)
      if (step === undefined || now?.done === undefined || now.total !== step.total || now.done <= (step.done ?? 0)) continue
      const done = now.done
      await update($, tasksAtom, prev =>
        prev.map(t => (t.title === step.title && t.status === 'in_progress' ? { ...t, done, pct: Math.min(99, Math.round((done / (t.total ?? 1)) * 100)) } : t)),
      )
    }
  } finally {
    bgPolling = false
  }
}

// 幾個背景工作合起來的名字：第一個的說明，後面還有幾個寫「+n」。沒有說明（舊版記下的）就是空字串
function bgNames(jobs: readonly BackgroundJob[]): string {
  const label = jobs[0]?.label
  return label === undefined ? '' : `${clipCells(label, 28)}${jobs.length > 1 ? ` +${jobs.length - 1}` : ''}`
}
// 背景工作那列的列名：「背景：畫 45 張圖」；沒有說明時照舊寫「等背景 1 個 shell」
function bgTitle(jobs: readonly BackgroundJob[], s: Strings): string {
  const name = bgNames(jobs)
  return name !== '' ? s.bgJob(name) : s.waitingBg(jobs.filter(j => j.kind === 'shell').length, jobs.filter(j => j.kind === 'agent').length)
}
// 背景工作那列的尾端：「12/45 · 已 5m44s · 預估剩餘 ~15m」；數不出進度時改寫最新一行輸出。
// 剩餘時間照目前的平均速度算（做完的個數 ÷ 花的時間），只是粗估；數不出進度就不寫，不亂猜
function bgTime(j: BackgroundJob, now: number, s: Strings): string {
  const parts = [s.elapsed(fmt(now - j.since))]
  if (j.done !== undefined && j.total !== undefined) {
    parts.unshift(`${j.done}/${j.total}`)
    const at = j.at ?? now
    const left = j.done > 0 ? ((at - j.since) / j.done) * (j.total - j.done) - (now - at) : 0
    if (left >= 1_000) parts.push(s.eta(fmt(left)))
  } else if (j.last !== undefined) {
    parts.push(s.bgLatest(j.last))
  } else if (j.out !== undefined) {
    parts.push(s.bgSilent)
  }
  return parts.join(' · ')
}

const BAR_W = 14
const MAX_ROWS = 6
// 只用真實數字：完成 100、待辦 0、進行中用 done/total 算出的 pct；沒有數量的進行中任務算 0，不假裝進度
const eff = (t: ProgressTask): number => (t.skipped ? 0 : t.status === 'completed' ? 100 : (t.pct ?? 0))
// 算百分比、完成數時不算略過的步驟（計畫中途改了、用不到的）
const countable = (tasks: ProgressTask[]): ProgressTask[] => tasks.filter(t => t.skipped !== true)
// 略過的步驟的圖示（所有圖示組共用；none 不畫）
const SKIP_ICON = '↷'

const ICONS: Record<string, Record<Status, string>> = {
  symbols: { completed: '✓', in_progress: '●', pending: '⏸' },
  emoji: { completed: '✅', in_progress: '🔄', pending: '⏳' },
  circles: { completed: '●', in_progress: '◐', pending: '○' },
  minimal: { completed: '+', in_progress: '>', pending: '-' },
  none: { completed: '', in_progress: '', pending: '' },
}

const GLYPHS: Record<string, { on: string; off: string; l: string; r: string }> = {
  blocks: { on: '█', off: '░', l: '', r: '' },
  dots: { on: '●', off: '○', l: '', r: '' },
  line: { on: '━', off: '─', l: '', r: '' },
  segments: { on: '▰', off: '▱', l: '', r: '' },
  ascii: { on: '#', off: '-', l: '[', r: ']' },
}

const THEMES: Record<string, { done: string; active: string; pending: string; track: string }> = {
  default: { done: '#48bb78', active: '#ecc94b', pending: '#718096', track: '#2d3748' },
  ocean: { done: '#4fd1c5', active: '#4299e1', pending: '#718096', track: '#2a3a4f' },
  sunset: { done: '#f6ad55', active: '#ed64a6', pending: '#a0aec0', track: '#3b2f3f' },
  neon: { done: '#39ff14', active: '#ff2dd4', pending: '#8a8a8a', track: '#2a2a2a' },
  mono: { done: '#e2e8f0', active: '#ffffff', pending: '#718096', track: '#2d2d2d' },
}

type Style = { bar: string; icons: string; layout: string; theme: string; track: string; working: boolean; spinner: boolean; enforce: boolean; turnBadge: boolean; updateCheck: boolean; cleanOld: boolean; collapsedLine: boolean; backgroundOutput: boolean }
// language 選項（auto / en / zh-TW / zh-CN / jp / kr / es / de / fr，ja / ko 也收）不在 Style 裡：它由 resolveLang 處理

function pick(v: unknown, allowed: readonly string[], fallback: string): string {
  return typeof v === 'string' && allowed.includes(v) ? v : fallback
}

function readStyle(o: Readonly<Record<string, unknown>> | undefined): Style {
  return {
    bar: pick(o?.barStyle, ['auto', 'solid', ...Object.keys(GLYPHS), ...SVG_KINDS], 'auto'),
    icons: pick(o?.iconSet, Object.keys(ICONS), 'symbols'),
    layout: pick(o?.layout, ['detailed', 'compact', 'header'], 'detailed'),
    theme: pick(o?.theme, Object.keys(THEMES), 'default'),
    track: pick(o?.trackStyle, ['filled', 'dashed'], 'filled'),
    working: pick(o?.showWorking, ['on', 'off'], 'on') === 'on',
    spinner: pick(o?.spinnerProgress, ['on', 'off'], 'on') === 'on',
    enforce: pick(o?.requireReport, ['on', 'off'], 'on') === 'on',
    turnBadge: pick(o?.turnBadge, ['on', 'off'], 'on') === 'on',
    updateCheck: pick(o?.updateCheck, ['on', 'off'], 'on') === 'on',
    cleanOld: pick(o?.cleanOld, ['on', 'off'], 'on') === 'on',
    collapsedLine: pick(o?.collapsedLine, ['on', 'off'], 'on') === 'on',
    backgroundOutput: pick(o?.backgroundOutput, ['on', 'off'], 'on') === 'on',
  }
}

// 替一條結束行找它那一輪：已經對過的直接用；否則挑最新、還沒被別條認走、長度對得上的那一輪。
// 對不到（外掛載入前的舊行、記錄太舊）就回 null，照內建畫
function claimEnding(id: string, durationMs: number, endings: readonly TurnEnding[]): TurnEnding | null {
  const had = endingClaims.get(id)
  if (had !== undefined) return had
  const taken = new Set([...endingClaims.values()].map(x => x.seq))
  for (let i = endings.length - 1; i >= 0; i--) {
    const x = endings[i]!
    if (!taken.has(x.seq) && Math.abs(x.durationMs - durationMs) <= ENDING_MATCH_MS) {
      endingClaims.set(id, x)
      return x
    }
  }
  return null
}

function rowTime(t: ProgressTask, now: number, s: Strings, sinceTools = 0, asking = false): string {
  // 回答被中斷時還在進行中：不再計時，也不假裝完成
  if (t.interrupted) return s.interrupted
  // 回答結束時沒做完：工具被擋下、或回覆說還有剩（不打勾、不計時）
  if (t.unfinished === 'blocked') return s.unfinishedBlocked
  if (t.unfinished === 'said') return s.unfinishedSaid
  // 用不到、回答結束時略過的步驟
  if (t.skipped) return s.skipped
  // 在等使用者回答：這段時間不算這一步在做事，停表
  if (asking && t.status === 'in_progress') return s.waitingUser
  if (t.status === 'in_progress' && t.startedAt) {
    const n = t.total !== undefined && t.done !== undefined ? `${t.done}/${t.total} · ` : ''
    // 上次回報後跑過的工具數：百分比只在模型回報時才動，這個數字讓面板一路看得出在做事
    const k = sinceTools > 0 ? ` · ${s.sinceUpdate(sinceTools)}` : ''
    return `${n}${s.elapsed(fmt(now - t.startedAt))}${k}`
  }
  if (t.status === 'completed' && t.startedAt && t.doneAt) return s.took(fmt(t.doneAt - t.startedAt))
  if (t.status === 'completed' && t.lumped) return s.lumped
  if (t.unsettled) return s.unsettled
  return ''
}

// 整體預估：已完成任務的平均耗時 × 剩餘任務數
function overallEta(tasks: ProgressTask[], s: Strings): string {
  const finished = tasks.filter(t => t.status === 'completed' && t.startedAt && t.doneAt)
  const remaining = tasks.filter(t => t.status !== 'completed').length
  if (!finished.length || !remaining) return ''
  const avg = finished.reduce((sum, t) => sum + (t.doneAt! - t.startedAt!), 0) / finished.length
  return s.eta(fmt(avg * remaining))
}

// 秒級精度：42s、3m5s、1h20m
function fmt(ms: number): string {
  const sec = Math.max(0, Math.round(ms / 1000))
  if (sec < 60) return `${sec}s`
  const m = Math.floor(sec / 60)
  if (m < 60) return `${m}m${sec % 60 ? `${sec % 60}s` : ''}`
  return `${Math.floor(m / 60)}h${m % 60 ? `${m % 60}m` : ''}`
}

function clip(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s
}

// 照終端機的格數截短（中日韓文字、全形標點、表情符號佔 2 格）
function clipCells(s: string, n: number): string {
  const w = (c: string): number => (/[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{1f300}-\u{1faff}]/u.test(c) ? 2 : 1)
  const chars = [...s]
  if (chars.reduce((sum, c) => sum + w(c), 0) <= n) return s
  let out = ''
  let used = 0
  for (const c of chars) {
    if (used + w(c) > n - 1) break
    out += c
    used += w(c)
  }
  return `${out.trimEnd()}…`
}

// 終端機用：全形冒號等標點換成半形加空格（一樣佔 2 格，原因見面板的 cellSafe）
function halfPunct(t: string): string {
  return t.replace(/[：；！？]/g, c => `${HALF_PUNCT[c] ?? c} `)
}

// ---------- 桌面版的 SVG 進度條 ----------
// 終端機上寬度不可靠的全形標點 → 半形（後面補一個空格，佔的格數不變）
const HALF_PUNCT: Record<string, string> = { '：': ':', '；': ';', '！': '!', '？': '?' }
const SVG_KINDS = ['candy', 'stripes', 'glossy', 'neon']
// 終端機沒有 Svg，退回最接近的字元樣式
const FALLBACK: Record<string, string> = { candy: 'solid', stripes: 'segments', glossy: 'segments', neon: 'line' }

function mix(hex: string, to: string, t: number): string {
  const a = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
  const b = [1, 3, 5].map(i => parseInt(to.slice(i, i + 2), 16))
  return `#${a.map((v, i) => Math.round(v + ((b[i] ?? 0) - v) * t).toString(16).padStart(2, '0')).join('')}`
}

// 桌面版／VS Code 擴充的欄寬分配。進度條是像素寬，其他欄是「格」（"0" 的寬度）；
// 0.2.32 以前進度條固定 180px（VS Code 裡約 26 格），名稱欄卻照終端機的 14 格進度條算，
// 面板不到 87 格寬時尾端的時間永遠放不下：VS Code 擴充的側邊欄通常只有 60 格上下。
// 現在先留給尾端文字 SVG_TAIL 格，剩下的分給名稱（約六成）和進度條（約四成）；
// 夠寬時（87 格以上）和以前一樣是名稱 30 格、進度條 180px
const SVG_BAR_MAX = 180
// 一格大約幾 px：VS Code 預設 13px 的 Segoe UI 是 7px。實際的格更寬時，進度條佔的格數比估的少，尾端只會更寬鬆
const SVG_CELL_PX = 7
// 進度條最短幾格（84px：candy 扣掉 24px 的圖示還有 58px 的條）
const SVG_BAR_MIN = 12
// 留給尾端文字的格數：放得下「⚠ 還有 2 項沒做完」「5 項 · 共用 7m55s」
const SVG_TAIL = 17
function svgLayout(columns: number, iconW: number): { nameW: number; barPx: number } {
  const maxBar = Math.ceil(SVG_BAR_MAX / SVG_CELL_PX)
  // 兩側留白 2、圖示欄和它後面的間隔、名稱後的間隔、進度條後的間隔和百分比 5 格、尾端文字前的間隔
  const fixed = 2 + (iconW > 0 ? iconW + 1 : 0) + 1 + 1 + 5 + 1
  const avail = columns - fixed - SVG_TAIL
  const want = Math.max(SVG_BAR_MIN, Math.min(maxBar, Math.round(avail * 0.4)))
  const nameW = Math.max(10, Math.min(30, avail - want))
  // 名稱欄到上限後，多出來的給進度條
  const barCells = Math.max(SVG_BAR_MIN, Math.min(maxBar, avail - nameW))
  return { nameW, barPx: Math.min(SVG_BAR_MAX, barCells * SVG_CELL_PX) }
}

function svgBar(kind: string, pct: number, c: string, st: Status, dashed: boolean, W = SVG_BAR_MAX): { source: string; w: number; h: number } {
  const hi = mix(c, '#ffffff', 0.45)
  const lo = mix(c, '#000000', 0.25)
  const wrap = (h: number, body: string) => ({
    w: W,
    h,
    source: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}">${body}</svg>`,
  })

  if (kind === 'candy') {
    const h = 22
    const x0 = 24
    const bw = W - x0 - 2
    const fw = (bw * pct) / 100
    const icon =
      st === 'completed'
        ? `<path d="M6 4 H16 L21 10 L11 21 L1 10 Z" fill="${c}" stroke="${lo}" stroke-width="1.2"/><path d="M1 10 H21 M6 4 L8 10 L11 21 M16 4 L14 10 L11 21" stroke="${hi}" stroke-width=".8" fill="none"/>`
        : st === 'in_progress'
          ? `<path d="M13 1 L4 12 H10 L8 21 L19 9 H13 Z" fill="${c}" stroke="${lo}" stroke-width="1.2" stroke-linejoin="round"/>`
          : `<rect x="4" y="3" width="5" height="16" rx="1.5" fill="${c}" stroke="${lo}" stroke-width="1.2"/><rect x="13" y="3" width="5" height="16" rx="1.5" fill="${c}" stroke="${lo}" stroke-width="1.2"/>`
    const fill =
      fw > 0
        ? `<rect x="${x0}" y="3" width="${fw}" height="16" rx="${Math.min(8, fw / 2)}" fill="url(#g)"/>` +
          (fw > 10 ? `<rect x="${x0 + 4}" y="5" width="${fw - 8}" height="4" rx="2" fill="#fff" opacity=".4"/>` : '')
        : ''
    return wrap(
      h,
      `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hi}"/><stop offset=".55" stop-color="${c}"/><stop offset="1" stop-color="${lo}"/></linearGradient></defs>` +
        `<rect x="${x0}" y="3" width="${bw}" height="16" rx="8" ${dashed ? 'fill="none" stroke="#9aa1ab" stroke-width="1.5" stroke-dasharray="4 3"' : 'fill="#9aa0aa" stroke="#6b7280" stroke-width="1"'}/>${fill}${icon}`,
    )
  }

  if (kind === 'stripes') {
    const h = 20
    const fw = ((W - 8) * pct) / 100
    let polys = ''
    for (let x = 4; x < 4 + fw; x += 20) {
      polys += `<polygon points="${x + 7},4 ${x + 17},4 ${x + 10},${h - 4} ${x},${h - 4}" fill="${c}"/>`
    }
    return wrap(
      h,
      `<defs><clipPath id="k"><rect x="4" y="4" width="${Math.max(0, fw)}" height="${h - 8}" rx="6"/></clipPath></defs>` +
        `<rect x="1" y="1" width="${W - 2}" height="${h - 2}" rx="9" fill="${dashed ? 'none' : '#9aa0aa'}" stroke="${dashed ? '#9aa1ab' : c}" stroke-width="2"${dashed ? ' stroke-dasharray="5 3"' : ''}/>` +
        `<g clip-path="url(#k)">${polys}</g>`,
    )
  }

  if (kind === 'glossy') {
    const h = 20
    const n = 10
    const gap = 3
    const sw = (W - 8 - (n - 1) * gap) / n
    const k = Math.round((pct / 100) * n)
    let segs = ''
    for (let i = 0; i < n; i++) {
      segs += `<rect x="${4 + i * (sw + gap)}" y="4" width="${sw}" height="${h - 8}" rx="3" ${i < k || !dashed ? `fill="url(#${i < k ? 'on' : 'off'})"` : 'fill="none" stroke="#8a93a0" stroke-width="1" stroke-dasharray="2 2"'}/>`
    }
    return wrap(
      h,
      `<defs><linearGradient id="on" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hi}"/><stop offset=".5" stop-color="${c}"/><stop offset="1" stop-color="${lo}"/></linearGradient>` +
        `<linearGradient id="off" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a93a0"/><stop offset="1" stop-color="#4b5563"/></linearGradient></defs>` +
        `<rect x="0" y="0" width="${W}" height="${h}" rx="5" fill="#1f2937"/>${segs}`,
    )
  }

  if (kind === 'flat') {
    // 字元樣式在桌面版的對應：單純的圓角條
    const h = 18
    const fw = ((W - 4) * pct) / 100
    return wrap(
      h,
      `<rect x="1" y="3" width="${W - 2}" height="${h - 6}" rx="6" ${dashed ? 'fill="none" stroke="#9aa1ab" stroke-width="1.5" stroke-dasharray="4 3"' : 'fill="#3a4049"'}/>` +
        (fw > 0 ? `<rect x="2" y="4" width="${fw}" height="${h - 8}" rx="5" fill="${c}"/>` : ''),
    )
  }

  // neon
  const h = 18
  const fw = ((W - 6) * pct) / 100
  const fill =
    fw > 0
      ? `<rect x="3" y="3" width="${fw}" height="${h - 6}" rx="6" fill="url(#n)" filter="url(#glow)"/>` +
        (fw > 8 ? `<rect x="6" y="5" width="${fw - 6}" height="2" rx="1" fill="#fff" opacity=".5"/>` : '')
      : ''
  return wrap(
    h,
    `<defs><linearGradient id="n" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${lo}"/><stop offset=".7" stop-color="${c}"/><stop offset="1" stop-color="${hi}"/></linearGradient>` +
      `<filter id="glow" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="1.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>` +
      `<rect x="0.5" y="0.5" width="${W - 1}" height="${h - 1}" rx="8.5" ${dashed ? 'fill="none" stroke="#9aa1ab" stroke-dasharray="4 3"' : `fill="#3a4049" stroke="${mix(c, '#000000', 0.4)}"`}/>${fill}`,
  )
}

// 附在每個提問旁邊的提醒在 PROMPT.guide（越短越省 token；total/done 是 set_tasks 的必填欄位，工具定義會要求，這裡不重複）

// set_tasks 的工具定義；isDeferred=true 時只有名字在每次請求裡，要用時才由 ToolSearch 載入
function toolSpec(isDeferred: boolean): ToolSpec {
  return {
      name: 'set_tasks',
      description:
        'Report progress to the panel above the prompt, even for one step; prefer this over TodoWrite/update_plan. '
        + 'Merges by title: send only changed tasks; reset:true starts a new job. '
        + 'In-progress tasks require total and done (count the work first); percent = done/total. '
        + 'total counts units you will finish and report one by one within this task; work done in one tool call (writing one file, running one script) is total 1, not the number of items it handles. '
        + 'List all steps in the first call. When a step finishes, mark it completed and the next in_progress as the first call of the next tool batch (same turn: a call alone costs a whole turn). '
        + 'Do not list writing the reply as a step and do not send a final update: when the reply ends, the in-progress task is completed automatically. '
        // 自動完成只在真的做完時才對：被擋下、或回覆說還有剩，面板改標「沒做完」（見 turn.complete）
        + 'It is not, and shows as not done, if a tool call in it was blocked or denied, or your last paragraph says work is left (still to push, not yet deployed). '
        + 'If you finished it another way after a blocked call, mark it completed yourself. '
        + 'Write titles in the language you reply in: the user reads them. '
        // 面板直接寫背景工作的 description，並從它的輸出檔讀 done/total（見 pollBg）
        + 'For a long background command, write its description in that language too and make it print a line starting with done/total (such as 12/45) after each item: the panel shows both while it runs. '
        // 面板只認得以問號結尾的回覆（見 endsWithQuestion）：要使用者回答或給東西時，請模型把最後一段寫成問句
        + 'If you need the user to answer, decide or send something, end the reply with that as a question (? or ？): the panel then shows "waiting for your reply". '
        // 問句結尾時，進行中那步只在問句跟它有關時才留著（見 questionHolds）：請模型在問句裡點名那一步
        + 'The in-progress task then stays open only if that question names it (a word of its title), asks to go on, or says work is left; a question about anything else completes it as usual.',
      isDeferred,
      inputSchema: {
        type: 'object',
        properties: {
          reset: { type: 'boolean' },
          tasks: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                status: { type: 'string', enum: ['pending', 'in_progress', 'completed'] },
                total: { type: 'number' },
                done: { type: 'number' },
              },
              required: ['title', 'status'],
            },
          },
        },
        required: ['tasks'],
      },
  }
}

// 處理中的不確定進度：灰色虛線軌道上一塊來回移動的亮塊（桌面版）
function svgSweep(tick: number, c: string, track: string, W = SVG_BAR_MAX): { source: string; w: number; h: number } {
  const H = 20
  // 亮塊佔軌道的比例不變（180px 時 48px）
  const seg = Math.round((W * 48) / SVG_BAR_MAX)
  const span = W - 4 - seg
  const step = 8
  const k = (tick * step) % (span * 2)
  const x = 2 + (k <= span ? k : span * 2 - k)
  return {
    w: W,
    h: H,
    source:
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
      `<rect x="1" y="6" width="${W - 2}" height="8" rx="4" fill="none" stroke="${track}" stroke-width="1.5" stroke-dasharray="3 3"/>` +
      `<rect x="${x}" y="4" width="${seg}" height="12" rx="6" fill="${c}"/>` +
      `</svg>`,
  }
}
