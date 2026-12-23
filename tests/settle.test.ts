import { expect, mock, test } from 'claude-code/testing'

// 共用：底下沒有引擎，這些 hook 代替引擎回答
function engine(on: any) {
  mock.clock(on)
  mock.store(on)
  on('tool.register', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'task-progress' } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: 'ok' }))
  on('turn.start', (_: unknown, e: { turnId: string }) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
}

async function list($: any): Promise<string> {
  const r = (await $.command.run({ command: 'task-progress', args: 'list' })) as { text?: string }
  return r.text ?? ''
}

async function startStep($: any) {
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ turnId: 't1' })
  await $.tool.call({
    tool: 'mcp__task-progress__set_tasks',
    tasks: [{ title: 'step one', status: 'in_progress', total: 1, done: 0 }],
  } as never)
}

// 正常答完：進行中的那步自動完成，模型不用為了收尾再多花一個回合
test('a reply that ends normally completes the in-progress step', { options: { language: 'en' } }, async ($: any, on: any) => {
  engine(on)
  await startStep($)
  await $.turn.complete({ turnId: 't1', answer: 'done', durationMs: 10, isAborted: false, reason: 'answer' })
  const text = await list($)
  expect(text).toContain('1/1')
  expect(text).not.toContain('interrupted')
})

// 被中斷：進行中的那步標「中斷」，不假裝完成
test('an interrupted reply marks the in-progress step interrupted, not done', { options: { language: 'en' } }, async ($: any, on: any) => {
  engine(on)
  await startStep($)
  await $.turn.complete({ turnId: 't1', answer: '', durationMs: 10, isAborted: true, reason: 'aborted' })
  const text = await list($)
  expect(text).toContain('0/1')
  expect(text).toContain('interrupted')
})

// 省 token 模式也要附提醒（不然模型不回報、面板就空了），並多一句「先載入工具」
test('token-saver mode still attaches the reminder, plus how to load the tool', { options: { language: 'en' } }, async ($: any, on: any) => {
  engine(on)
  let ctx: readonly string[] = []
  on('prompt.submit', (_: unknown, e: { text: string; context?: readonly string[] }) => {
    ctx = e.context ?? []
    return { text: e.text }
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.command.run({ command: 'task-progress', args: 'saver on' })
  await $.prompt.submit({ text: 'hi' })
  expect(ctx.join('')).toContain('set_tasks')
  expect(ctx.join('')).toContain('ToolSearch')

  await $.command.run({ command: 'task-progress', args: 'saver off' })
  await $.prompt.submit({ text: 'hi again' })
  expect(ctx.join('')).toContain('set_tasks')
  expect(ctx.join('')).not.toContain('ToolSearch')
})

// 只給模型讀的提醒一律英文（省 token）；介面語言設繁中也一樣，面板文字才照語言
test('the reminder is English even when the panel is Traditional Chinese', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  engine(on)
  let ctx: readonly string[] = []
  on('prompt.submit', (_: unknown, e: { text: string; context?: readonly string[] }) => {
    ctx = e.context ?? []
    return { text: e.text }
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: '你好' })
  expect(ctx.join('')).toContain('list the whole task')
  expect(/[\u4e00-\u9fff]/.test(ctx.join(''))).toBe(false)
  // 面板仍是繁中
  await startStep($)
  expect(await list($)).toContain('任務')
})

// 回答進行中插入的訊息（排隊後中途送出）：不清空面板、不再附提醒；答完後的新提問才清空
test('a message queued mid-reply keeps the panel; the next prompt after the reply clears it', { options: { language: 'en' } }, async ($: any, on: any) => {
  engine(on)
  let ctx: readonly string[] = []
  on('prompt.submit', (_: unknown, e: { text: string; context?: readonly string[] }) => {
    ctx = e.context ?? []
    return { text: e.text }
  })
  await startStep($)
  await $.prompt.submit({ text: 'also measure it' })
  expect(await list($)).toContain('step one')
  expect(ctx.join('')).not.toContain('set_tasks')

  await $.turn.complete({ turnId: 't1', answer: 'done', durationMs: 10, isAborted: false, reason: 'answer' })
  await $.prompt.submit({ text: 'next job' })
  expect(await list($)).not.toContain('step one')
  expect(ctx.join('')).toContain('set_tasks')
})

// 共用：Agent 回「背景啟動」（async_launched），其他工具回 ok；回傳時鐘好讓測試往前撥
function engineBg(on: any) {
  const clock = mock.clock(on)
  mock.store(on)
  on('tool.register', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'task-progress' } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('tool.call', (_: unknown, e: { tool: string; description?: string }) =>
    e.tool === 'Agent' ? { result: { status: 'async_launched', agentId: e.description ?? 'a1' } } : { result: 'ok' },
  )
  on('turn.start', (_: unknown, e: { turnId: string }) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  return clock
}

async function launchAgent($: any, id: string) {
  await $.tool.call({ tool: 'Agent', description: id, prompt: 'x', run_in_background: true } as never)
}

// 死結回歸（2026-12-17）：前一步留下的背景代理，完成通知漏掉了（回答進行中送達、不經過 prompt.submit）。
// 之後新的一步正常答完，仍要自動完成，不能被舊的等待清單卡住、一直計時
test('a stale background agent from an earlier step does not block settling a later step', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engineBg(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ turnId: 't1' })
  // 強制回報：先列任務才能派代理；這一步自己派的代理，回答結束時這一步照理要等它
  await $.tool.call({ tool: 'mcp__task-progress__set_tasks', tasks: [{ title: 'research', status: 'in_progress', total: 1, done: 0 }] } as never)
  await clock.advance(1_000)
  await launchAgent($, 'old-agent')
  await $.turn.complete({ turnId: 't1', answer: 'launched', durationMs: 10, isAborted: false, reason: 'answer' })
  // 代理的完成通知漏掉了；之後新的一步才開始
  await clock.advance(60_000)
  await $.turn.start({ turnId: 't2' })
  await $.tool.call({
    tool: 'mcp__task-progress__set_tasks',
    tasks: [
      { title: 'research', status: 'completed' },
      { title: 'gate and commit', status: 'in_progress', total: 1, done: 0 },
    ],
  } as never)
  await clock.advance(1_000)
  await $.turn.complete({ turnId: 't2', answer: 'done', durationMs: 10, isAborted: false, reason: 'answer' })
  const text = await list($)
  expect(text).toContain('2/2')
  expect(text).not.toContain('interrupted')
})

// 反例：這一步自己發出去的背景代理，還是要等它回來才結算
test('a background agent launched during the step still holds the step open', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engineBg(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ turnId: 't1' })
  await $.tool.call({
    tool: 'mcp__task-progress__set_tasks',
    tasks: [{ title: 'research', status: 'in_progress', total: 1, done: 0 }],
  } as never)
  await clock.advance(1_000)
  await launchAgent($, 'my-agent')
  await $.turn.complete({ turnId: 't1', answer: 'waiting', durationMs: 10, isAborted: false, reason: 'answer' })
  const text = await list($)
  expect(text).toContain('0/1')
})

// 2026-12-17 Elvis：回答以問句結尾時看起來在等他，但面板一直在算時間、看不出來 → 顯示「等待你回應」
test('a reply that ends on a question shows waiting for your reply', { options: { language: 'en' } }, async ($: any, on: any) => {
  engine(on)
  on('prompt.submit', (_: unknown, e: { text: string }) => ({ text: e.text }))
  await startStep($)
  await $.turn.complete({ turnId: 't1', answer: 'Fixed it.\n\nWant me to push this commit to GitHub?', durationMs: 10, isAborted: false, reason: 'answer' })
  expect(await list($)).toContain('Waiting for your reply')
  // 使用者回答了：等待狀態消失
  await $.prompt.submit({ text: 'yes' })
  await $.turn.start({ turnId: 't2' })
  await $.tool.call({ tool: 'mcp__task-progress__set_tasks', tasks: [{ title: 'push', status: 'in_progress', total: 1, done: 0 }] } as never)
  expect(await list($)).not.toContain('Waiting for your reply')
})

// 問句結尾、問的就是進行中那步（「要我提交嗎？」）：它正卡在等使用者，不補完成、不寫全部完成
// （0.2.27 把它打勾，面板寫「全部完成 3/3」旁邊卻掛著「等待你回應」，提交根本還沒做）
// 問的是別的事時照樣打勾（0.2.34 起），見 asked.test.ts
test('a question-ending reply about the in-progress step leaves it in progress, not done', { options: { language: 'en' } }, async ($: any, on: any) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ turnId: 't1' })
  await $.tool.call({
    tool: 'mcp__task-progress__set_tasks',
    tasks: [{ title: 'run tests, bump, commit', status: 'in_progress', total: 1, done: 0 }],
  } as never)
  await $.turn.complete({ turnId: 't1', answer: 'Tests pass.\n\nShall I commit and push?', durationMs: 10, isAborted: false, reason: 'answer' })
  const text = await list($)
  expect(text).toContain('Waiting for your reply')
  expect(text).toContain('● run tests, bump, commit')
  expect(text).not.toContain('✓ run tests, bump, commit')
  expect(text).not.toContain('All done')
})

test('a reply that ends on a statement does not show waiting', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  engine(on)
  await startStep($)
  await $.turn.complete({ turnId: 't1', answer: '要推嗎？我先說明一下。\n\n這個任務已收工。', durationMs: 10, isAborted: false, reason: 'answer' })
  expect(await list($)).not.toContain('等待你回應')
})

test('a full-width question mark with trailing bold also counts', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  engine(on)
  await startStep($)
  await $.turn.complete({ turnId: 't1', answer: '修好了。\n\n**要我把外掛推上 GitHub 嗎？**', durationMs: 10, isAborted: false, reason: 'answer' })
  expect(await list($)).toContain('等待你回應')
})

// 選擇題開著的時候：進行中那步不計時，改顯示等待；回答後恢復
test('an open AskUserQuestion stops the step timer and shows waiting', { options: { language: 'en' } }, async ($: any, on: any) => {
  mock.clock(on)
  mock.store(on)
  on('tool.register', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'task-progress' } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('turn.start', (_: unknown, e: { turnId: string }) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  let during = ''
  on('tool.call', async (_: unknown, e: { tool: string }) => {
    if (e.tool === 'AskUserQuestion') during = await list($)
    return { result: 'ok' }
  })
  await startStep($)
  await $.tool.call({ tool: 'AskUserQuestion', questions: [] } as never)
  expect(during).toContain('Waiting for your reply')
  expect(await list($)).not.toContain('Waiting for your reply')
})

// 面板真的畫出「等待你回應」徽章（終端機與桌面版都畫得出來，不報錯）
test('the panel draws the waiting badge on terminal and desktop', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  engine(on)
  await startStep($)
  await $.turn.complete({ turnId: 't1', answer: '要我推上 GitHub 嗎？', durationMs: 10, isAborted: false, reason: 'answer' })
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({
      plugin: 'task-progress',
      component: 'AbovePrompt',
      surface,
      props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 100, scroll: { offset: 0, bodyRows: 10 } },
    })
    const badge = await ui.find({ type: 'Text', text: /等待你回應/ })
    expect(badge?.text).toContain('等待你回應')
    await ui.unmount()
  }
})

// 面板只認問句：工具說明要叫模型在需要使用者時用問句結尾
test('the set_tasks description asks Claude to end on a question when it needs the user', { options: { language: 'en' } }, async ($: any, on: any) => {
  let desc = ''
  mock.clock(on)
  mock.store(on)
  on('tool.register', (_: unknown, e: { description?: string }) => {
    desc = e.description ?? desc
    return { value: undefined }
  })
  on('command.register', () => ({ value: { command: 'task-progress' } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  expect(desc).toContain('end the reply with that as a question')
})

// 2026-12-17 Elvis：查到已是最新版、後兩步用不到，模型忘了拿掉 → 面板寫「還有 2 項沒做完」。
// 正常答完（不是問句）時，從沒開始的步驟標「略過」，不算沒做完，也不算進完成數
async function threeSteps($: any) {
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ turnId: 't1' })
  await $.tool.call({
    tool: 'mcp__task-progress__set_tasks',
    tasks: [
      { title: 'check version', status: 'in_progress', total: 1, done: 0 },
      { title: 'pull update', status: 'pending' },
      { title: 'verify update', status: 'pending' },
    ],
  } as never)
}

test('steps never started when a reply ends normally are skipped, and the job reads as done', { options: { language: 'en' } }, async ($: any, on: any) => {
  engine(on)
  await threeSteps($)
  await $.turn.complete({ turnId: 't1', answer: 'Already on the latest version.', durationMs: 10, isAborted: false, reason: 'answer' })
  const text = await list($)
  expect(text).toContain('1/1')
  expect(text).toContain('100%')
  expect(text).toContain('skipped (not needed)')
  expect(text).not.toContain('not settled')
})

test('a reply that ends on a question keeps the unstarted steps for after the answer', { options: { language: 'en' } }, async ($: any, on: any) => {
  engine(on)
  await threeSteps($)
  await $.turn.complete({ turnId: 't1', answer: 'A new version is out. Want me to update?', durationMs: 10, isAborted: false, reason: 'answer' })
  const text = await list($)
  // 進行中那步也留著：它正在等使用者回答（0.2.28 起不再補完成）
  expect(text).toContain('0/3')
  expect(text).toContain('● check version')
  expect(text).not.toContain('skipped')
})

test('an interrupted reply leaves unstarted steps not settled, not skipped', { options: { language: 'en' } }, async ($: any, on: any) => {
  engine(on)
  await threeSteps($)
  await $.turn.complete({ turnId: 't1', answer: '', durationMs: 10, isAborted: true, reason: 'aborted' })
  const text = await list($)
  expect(text).toContain('not settled')
  expect(text).not.toContain('skipped')
})

test('a skipped step picked up again in a later reply counts again', { options: { language: 'en' } }, async ($: any, on: any) => {
  engine(on)
  await threeSteps($)
  await $.turn.complete({ turnId: 't1', answer: 'Done for now.', durationMs: 10, isAborted: false, reason: 'answer' })
  await $.turn.start({ turnId: 't2' })
  await $.tool.call({ tool: 'mcp__task-progress__set_tasks', tasks: [{ title: 'pull update', status: 'in_progress', total: 1, done: 0 }] } as never)
  const text = await list($)
  expect(text).toContain('1/2')
  expect(text).toContain('● pull update  0%')
  expect(text).not.toContain('pull update  —  skipped')
})

test('the panel draws a skipped step on terminal and desktop', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  engine(on)
  await threeSteps($)
  await $.turn.complete({ turnId: 't1', answer: '已是最新版。', durationMs: 10, isAborted: false, reason: 'answer' })
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({
      plugin: 'task-progress',
      component: 'AbovePrompt',
      surface,
      props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 100, scroll: { offset: 0, bodyRows: 10 } },
    })
    expect((await ui.find({ type: 'Text', text: /略過（用不到）/ }))?.text).toContain('略過')
    expect((await ui.find({ type: 'Text', text: /全部完成 1\/1/ }))?.text).toContain('全部完成')
    await ui.unmount()
  }
})

// ---------- 0.2.26：面板一定要出現 ----------

// 只聊天、沒用工具、以問句結尾：沒有任務也要畫「等待你回應」
test('a question-ending reply with no tasks still draws the waiting badge', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ turnId: 't1' })
  await $.turn.complete({ turnId: 't1', answer: '要我補完，還是先還原？', durationMs: 10, isAborted: false, reason: 'answer' })
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({
      plugin: 'task-progress',
      component: 'AbovePrompt',
      surface,
      props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 100, scroll: { offset: 0, bodyRows: 10 } },
    })
    expect((await ui.find({ type: 'Text', text: /等待你回應/ }))?.text).toContain('等待你回應')
    await ui.unmount()
  }
})

// 強制回報用的引擎：記下哪些工具真的跑到引擎
function engineSeen(on: any, seen: string[]) {
  mock.clock(on)
  mock.store(on)
  on('tool.register', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'task-progress' } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('tool.call', (_: unknown, e: { tool: string }) => {
    seen.push(e.tool)
    return { result: 'ok' }
  })
  on('turn.start', (_: unknown, e: { turnId: string }) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
}

test('a tool used before any set_tasks is refused, and goes through after reporting', { options: { language: 'en' } }, async ($: any, on: any) => {
  const seen: string[] = []
  engineSeen(on, seen)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ turnId: 't1' })
  const refused = await $.tool.call({ tool: 'Read', file_path: '/x' } as never)
  expect(JSON.stringify(refused)).toContain('set_tasks')
  expect(seen).not.toContain('Read')
  await $.tool.call({ tool: 'mcp__task-progress__set_tasks', tasks: [{ title: 'read', status: 'in_progress', total: 1, done: 0 }] } as never)
  await $.tool.call({ tool: 'Read', file_path: '/x' } as never)
  expect(seen).toContain('Read')
})

test('ToolSearch and subagent tools are never refused', { options: { language: 'en' } }, async ($: any, on: any) => {
  const seen: string[] = []
  engineSeen(on, seen)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ turnId: 't1' })
  await $.tool.call({ tool: 'ToolSearch', query: 'select:mcp__task-progress__set_tasks' } as never)
  await $.tool.call({ tool: 'Read', file_path: '/x', agentId: 'sub1' } as never)
  expect(seen).toEqual(['ToolSearch', 'Read'])
})

test('requireReport off never refuses', { options: { language: 'en', requireReport: 'off' } }, async ($: any, on: any) => {
  const seen: string[] = []
  engineSeen(on, seen)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ turnId: 't1' })
  await $.tool.call({ tool: 'Read', file_path: '/x' } as never)
  expect(seen).toEqual(['Read'])
})

test('after 4 refusals in one turn, tools go through (set_tasks itself may be unavailable)', { options: { language: 'en' } }, async ($: any, on: any) => {
  const seen: string[] = []
  engineSeen(on, seen)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ turnId: 't1' })
  for (let i = 0; i < 5; i++) await $.tool.call({ tool: 'Read', file_path: '/x' } as never)
  expect(seen).toEqual(['Read'])
})
