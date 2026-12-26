import { expect, mock, test } from 'claude-code/testing'

// Not a test of behaviour: it drives the plugin through a sample job and prints what the
// plugin itself draws (the element tree), so the README pictures show real output.

type Loc = { prompt: string; reply: string; final: string; question: string; job: string; tasks: string[]; mini: string[] }
const L: Record<string, Loc> = {
  en: {
    prompt: 'Migrate the orders API to v2 and keep the tests green',
    reply: "I'll map the routes first, then migrate the handlers one by one.",
    final: 'Done. All 12 handlers are on v2 and the 148 tests pass.',
    question: 'Should I also remove the old v1 routes?',
    job: 'v2 API',
    tasks: ['Map the v1 routes', 'Write the migration script', 'Update 12 endpoint handlers', 'Run the test suite', 'Write release notes'],
    mini: ['Map the routes', 'Update handlers', 'Run the tests'],
  },
  'zh-TW': {
    prompt: '把訂單 API 升級到 v2，測試要全部通過',
    reply: '我先盤點現有路由，再逐一改寫處理程式。',
    final: '完成。12 個處理程式都已升到 v2，148 個測試全部通過。',
    question: '要我順便移除舊的 v1 路由嗎？',
    job: '改寫 v2 API',
    tasks: ['盤點 v1 路由', '撰寫遷移腳本', '改寫 12 個端點處理程式', '執行測試', '撰寫發版說明'],
    mini: ['盤點路由', '改寫處理程式', '執行測試'],
  },
  'zh-CN': {
    prompt: '把订单 API 升级到 v2，测试要全部通过',
    reply: '我先梳理现有路由，再逐个改写处理程序。',
    final: '完成。12 个处理程序都已升级到 v2，148 个测试全部通过。',
    question: '要我顺便移除旧的 v1 路由吗？',
    job: '改写 v2 API',
    tasks: ['梳理 v1 路由', '编写迁移脚本', '改写 12 个端点处理程序', '运行测试', '编写发布说明'],
    mini: ['梳理路由', '改写处理程序', '运行测试'],
  },
  ja: {
    prompt: '注文 API を v2 に移行して、テストをすべて通して',
    reply: 'まず既存のルートを洗い出し、ハンドラーを順番に書き換えます。',
    final: '完了しました。12 個のハンドラーはすべて v2 になり、148 件のテストが通っています。',
    question: '古い v1 ルートも削除しますか？',
    job: 'v2 API',
    tasks: ['v1 ルートの洗い出し', '移行スクリプトの作成', '12 個のハンドラーを更新', 'テストの実行', 'リリースノートの作成'],
    mini: ['ルートの確認', 'ハンドラー更新', 'テスト実行'],
  },
  ko: {
    prompt: '주문 API를 v2로 마이그레이션하고 테스트를 모두 통과시켜 줘',
    reply: '먼저 기존 라우트를 정리한 다음 핸들러를 하나씩 수정하겠습니다.',
    final: '완료했습니다. 핸들러 12개가 모두 v2로 전환되었고 테스트 148개가 통과했습니다.',
    question: '기존 v1 라우트도 삭제할까요?',
    job: 'v2 API',
    tasks: ['v1 라우트 정리', '마이그레이션 스크립트 작성', '엔드포인트 핸들러 12개 수정', '테스트 실행', '릴리스 노트 작성'],
    mini: ['라우트 정리', '핸들러 수정', '테스트 실행'],
  },
}

const TICK = 120
const SET = 'mcp__task-progress__set_tasks'
const out = (o: object) => console.log('@@SHOT ' + JSON.stringify(o))

type Step = { ticks?: number; tools?: number; tasks?: object[]; reset?: boolean }
const ip = (title: string, done: number, total: number) => ({ title, status: 'in_progress', done, total })
const pend = (title: string) => ({ title, status: 'pending' })
const fin = (title: string) => ({ title, status: 'completed' })

function engine(on: any) {
  const clock = mock.clock(on)
  mock.store(on)
  on('tool.register', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'task-progress' } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('tool.check', () => ({ decision: 'allow' }))
  // a call with run_in_background goes on after the reply; it has printed 9/12 so far
  on('tool.call', (_: unknown, e: { run_in_background?: boolean }) =>
    e.run_in_background ? { result: { backgroundTaskId: 'b1', backgroundOutputPath: '/out/b1' } } : { result: 'ok' },
  )
  on('fs.stat', () => ({ value: { kind: 'file', size: 14, mtimeMs: 0, isLink: false } }))
  on('fs.read', () => ({ value: '9/12 orders.ts\n' }))
  on('classic.PermissionDenied', () => ({}))
  on('turn.start', (_: unknown, e: { turnId: string }) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('ui.render', { component: 'Spinner' }, (_: unknown, e: any) => h('Text', {}, String(e.props.suffix ?? '')))
  on('ui.render', { component: 'TurnDuration' }, () => h('Text', {}, 'LINE'))
  return clock
}

async function panel($: any, surface: string, cols: number, working: boolean) {
  const ui = await $.ui.mount({
    plugin: 'task-progress',
    component: 'AbovePrompt',
    surface,
    props: { hasSurvey: false, isCollapsed: false, isWorking: working, maxRows: 12, bodyColumns: cols, scroll: { offset: 0, bodyRows: 12 } },
  })
  const tree = await ui.drawn()
  await ui.unmount()
  return tree
}

async function suffix($: any): Promise<string> {
  const ui = await $.ui.mount({
    plugin: 'task-progress',
    component: 'Spinner',
    surface: 'terminal',
    requestId: 'main',
    props: { word: 'Simmering', message: null, suffix: '', mode: 'tool-use' },
  })
  const t: any = await ui.drawn()
  await ui.unmount()
  return ((t && t.children) || []).join('')
}

async function badge($: any, durationMs: number) {
  const ui = await $.ui.mount({ plugin: 'task-progress', requestId: 'm1', surface: 'terminal', component: 'TurnDuration', props: { word: 'Worked', durationMs } })
  const t: any = await ui.drawn()
  await ui.unmount()
  return t
}

// One step of the job: time passes, some tools run, then Claude reports with set_tasks
async function step($: any, clock: any, s: Step): Promise<number> {
  const ms = (s.ticks ?? 0) * TICK
  if (ms > 0) await clock.advance(ms)
  for (let i = 0; i < (s.tools ?? 0); i++) await $.tool.call({ tool: 'Bash', command: 'npm test' } as never)
  if (s.tasks) await $.tool.call({ tool: SET, tasks: s.tasks, ...(s.reset ? { reset: true } : {}) } as never)
  return ms
}

async function begin($: any, clock: any, surface: string) {
  // the mock clock starts at 0, and a task started at time 0 would count as never started
  await clock.advance(5000)
  await $.session.start({ cwd: '/', surface, isInteractive: true })
  await $.turn.start({ turnId: 't1' })
}

// The long job of the animation: five tasks, about three minutes
function heroSteps(T: string[]): Step[] {
  const s: Step[] = [
    { ticks: 0, tasks: [ip(T[0]!, 0, 4), pend(T[1]!), pend(T[2]!), pend(T[3]!), pend(T[4]!)], reset: true },
    { ticks: 41 },
    { ticks: 41, tools: 2, tasks: [ip(T[0]!, 1, 4)] },
    { ticks: 41 },
    { ticks: 41, tools: 3, tasks: [ip(T[0]!, 2, 4)] },
    { ticks: 41, tools: 1, tasks: [ip(T[0]!, 3, 4)] },
    { ticks: 41 },
    { ticks: 41, tools: 2, tasks: [fin(T[0]!), ip(T[1]!, 0, 2)] },
    { ticks: 41 },
    { ticks: 41, tools: 2, tasks: [ip(T[1]!, 1, 2)] },
    { ticks: 41 },
    { ticks: 41 },
    { ticks: 41, tools: 1, tasks: [fin(T[1]!), ip(T[2]!, 0, 12)] },
  ]
  for (let n = 1; n <= 11; n++) {
    s.push({ ticks: 41, tools: 1, tasks: [ip(T[2]!, n, 12)] })
    if (n === 2 || n === 4 || n === 7 || n === 10) s.push({ ticks: 41 })
  }
  s.push(
    { ticks: 41, tools: 1, tasks: [fin(T[2]!), ip(T[3]!, 0, 3)] },
    { ticks: 41 },
    { ticks: 41 },
    { ticks: 41, tools: 1, tasks: [ip(T[3]!, 1, 3)] },
    { ticks: 41 },
    { ticks: 41, tools: 1, tasks: [ip(T[3]!, 2, 3)] },
    { ticks: 41 },
    { ticks: 41, tools: 1, tasks: [fin(T[3]!), ip(T[4]!, 0, 1)] },
    { ticks: 41 },
    { ticks: 41 },
  )
  return s
}
// The frame the still pictures use: 2 of 5 done, the third at 7/12
const HERO_MID = 22

// The short job of the gallery cards: three tasks
function miniSteps(M: string[]): Step[] {
  return [
    { ticks: 0, tasks: [ip(M[0]!, 0, 3), pend(M[1]!), pend(M[2]!)], reset: true },
    { ticks: 120, tools: 2, tasks: [ip(M[0]!, 1, 3)] },
    { ticks: 115, tools: 2, tasks: [ip(M[0]!, 2, 3)] },
    { ticks: 118, tools: 1, tasks: [fin(M[0]!), ip(M[1]!, 0, 12)] },
    { ticks: 100, tools: 2, tasks: [ip(M[1]!, 3, 12)] },
    { ticks: 130, tools: 3, tasks: [ip(M[1]!, 5, 12)] },
    { ticks: 127, tools: 2, tasks: [ip(M[1]!, 7, 12)] },
    { ticks: 46 },
  ]
}

async function runAll($: any, clock: any, steps: Step[]): Promise<number> {
  let ms = 0
  for (const s of steps) ms += await step($, clock, s)
  return ms
}

for (const lang of Object.keys(L)) {
  const loc = L[lang]!

  // ---- the animation: every step of the long job, then the finished state
  test(`hero ${lang}`, { options: { language: lang } }, async ($: any, on: any) => {
    const clock = engine(on)
    await begin($, clock, 'terminal')
    const steps = heroSteps(loc.tasks)
    const frames: object[] = []
    let ms = 0
    for (const s of steps) {
      ms += await step($, clock, s)
      frames.push({ tree: await panel($, 'terminal', 80, true), suffix: await suffix($), ms })
    }
    ms += await step($, clock, { ticks: 41, tools: 1, tasks: [fin(loc.tasks[4]!)] })
    await $.turn.complete({ turnId: 't1', answer: loc.final, durationMs: ms, isAborted: false, reason: 'answer' })
    frames.push({ tree: await panel($, 'terminal', 80, false), badge: await badge($, ms), ms, done: true })
    out({ id: 'hero', lang, loc, frames, mid: HERO_MID })
    expect(frames.length).toBeGreaterThan(10)
  })

  // ---- the desktop app: same job at the same moment
  test(`desktop ${lang}`, { options: { language: lang } }, async ($: any, on: any) => {
    const clock = engine(on)
    await begin($, clock, 'desktop')
    await runAll($, clock, heroSteps(loc.tasks).slice(0, HERO_MID + 1))
    out({ id: 'desktop', lang, tree: await panel($, 'desktop', 96, true) })
  })

  // ---- layouts
  for (const layout of ['compact', 'header']) {
    test(`layout ${layout} ${lang}`, { options: { language: lang, layout } }, async ($: any, on: any) => {
      const clock = engine(on)
      await begin($, clock, 'terminal')
      await runAll($, clock, heroSteps(loc.tasks).slice(0, HERO_MID + 1))
      out({ id: 'layouts', lang, key: layout, label: `layout: "${layout}"`, tree: await panel($, 'terminal', 80, true) })
    })
  }

  // ---- bar styles in the terminal
  for (const barStyle of ['solid', 'blocks', 'dots', 'line', 'segments', 'ascii']) {
    test(`bar ${barStyle} ${lang}`, { options: { language: lang, barStyle } }, async ($: any, on: any) => {
      const clock = engine(on)
      await begin($, clock, 'terminal')
      await runAll($, clock, miniSteps(loc.mini))
      out({ id: 'bars', lang, key: barStyle, label: `barStyle: "${barStyle}"`, tree: await panel($, 'terminal', 60, true) })
    })
  }

  // ---- bar styles in the desktop app
  for (const barStyle of ['candy', 'stripes', 'glossy', 'neon']) {
    test(`deskbar ${barStyle} ${lang}`, { options: { language: lang, barStyle } }, async ($: any, on: any) => {
      const clock = engine(on)
      await begin($, clock, 'desktop')
      await runAll($, clock, miniSteps(loc.mini))
      out({ id: 'bars-desktop', lang, key: barStyle, label: `barStyle: "${barStyle}"`, tree: await panel($, 'desktop', 87, true) })
    })
  }

  // ---- color themes, and the dashed track
  for (const theme of ['default', 'ocean', 'sunset', 'neon', 'mono']) {
    test(`theme ${theme} ${lang}`, { options: { language: lang, theme } }, async ($: any, on: any) => {
      const clock = engine(on)
      await begin($, clock, 'terminal')
      await runAll($, clock, miniSteps(loc.mini))
      out({ id: 'themes', lang, key: theme, label: `theme: "${theme}"`, tree: await panel($, 'terminal', 60, true) })
    })
  }
  test(`track dashed ${lang}`, { options: { language: lang, trackStyle: 'dashed' } }, async ($: any, on: any) => {
    const clock = engine(on)
    await begin($, clock, 'terminal')
    await runAll($, clock, miniSteps(loc.mini))
    out({ id: 'themes', lang, key: 'dashed', label: 'trackStyle: "dashed"', tree: await panel($, 'terminal', 60, true) })
  })

  // ---- what the panel says when a reply ends
  test(`state working ${lang}`, { options: { language: lang } }, async ($: any, on: any) => {
    const clock = engine(on)
    await begin($, clock, 'terminal')
    await runAll($, clock, miniSteps(loc.mini))
    out({ id: 'states', lang, key: 'working', tree: await panel($, 'terminal', 60, true) })
  })
  test(`state background ${lang}`, { options: { language: lang } }, async ($: any, on: any) => {
    const clock = engine(on)
    await begin($, clock, 'terminal')
    const ms = await runAll($, clock, miniSteps(loc.mini))
    await $.tool.call({ tool: 'Bash', command: 'node migrate.mjs', description: loc.job, run_in_background: true } as never)
    await $.turn.complete({ turnId: 't1', answer: 'Running.', durationMs: ms, isAborted: false, reason: 'answer' })
    await clock.advance(TICK * 500)
    out({ id: 'states', lang, key: 'background', tree: await panel($, 'terminal', 60, false) })
  })
  test(`state waiting ${lang}`, { options: { language: lang } }, async ($: any, on: any) => {
    const clock = engine(on)
    await begin($, clock, 'terminal')
    const ms = await runAll($, clock, miniSteps(loc.mini))
    await $.turn.complete({ turnId: 't1', answer: loc.question, durationMs: ms, isAborted: false, reason: 'answer' })
    out({ id: 'states', lang, key: 'waiting', tree: await panel($, 'terminal', 60, false) })
  })
  test(`state done ${lang}`, { options: { language: lang } }, async ($: any, on: any) => {
    const clock = engine(on)
    await begin($, clock, 'terminal')
    let ms = await runAll($, clock, miniSteps(loc.mini))
    ms += await step($, clock, { ticks: 90, tools: 2, tasks: [fin(loc.mini[1]!), ip(loc.mini[2]!, 0, 1)] })
    ms += await step($, clock, { ticks: 200, tools: 1, tasks: [fin(loc.mini[2]!)] })
    await $.turn.complete({ turnId: 't1', answer: loc.final, durationMs: ms, isAborted: false, reason: 'answer' })
    out({ id: 'states', lang, key: 'done', tree: await panel($, 'terminal', 60, false) })
  })
  test(`state unfinished ${lang}`, { options: { language: lang } }, async ($: any, on: any) => {
    const clock = engine(on)
    await begin($, clock, 'terminal')
    const ms = await runAll($, clock, miniSteps(loc.mini))
    await $.turn.complete({ turnId: 't1', answer: 'Seven handlers are done.\n\nFive are left.', durationMs: ms, isAborted: false, reason: 'answer' })
    out({ id: 'states', lang, key: 'unfinished', tree: await panel($, 'terminal', 60, false) })
  })
  test(`state blocked ${lang}`, { options: { language: lang } }, async ($: any, on: any) => {
    const clock = engine(on)
    await begin($, clock, 'terminal')
    const ms = await runAll($, clock, miniSteps(loc.mini))
    await $.classic.PermissionDenied({ tool_name: 'Bash', tool_input: {}, tool_use_id: 'u1', reason: 'x' })
    await $.turn.complete({ turnId: 't1', answer: 'The write was refused.', durationMs: ms, isAborted: false, reason: 'answer' })
    out({ id: 'states', lang, key: 'blocked', tree: await panel($, 'terminal', 60, false) })
  })
}
