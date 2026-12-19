import { expect, mock, test } from 'claude-code/testing'

// 2026-12-19 Elvis 截圖（VS Code 終端機、GPU 加速關閉）：
// 1.「右下角改成「出發」：滑到港口…」那列，「：」之後的字和整條進度條往左偏 1 格（DOM 繪圖照字型寬度排，UI 字型把「：」壓成半形寬）
// 2.「處理中」列的跑馬燈框寬 16、任務列的 solid 進度條框寬 14，後面的「—」和工具數往右多推 2 格

function engine(on: any) {
  const clock = mock.clock(on)
  mock.store(on)
  on('tool.register', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'task-progress' } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('tool.check', () => ({ decision: 'allow' }))
  on('tool.call', () => ({ result: 'ok' }))
  on('turn.start', (_: unknown, e: { turnId: string }) => ({ turnId: e.turnId }))
  return clock
}

async function draw($: any, on: any, surface: 'terminal' | 'desktop') {
  const clock = engine(on)
  await $.session.start({ cwd: '/', surface, isInteractive: true })
  await $.turn.start({ turnId: 't1' })
  await $.tool.call({
    tool: 'mcp__task-progress__set_tasks',
    tasks: [
      { title: '右下角改成「出發」：滑到港口再自動開地圖', status: 'completed' },
      { title: '主線和冒險合成一張地圖、一套開放規則', status: 'completed' },
      { title: '截手機／iPad／電腦圖給 Elvis 看', status: 'in_progress', total: 3, done: 0 },
    ],
  } as never)
  await clock.advance(1_000)
  const ui = await $.ui.mount({
    plugin: 'task-progress',
    component: 'AbovePrompt',
    surface,
    props: { hasSurvey: false, isCollapsed: false, isWorking: true, maxRows: 10, bodyColumns: 120, scroll: { offset: 0, bodyRows: 10 } },
  })
  const tree = await ui.drawn()
  await ui.unmount()
  return tree
}

const text = (n: any): string =>
  typeof n === 'string' ? n : n && Array.isArray(n.children) ? n.children.map(text).join('') : ''

// 每一列（面板最外層的直接子節點）裡，各個固定寬度框的寬度
const widths = (row: any): number[] => (row.children ?? []).map((c: any) => c?.props?.width ?? -1)

test('terminal rows keep every fixed-width column at the same width', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const tree: any = await draw($, on, 'terminal')
  const rows = tree.children.filter((r: any) => r && r.type === 'Box')
  // 標題列 + 3 個任務 + 處理中
  expect(rows.length).toBe(5)
  const task = widths(rows[1])
  const working = widths(rows[4])
  expect(text(rows[4])).toContain('處理中')
  // 任務列：圖示、名稱、進度條、百分比；處理中列：圖示、名稱、跑馬燈、「—」
  expect(working.slice(0, 4)).toEqual(task.slice(0, 4))
  // 標題列的第一格 = 圖示 + 間隔 + 名稱，後面的進度條和百分比同寬
  expect(widths(rows[0])[0]).toBe(task[0] + 1 + task[1])
  expect(widths(rows[0]).slice(1, 3)).toEqual(task.slice(2, 4))
})

test('terminal titles swap full-width colons for half-width ones, desktop keeps them', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  // 只看畫出來的文字（React 的 key 不會顯示）
  const term = text(await draw($, on, 'terminal'))
  expect(term).toContain('右下角改成「出發」: 滑到港口再自動開地圖')
  expect(term).not.toContain('：')
  // 其他全形字不動
  expect(term).toContain('截手機／iPad／電腦圖給 Elvis 看')
})

test('desktop titles are drawn as written', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const desk = text(await draw($, on, 'desktop'))
  expect(desk).toContain('右下角改成「出發」：滑到港口再自動開地圖')
})
