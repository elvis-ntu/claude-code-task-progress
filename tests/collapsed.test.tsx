import { expect, mock, test } from 'claude-code/testing'

// 2026-12-23 Elvis：面板收起來時只剩 Claude Code 自己畫的灰色「▸ plugin panel hidden · ctrl+x ctrl+a or click to show」，
// 那行 plugin 改不了。「這行字可以是黃色的嗎？」「再把左右移動的動畫 bar 也放在同一行，這樣才知道有在工作不是當機了」。
// 收起來時改在輸入框下方的狀態列最上面加一行黃色摘要，回答進行中時帶一段來回移動的亮塊（0.2.34 以前狀態列沒有這個 hook，這些檢查會紅）

const YELLOW = '#facc15'

// 底下沒有引擎：這些 hook 代替引擎回答；狀態列由底下畫成一行純文字（使用者自己的 statusLine 指令輸出）
function engine(on: any) {
  const clock = mock.clock(on)
  mock.store(on)
  on('tool.register', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'task-progress' } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('tool.check', () => ({ decision: 'allow' }))
  on('tool.call', () => ({ result: 'ok' }))
  on('turn.start', (_: unknown, e: { turnId: string }) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('ui.render', { component: 'StatusLine' }, (_: unknown, e: { props: { text: string | null } }) => h('Text', { dimColor: true }, e.props.text ?? ''))
  on('ui.render', { component: 'AbovePrompt' }, () => h('Box', {}))
  return clock
}

// 面板畫一次：引擎每次重畫面板都會帶 isCollapsed，plugin 由此知道有沒有被收起來
async function band($: any, isCollapsed: boolean) {
  const ui = await $.ui.mount({
    plugin: 'task-progress',
    component: 'AbovePrompt',
    surface: 'terminal',
    props: { hasSurvey: false, isCollapsed, isWorking: true, maxRows: 10, bodyColumns: 100, scroll: { offset: 0, bodyRows: 10 } },
  })
  await ui.drawn()
  await ui.unmount()
}

async function status($: any, extra: object = {}) {
  const ui = await $.ui.mount({
    plugin: 'task-progress',
    component: 'StatusLine',
    surface: 'terminal',
    props: { text: 'my own status line', isManaged: false, isWorking: true, maxRows: 5, columns: 100, ...extra },
  })
  const tree = await ui.drawn()
  await ui.unmount()
  return tree
}

const text = (n: any): string =>
  typeof n === 'string' ? n : n && Array.isArray(n.children) ? n.children.map(text).join('') : ''

async function start($: any, on: any) {
  const clock = engine(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ turnId: 't1' })
  return clock
}

const THREE = [
  { title: '讀程式', status: 'completed' },
  { title: '改顏色：黃色', status: 'in_progress', total: 2, done: 1 },
  { title: '跑測試', status: 'pending' },
]

test('a hidden panel gets a yellow line with the moving block on top of the status line', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const clock = await start($, on)
  await $.tool.call({ tool: 'mcp__task-progress__set_tasks', tasks: THREE } as never)
  await clock.advance(5_000)
  await band($, true)
  const tree: any = await status($)
  const json = JSON.stringify(tree)
  const all = text(tree)
  // 黃色、任務數和百分比、目前的任務（全形冒號換成半形加空格）、經過時間
  expect(json).toContain(YELLOW)
  expect(all).toContain('▸ 任務進度 1/3')
  expect(all).toContain('改顏色: 黃色')
  expect(all).toContain('已 5s')
  // 來回移動的亮塊：4 格亮的，連同兩邊的虛線共 14 格，和面板「處理中」列一樣
  expect(all).toContain('━━━━')
  expect((all.match(/[┄━]/g) ?? []).length).toBe(14)
  // 同一行：黃色那行是一個橫列，亮塊在裡面；使用者自己的狀態列原樣留在下面
  expect(tree.props.flexDirection).toBe('column')
  expect(tree.children[0].props.flexDirection).toBe('row')
  expect(text(tree.children[0])).toContain('━━━━')
  expect(text(tree.children[0])).not.toContain('my own status line')
  expect(text(tree.children[1])).toBe('my own status line')
})

test('the block moves while Claude is working', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = await start($, on)
  await $.tool.call({ tool: 'mcp__task-progress__set_tasks', tasks: THREE } as never)
  await band($, true)
  const lead = async () => {
    const m = text(await status($)).match(/(┄*)━━━━/)
    return m ? m[1]!.length : -1
  }
  const seen = new Set<number>()
  for (let i = 0; i < 6; i++) {
    seen.add(await lead())
    await clock.advance(120)
  }
  expect(seen.has(-1)).toBe(false)
  expect(seen.size).toBeGreaterThan(2)
})

test('a panel that is showing adds nothing to the status line', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  await start($, on)
  await $.tool.call({ tool: 'mcp__task-progress__set_tasks', tasks: THREE } as never)
  await band($, false)
  const shown = await status($)
  expect(JSON.stringify(shown)).not.toContain(YELLOW)
  expect(text(shown)).toBe('my own status line')
  // 收起來再展開：那行跟著出現、消失
  await band($, true)
  expect(JSON.stringify(await status($))).toContain(YELLOW)
  await band($, false)
  expect(text(await status($))).toBe('my own status line')
})

test('nothing is added when the panel has nothing to draw, when no row is to spare, or when the option is off', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  // 沒任務也沒在做事：面板本來就不畫，引擎那行「plugin panel hidden」也不會出現
  await band($, true)
  expect(text(await status($))).toBe('my own status line')
  // 有任務、在做事，但狀態列一列都不剩
  await $.turn.start({ turnId: 't1' })
  await $.tool.call({ tool: 'mcp__task-progress__set_tasks', tasks: THREE } as never)
  await band($, true)
  expect(text(await status($, { maxRows: 0 }))).toBe('my own status line')
  expect(JSON.stringify(await status($))).toContain(YELLOW)
})

test('collapsedLine off leaves the status line alone', { options: { language: 'zh-TW', collapsedLine: 'off' } }, async ($: any, on: any) => {
  await start($, on)
  await $.tool.call({ tool: 'mcp__task-progress__set_tasks', tasks: THREE } as never)
  await band($, true)
  expect(text(await status($))).toBe('my own status line')
})

test('waiting for the person shows the amber badge and no moving block', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  await start($, on)
  await $.tool.call({ tool: 'mcp__task-progress__set_tasks', tasks: THREE } as never)
  await $.turn.complete({ turnId: 't1', answer: '改顏色這步要用哪一種黃色？', durationMs: 3000, isAborted: false, reason: 'answer' })
  await band($, true)
  const tree = await status($)
  const all = text(tree)
  expect(all).toContain('等待你回應')
  expect(JSON.stringify(tree)).toContain('#f59e0b')
  expect(all).not.toContain('━━━━')
  expect(all).toContain('▸ 任務進度 1/3')
})

test('a finished job reads all done, with no moving block', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  await start($, on)
  await $.tool.call({
    tool: 'mcp__task-progress__set_tasks',
    tasks: [{ title: '讀程式', status: 'completed' }, { title: '跑測試', status: 'completed' }],
  } as never)
  await $.turn.complete({ turnId: 't1', answer: '都做完了。', durationMs: 3000, isAborted: false, reason: 'answer' })
  await band($, true)
  const all = text(await status($))
  expect(all).toContain('▸ 任務進度 2/2  100%')
  expect(all).toContain('✔ 全部完成')
  expect(all).not.toContain('━━━━')
})

test('working with no tasks yet still shows the moving block', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const clock = await start($, on)
  await clock.advance(2_000)
  await band($, true)
  const all = text(await status($))
  expect(all).toContain('▸')
  expect(all).toContain('━━━━')
  expect(all).toContain('處理中 · 已 2s')
})
