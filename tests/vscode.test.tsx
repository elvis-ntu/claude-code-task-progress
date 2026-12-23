import { expect, mock, test } from 'claude-code/testing'

// 2026-12-23 Elvis 截圖（VS Code 擴充，面板約 61 格寬）：每個任務佔兩行再加一行空白，列距約 58px。
// VS Code 擴充的橫列預設「放不下就換行」，gap={1} 同時是一整行高的行距；進度條固定 180px（約 26 格），
// 名稱欄卻照終端機的 14 格進度條算，尾端的時間（「用 4m39s」）永遠放不下、被擠到下一行。
// 0.2.33 起：桌面版／VS Code 擴充的任務列不換行、行距 0，進度條照面板寬度縮短，尾端留 17 格。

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
  return clock
}

const TITLES = ['設計日常 pose（吃草、低頭、甩尾）', '試產生 + 檢查 pose', '重新產生 horse_pose_sheet', '重新產生 cow_pose_sheet', '更新說明文件']

// 截圖的五步。finished：全部做完、回答結束（標題列是「全部完成 5/5」）；否則第三步進行中（有「處理中」列）
async function draw($: any, on: any, surface: 'terminal' | 'desktop' | 'vscode', bodyColumns: number, finished: boolean) {
  const clock = engine(on)
  const set = (doneN: number) =>
    $.tool.call({
      tool: 'mcp__task-progress__set_tasks',
      tasks: TITLES.map((title, i) =>
        i < doneN ? { title, status: 'completed' } : i === doneN ? { title, status: 'in_progress', total: 2, done: 0 } : { title, status: 'pending' },
      ),
    } as never)
  await $.session.start({ cwd: '/', surface, isInteractive: true })
  await $.turn.start({ turnId: 't1' })
  const upto = finished ? TITLES.length : 2
  for (let n = 0; n <= upto; n++) {
    await set(n)
    await clock.advance(79_000)
  }
  if (finished) await $.turn.complete({ turnId: 't1', answer: '都做完了。', durationMs: 475_000, isAborted: false, reason: 'answer' })
  const ui = await $.ui.mount({
    plugin: 'task-progress',
    component: 'AbovePrompt',
    surface,
    props: { hasSurvey: false, isCollapsed: false, isWorking: !finished, maxRows: 48, bodyColumns, scroll: { offset: 0, bodyRows: 48 } },
  })
  const tree: any = await ui.drawn()
  await ui.unmount()
  return tree
}

const text = (n: any): string =>
  typeof n === 'string' ? n : n && Array.isArray(n.children) ? n.children.map(text).join('') : ''
const rowsOf = (tree: any): any[] => tree.children.filter((r: any) => r && r.type === 'Box')
// 一列裡的 Svg（進度條或跑馬燈）
const svgOf = (n: any): any => (!n || typeof n === 'string' ? null : n.type === 'Svg' ? n : (n.children ?? []).map(svgOf).find(Boolean) ?? null)
// VS Code 預設 13px 的 Segoe UI，一格（"0"）7px
const CELL_PX = 7
// 一列裡固定寬度的欄加上間隔，一共佔幾格（最後一個子節點是尾端文字，不算）
function fixedCells(row: any): number {
  const kids: any[] = row.children.slice(0, -1)
  const cells = kids.map(k => (svgOf(k) ? svgOf(k).props.width / CELL_PX : k.props.width))
  return cells.reduce((a, b) => a + b, 0) + kids.length * (row.props.columnGap ?? row.props.gap)
}

test('vscode: every task row stays on one line with no blank line between rows', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const tree = await draw($, on, 'vscode', 61, true)
  const rows = rowsOf(tree)
  // 標題列 + 5 個任務
  expect(rows.length).toBe(6)
  expect(text(rows[0])).toContain('全部完成 5/5')
  expect(text(rows[0])).toContain('5 項 · 共用')
  expect(text(rows[1])).toContain('用 1m19s')
  for (const row of rows) {
    // 不換行；就算介面仍然換行，行距也是 0（gap 在 VS Code 擴充同時是一整行高的行距）
    expect(row.props.flexWrap).toBe('nowrap')
    expect(row.props.rowGap).toBe(0)
    expect(row.props.columnGap).toBe(1)
    expect(row.props.gap).toBeUndefined()
  }
})

test('vscode: at 61 columns the bar shrinks so the time fits on the same line', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const rows = rowsOf(await draw($, on, 'vscode', 61, true))
  for (const row of rows) {
    // 0.2.32：名稱 19 格、進度條 180px，固定欄加起來 56 格，尾端只剩 3 格
    expect(svgOf(row).props.width).toBe(84)
    // 兩側留白 2 格；尾端文字至少有 17 格（「5 項 · 共用 7m55s」約 15.4 格、「⚠ 還有 2 項沒做完」約 16.4 格）
    expect(61 - 2 - fixedCells(row)).toBeGreaterThanOrEqual(17)
  }
  // 任務列：圖示 3、名稱 18、進度條、百分比 5
  expect(rows[1].children.slice(0, 2).map((c: any) => c.props.width)).toEqual([3, 18])
  expect(rows[1].children[3].props.width).toBe(5)
  // 標題列的第一格 = 圖示 + 間隔 + 名稱
  expect(rows[0].children[0].props.width).toBe(3 + 1 + 18)
})

test('vscode: the Working row sweep is as wide as the bars', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const rows = rowsOf(await draw($, on, 'vscode', 61, false))
  const working = rows[rows.length - 1]
  expect(text(working)).toContain('處理中')
  expect(working.props.flexWrap).toBe('nowrap')
  expect(svgOf(working).props.width).toBe(svgOf(rows[1]).props.width)
  expect(svgOf(working).props.width).toBe(84)
  // 圖示、名稱兩欄和任務列同寬，進度條才會對齊
  expect(working.children.slice(0, 2).map((c: any) => c.props.width)).toEqual(rows[1].children.slice(0, 2).map((c: any) => c.props.width))
})

// 一個測試只能起一次引擎，所以每種介面、每個寬度各一個測試
for (const surface of ['desktop', 'vscode'] as const) {
  test(`${surface}: a wide panel keeps the 30-cell name and the 180px bar`, { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
    const rows = rowsOf(await draw($, on, surface, 120, true))
    expect(svgOf(rows[1]).props.width).toBe(180)
    expect(rows[1].children[1].props.width).toBe(30)
    expect(rows[1].props.flexWrap).toBe('nowrap')
    expect(rows[1].props.rowGap).toBe(0)
  })
}

// 面板越寬，名稱欄和進度條越寬（進度條最多 180px），尾端文字一直留有 17 格：[面板格數, 名稱格數, 進度條 px]
const WIDTHS: [number, number, number][] = [
  [53, 10, 84],
  [61, 18, 84],
  [70, 23, 112],
  [80, 29, 140],
  [87, 30, 180],
  [100, 30, 180],
]
for (const [columns, nameW, barPx] of WIDTHS) {
  test(`vscode: ${columns} columns → name ${nameW} cells, bar ${barPx}px, 17 cells left for the time`, { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
    const rows = rowsOf(await draw($, on, 'vscode', columns, true))
    expect(rows[1].children[1].props.width).toBe(nameW)
    expect(svgOf(rows[1]).props.width).toBe(barPx)
    expect(columns - 2 - fixedCells(rows[1])).toBeGreaterThanOrEqual(17)
  })
}

test('terminal: rows are drawn as before (gap 1, character bar, 19-cell name at 61 columns)', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const rows = rowsOf(await draw($, on, 'terminal', 61, true))
  expect(rows.length).toBe(6)
  for (const row of rows) {
    expect(row.props.gap).toBe(1)
    expect(row.props.flexWrap).toBeUndefined()
    expect(row.props.rowGap).toBeUndefined()
    expect(row.props.alignItems).toBeUndefined()
    expect(svgOf(row)).toBeNull()
  }
  // 圖示 3、名稱 61 - 14 - 28 = 19、進度條 14、百分比 5
  expect(rows[1].children.slice(0, 4).map((c: any) => c.props.width)).toEqual([3, 19, 14, 5])
})
