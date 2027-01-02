import { expect, mock, test } from 'claude-code/testing'

// 2026-12-31 Elvis 截圖：回覆以「要我把兩個 commit push 到 GitHub 的 main 嗎？」結尾，結束行和面板標題都寫琥珀色「等待你回應」，
// 面板下面卻有兩列背景代理在轉（都是「已 22m22s」），專案自己的 Stop hook 又寫「還有 1 個背景工作在跑」。
// 「在等我什麼？真的在等我還是沒有在等我？」兩件事：
// 1. 問句結尾時徽章只講「等待你回應」，沒講背景還在跑。0.2.40 起後面多一塊藍色「◐ 背景還有 n 個在跑」
//    （結束行、面板標題、面板收起來時的那行黃色摘要都一樣）。
// 2. 兩個代理裡有一個早就在回答進行中跑完了：進來的是它的回報（origin 是 peer），不是完成通知，那一列就一直留著。
//    0.2.40 靠 classic.Stop 對帳，但引擎不把那個事件交給使用者裝的外掛，實際上沒跑過：2027-01-02 又看到一次，
//    驗收早就回報完了，面板還列著三個在跑。0.2.41 起代理交回報告（agent.report）當下就收掉，
//    回答結束時再照引擎的代理清單（$.agent.list）對一次。下面的引擎因此刻意不理 classic.Stop

const BLUE = '#2563eb'
const AMBER = '#f59e0b'

// 底下沒有引擎：這些 hook 代替引擎回答。Agent 一律算背景代理，id 就是它的 description；command 以 bg: 開頭的算背景 shell
let inFlight: { id: string; status: string }[] | undefined
function engine(on: any) {
  const clock = mock.clock(on)
  mock.store(on)
  on('tool.register', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'task-progress' } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('prompt.submit', (_: unknown, e: { text: string }) => ({ text: e.text }))
  on('tool.check', () => ({ decision: 'allow' }))
  on('tool.call', (_: unknown, e: { tool: string; command?: string; description?: string }) => {
    if (e.tool === 'Agent') return { result: { status: 'async_launched', agentId: e.description } }
    if (e.command?.startsWith('bg:')) return { result: { backgroundTaskId: e.command.slice(3) } }
    return { result: 'ok' }
  })
  on('turn.start', (_: unknown, e: { turnId: string }) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  inFlight = undefined
  on('agent.list', () => {
    if (inFlight === undefined) throw new Error('no agent list')
    return { value: inFlight }
  })
  on('agent.report', (_: unknown, e: { text: string }) => ({ text: e.text }))
  on('ui.render', { component: 'TurnDuration' }, (_: unknown, e: { props: { durationMs: number } }) => h('Text', {}, `Brewed for ${e.props.durationMs}ms`))
  on('ui.render', { component: 'StatusLine' }, (_: unknown, e: { props: { text: string | null } }) => h('Text', { dimColor: true }, e.props.text ?? ''))
  on('ui.render', { component: 'AbovePrompt' }, () => h('Box', {}))
  return clock
}

async function list($: any): Promise<string> {
  const r = (await $.command.run({ command: 'task-progress', args: 'list' })) as { text?: string }
  return r.text ?? ''
}

async function badge($: any, id: string, durationMs: number): Promise<string> {
  const ui = await $.ui.mount({ plugin: 'task-progress', requestId: id, surface: 'terminal', component: 'TurnDuration', props: { word: 'Brewed', durationMs } })
  const text = JSON.stringify(await ui.drawn())
  await ui.unmount()
  return text
}

async function panel($: any, isCollapsed = false): Promise<string> {
  const ui = await $.ui.mount({
    plugin: 'task-progress',
    component: 'AbovePrompt',
    surface: 'terminal',
    props: { hasSurvey: false, isCollapsed, isWorking: false, maxRows: 12, bodyColumns: 100, scroll: { offset: 0, bodyRows: 12 } },
  })
  const text = JSON.stringify(await ui.drawn())
  await ui.unmount()
  return text
}

async function status($: any): Promise<string> {
  const ui = await $.ui.mount({
    plugin: 'task-progress',
    component: 'StatusLine',
    surface: 'terminal',
    props: { text: 'my own status line', isManaged: false, isWorking: false, maxRows: 5, columns: 120 },
  })
  const text = JSON.stringify(await ui.drawn())
  await ui.unmount()
  return text
}

const setTasks = ($: any, tasks: object[]) => $.tool.call({ tool: 'mcp__task-progress__set_tasks', tasks } as never)
const agent = ($: any, description: string) => $.tool.call({ tool: 'Agent', description, prompt: 'x', run_in_background: true } as never)
const shell = ($: any, id: string, description = 'draw') => $.tool.call({ tool: 'Bash', command: `bg:${id}`, description, run_in_background: true } as never)
const end = ($: any, turnId: string, answer: string, durationMs: number) => $.turn.complete({ turnId, answer, durationMs, isAborted: false, reason: 'answer' })
// 引擎現在的代理清單（$.agent.list）：列出來的都還在跑；沒叫過就是拿不到清單
const running = (...ids: string[]) => { inFlight = ids.map(id => ({ id, status: 'running' })) }
// 代理交回報告
const report = ($: any, id: string, more: object = {}) =>
  $.agent.report({ agentId: id, subagentType: 'general-purpose', status: 'completed', provider: { plugin: 'engine', tier: 'core' }, text: 'done', ...more } as never)

const RESEARCH = '核對前人研究的說法'
const NUMBERS = '核對全文數字對原始檔'
const QUESTION = '這個任務已收工，建議 /clear。\n\n要我把本機 main 上還沒推的兩個 commit（b0cda848 審稿評量、74c6fa20 論文全文）push 到 GitHub 的 main 嗎？'

// 截圖那一輪：兩個背景代理在前面的步驟就發出去了，之後又做了幾步，最後停在「kb gate、commit、kb land」問要不要 push
async function screenshotTurn($: any, clock: any) {
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.advance(1_000)
  await $.turn.start({ turnId: 't1' })
  await setTasks($, [
    { title: '寫論文全文（英文稿＋中文對照）', status: 'completed' },
    { title: '逐數字核對、標出還沒有資料的地方', status: 'in_progress', total: 2, done: 0 },
    { title: 'kb gate、commit、kb land', status: 'pending' },
  ])
  await clock.advance(1_000)
  await agent($, RESEARCH)
  await agent($, NUMBERS)
  await clock.advance(480_000)
  await setTasks($, [
    { title: '逐數字核對、標出還沒有資料的地方', status: 'completed' },
    { title: 'kb gate、commit、kb land', status: 'in_progress', total: 3, done: 2 },
  ])
  await clock.advance(860_000)
}

// ---------- 截圖重現 ----------

test('the 2026-12-31 screenshot: a question while one of two background agents still runs → the badge says both, and the finished agent leaves the panel', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await screenshotTurn($, clock)
  // 「核對前人研究的說法」在回答進行中跑完了，回報也漏掉了；引擎的清單裡只剩一個
  running(NUMBERS)
  await end($, 't1', QUESTION, 1_866_000)
  const b = await badge($, 'm1', 1_866_000)
  expect(b).toContain('⏸ 等待你回應')
  expect(b).toContain(AMBER)
  expect(b).toContain('◐ 背景還有 1 個在跑')
  expect(b).toContain(BLUE)
  // 內建那行原樣留著
  expect(b).toContain('Brewed for 1866000ms')
  const text = await list($)
  expect(text).toContain(`背景：${NUMBERS}`)
  expect(text).not.toContain(RESEARCH)
  // push 還沒做：那一步留著，不打勾
  expect(text).toContain('任務進度 2/3')
  const p = await panel($)
  expect(p).toContain('⏸ 等待你回應')
  expect(p).toContain('◐ 背景還有 1 個在跑')
  expect(p).not.toContain(RESEARCH)
})

// 拿不到代理清單：沒得對帳，兩個都還算在跑，徽章照樣兩件事都講
test('without the engine\'s list both agents still count, and the badge still says both', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await screenshotTurn($, clock)
  await end($, 't1', QUESTION, 1_866_000)
  const b = await badge($, 'm1', 1_866_000)
  expect(b).toContain('⏸ 等待你回應')
  expect(b).toContain('◐ 背景還有 2 個在跑')
  expect(await list($)).toContain(RESEARCH)
})

test('a question with nothing in the background keeps the plain amber badge', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await screenshotTurn($, clock)
  running()
  await end($, 't1', 'Push the two commits to main?', 9_000)
  const b = await badge($, 'm1', 9_000)
  expect(b).toContain('⏸ Waiting for your reply')
  expect(b).not.toContain('still running in background')
  expect(b).not.toContain(BLUE)
  const p = await panel($)
  expect(p).toContain('⏸ Waiting for your reply')
  expect(p).not.toContain('still running in background')
})

// 面板收起來時的那行黃色摘要：0.2.39 以前這時只畫來回移動的亮塊和背景工作的名字，完全沒寫在等使用者
test('the collapsed line says waiting for you and how many still run, with no moving block', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await screenshotTurn($, clock)
  running(RESEARCH, NUMBERS)
  await end($, 't1', 'Push the two commits to main?', 9_000)
  await panel($, true)
  const line = await status($)
  expect(line).toContain('⏸ Waiting for your reply')
  expect(line).toContain('◐ 2 still running in background')
  expect(line).not.toContain('━━━━')
})

// ---------- 收掉做完的代理 ----------

async function working($: any, clock: any) {
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.advance(1_000)
  await $.turn.start({ turnId: 't1' })
  await setTasks($, [{ title: 'review the screens', status: 'in_progress', total: 2, done: 0 }])
  await clock.advance(1_000)
}

// 2027-01-02 截圖：代理在回答進行中交回報告，那一列要當下就不見，不等回答結束
test('an agent that hands back its report in the middle of a reply leaves the panel at once', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await working($, clock)
  await agent($, RESEARCH)
  await agent($, NUMBERS)
  await clock.advance(60_000)
  await report($, RESEARCH)
  // 接著送進來的是它的回報，origin 是 peer：不是新提問，任務不能被清掉
  await $.prompt.submit({ text: `<agent-message from="${RESEARCH}">done</agent-message>`, origin: { kind: 'peer' }, turnId: 't1' } as never)
  await end($, 't1', 'One review is back, the other is still going.', 62_000)
  const text = await list($)
  expect(text).not.toContain(RESEARCH)
  expect(text).toContain(NUMBERS)
  expect(text).toContain('review the screens')
  await report($, NUMBERS)
  expect(await list($)).not.toContain(NUMBERS)
})

test('the report of an agent launched by another agent removes nothing', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await working($, clock)
  await agent($, NUMBERS)
  await report($, 'inner', { parentAgentId: NUMBERS })
  await end($, 't1', 'Reviewing now.', 5_000)
  expect(await badge($, 'm1', 5_000)).toContain(`◐ Still working: ${NUMBERS}`)
})

test('no agent is running any more → the stale row goes and the reply reads Done', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await working($, clock)
  await agent($, NUMBERS)
  await clock.advance(60_000)
  inFlight = [{ id: NUMBERS, status: 'completed' }]
  await end($, 't1', 'Both screens are reviewed.', 70_000)
  expect(await badge($, 'm1', 70_000)).toContain('✔ Done')
  const text = await list($)
  expect(text).toContain('1/1')
  expect(text).not.toContain('Background')
})

// 背景 shell 本來就不在代理清單裡，不能因為清單上沒有就當它做完
test('a background shell is never on the agent list and stays', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await working($, clock)
  await shell($, 'b1', 'draw the pictures')
  await agent($, NUMBERS)
  running()
  await end($, 't1', 'Drawing now.', 5_000)
  expect(await badge($, 'm1', 5_000)).toContain('◐ Still working: draw the pictures')
  expect(await list($)).not.toContain(NUMBERS)
})

// 只拿掉、不新增：清單裡別的來源的代理（子代理自己發的）不是主對話在等的
test('an agent the list names but the main session never launched is not added', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await working($, clock)
  await agent($, NUMBERS)
  running(NUMBERS, 'inner')
  await end($, 't1', 'Push the result to main?', 5_000)
  expect(await badge($, 'm1', 5_000)).toContain('◐ 1 still running in background')
})

// ---------- 沒有任務的純對話 ----------

// （requireReport 關掉：開著的話，還沒列任務就用工具會先被擋下）
test('plain chat: a question counts only the background work this turn launched', { options: { language: 'en', requireReport: 'off' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.advance(1_000)
  // 更早的對話留下的 dev server：跟後面的問句無關
  await $.turn.start({ turnId: 't1' })
  await shell($, 'dev', 'dev server')
  await end($, 't1', 'The dev server is up.', 2_000)
  await clock.advance(60_000)
  await $.prompt.submit({ text: 'which port?' } as never)
  await $.turn.start({ turnId: 't2' })
  await clock.advance(1_000)
  await end($, 't2', 'It listens on 3000. Want another port?', 3_000)
  const plain = await badge($, 'm2', 3_000)
  expect(plain).toContain('⏸ Waiting for your reply')
  expect(plain).not.toContain('still running in background')
  await clock.advance(60_000)
  await $.prompt.submit({ text: 'run the sweep' } as never)
  await $.turn.start({ turnId: 't3' })
  await clock.advance(1_000)
  await shell($, 'sweep', 'sweep every screen')
  await end($, 't3', 'The sweep is running. Should I also check the tablet sizes?', 4_000)
  expect(await badge($, 'm3', 4_000)).toContain('◐ 1 still running in background')
})
