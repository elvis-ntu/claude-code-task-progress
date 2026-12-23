import { expect, mock, test } from 'claude-code/testing'

// 共用：底下沒有引擎，這些 hook 代替引擎回答
function engine(on: any, langSetting?: string) {
  mock.clock(on)
  mock.store(on)
  on('tool.register', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'task-progress' } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: 'ok' }))
  on('turn.start', (_: unknown, e: { turnId: string }) => ({ turnId: e.turnId }))
  on('prompt.submit', (_: unknown, e: { text: string }) => ({ text: e.text }))
  // Claude Code 自己的語言設定（auto 時先看這個）
  on('config.list', () => ({ value: langSetting ? [{ key: 'language', value: langSetting }] : [] }))
}

async function listAfterOneStep($: any): Promise<string> {
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ turnId: 't1' })
  await $.tool.call({
    tool: 'mcp__task-progress__set_tasks',
    tasks: [{ title: 'x', status: 'in_progress', total: 2, done: 1 }],
  } as never)
  const r = (await $.command.run({ command: 'task-progress', args: 'list' })) as { text?: string }
  return r.text ?? ''
}

// 每種語言：面板標題用那個語言（指定 language 選項）
const TITLES: Record<string, string> = {
  en: 'Task progress',
  'zh-TW': '任務進度',
  'zh-CN': '任务进度',
  ja: 'タスク進捗',
  ko: '작업 진행',
  es: 'Progreso de tareas',
  de: 'Aufgabenfortschritt',
  fr: 'Progression des tâches',
}
for (const [lang, title] of Object.entries(TITLES)) {
  test(`panel text in ${lang}`, { options: { language: lang } }, async ($: any, on: any) => {
    engine(on)
    expect(await listAfterOneStep($)).toContain(title)
  })
}

// 2026-12-23 Elvis：「韓國是 KR，日本是 JP」。language 設成 jp / kr 也要是日文、韓文（之前只認 ja / ko，
// 設 jp 或 kr 會被當成沒設定，照 auto 走，這裡的引擎沒有語言設定，所以落到英文）；ja / ko 照舊（上面那組）。
// 引擎只放行 plugin.json options 列出的值，所以這也同時檢查 jp、kr 有列在那裡
for (const [code, title] of [['jp', 'タスク進捗'], ['kr', '작업 진행']] as const) {
  test(`language "${code}" gives the panel in that language`, { options: { language: code } }, async ($: any, on: any) => {
    engine(on)
    expect(await listAfterOneStep($)).toContain(title)
  })
}
// auto 時 Claude Code 的語言設定寫 jp / kr 也認得（那是自由填寫的文字，大小寫不拘）
for (const [setting, title] of [['jp', 'タスク進捗'], ['kr', '작업 진행'], ['JP', 'タスク進捗'], ['KR', '작업 진행'], ['ja-JP', 'タスク進捗'], ['ko_KR.UTF-8', '작업 진행']] as const) {
  test(`auto reads "${setting}" in Claude Code's language setting`, { options: { language: 'auto' } }, async ($: any, on: any) => {
    engine(on, setting)
    expect(await listAfterOneStep($)).toContain(title)
  })
}

// auto：照 Claude Code 的語言設定（語言名或 locale 都認得）
const AUTO: [string, string][] = [
  ['台灣繁體中文', '任務進度'],
  ['简体中文', '任务进度'],
  ['日本語', 'タスク進捗'],
  ['한국어', '작업 진행'],
  ['Español', 'Progreso de tareas'],
  ['de-DE', 'Aufgabenfortschritt'],
  ['français', 'Progression des tâches'],
]
for (const [setting, title] of AUTO) {
  test(`auto picks the panel language from "${setting}"`, { options: { language: 'auto' } }, async ($: any, on: any) => {
    engine(on, setting)
    expect(await listAfterOneStep($)).toContain(title)
  })
}

// 2026-12-23 Elvis：「進度條要真能顯示這五種語言」。上面只看 /task-progress list 的標題；
// 這裡畫出面板本身（輸入框上方那塊），檢查每一個固定文字都是那個語言：標題、處理中、工具數、
// 已經過多久、花了多久、預估剩餘、全部完成。英文以外的語言，面板上不能出現任何一個英文的固定文字
const PANEL: Record<string, { mid: string[]; done: string }> = {
  en: { mid: ['Task progress 1/3', 'Working', '2 tools', 'elapsed', 'took 10s', 'left'], done: 'All done 3/3' },
  'zh-TW': { mid: ['任務進度 1/3', '處理中', '2 個工具', '已 ', '用 10s', '預估剩餘'], done: '全部完成 3/3' },
  'zh-CN': { mid: ['任务进度 1/3', '处理中', '2 个工具', '已 ', '用时 10s', '预计剩余'], done: '全部完成 3/3' },
  ja: { mid: ['タスク進捗 1/3', '処理中', 'ツール 2 回', '経過', '所要 10s', '残り約'], done: 'すべて完了 3/3' },
  ko: { mid: ['작업 진행 1/3', '처리 중', '도구 2회', '경과', '10s 소요', '남음'], done: '모두 완료 3/3' },
}
const ENGLISH_LABELS = ['Task progress', 'Working', 'tools', 'elapsed', 'took', 'left', 'All done']

const panelText = (n: any): string => (typeof n === 'string' ? n : n && Array.isArray(n.children) ? n.children.map(panelText).join(' ') : '')

async function drawPanel($: any, working: boolean): Promise<string> {
  const ui = await $.ui.mount({
    plugin: 'task-progress',
    component: 'AbovePrompt',
    surface: 'terminal',
    props: { hasSurvey: false, isCollapsed: false, isWorking: working, maxRows: 12, bodyColumns: 100, scroll: { offset: 0, bodyRows: 12 } },
  })
  const text = panelText(await ui.drawn())
  await ui.unmount()
  return text
}

for (const [lang, want] of Object.entries(PANEL)) {
  test(`the panel itself is drawn in ${lang}, every fixed label`, { options: { language: lang } }, async ($: any, on: any) => {
    const clock = mock.clock(on)
    mock.store(on)
    on('tool.register', () => ({ value: undefined }))
    on('command.register', () => ({ value: { command: 'task-progress' } }))
    on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
    on('tool.check', () => ({ decision: 'allow' }))
    on('tool.call', () => ({ result: 'ok' }))
    on('turn.start', (_: unknown, e: { turnId: string }) => ({ turnId: e.turnId }))
    on('turn.complete', () => ({ text: '' }))
    await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
    // 模擬時鐘從 0 開始，0 會被當成「還沒開始」：先走一點時間
    await clock.advance(5_000)
    await $.turn.start({ turnId: 't1' })
    const set = (tasks: object[]) => $.tool.call({ tool: 'mcp__task-progress__set_tasks', tasks } as never)
    await set([{ title: 'a', status: 'in_progress', total: 2, done: 0 }, { title: 'b', status: 'pending' }, { title: 'c', status: 'pending' }])
    await clock.advance(10_000)
    await $.tool.call({ tool: 'Bash', command: 'x' } as never)
    await $.tool.call({ tool: 'Bash', command: 'y' } as never)
    await set([{ title: 'a', status: 'completed' }, { title: 'b', status: 'in_progress', total: 2, done: 1 }])
    await clock.advance(15_000)

    const mid = await drawPanel($, true)
    for (const label of want.mid) expect(mid).toContain(label)
    if (lang !== 'en') for (const label of ENGLISH_LABELS) expect(mid).not.toContain(label)

    await set([{ title: 'b', status: 'completed' }, { title: 'c', status: 'completed' }])
    await $.turn.complete({ turnId: 't1', answer: 'ok.', durationMs: 25_000, isAborted: false, reason: 'answer' })
    const end = await drawPanel($, false)
    expect(end).toContain(want.done)
    if (lang !== 'en') for (const label of ENGLISH_LABELS) expect(end).not.toContain(label)
  })
}
