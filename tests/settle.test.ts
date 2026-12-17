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
  await launchAgent($, 'old-agent')
  await $.turn.complete({ turnId: 't1', answer: 'launched', durationMs: 10, isAborted: false, reason: 'answer' })
  await clock.advance(60_000)
  await $.turn.start({ turnId: 't2' })
  await $.tool.call({
    tool: 'mcp__task-progress__set_tasks',
    tasks: [{ title: 'gate and commit', status: 'in_progress', total: 1, done: 0 }],
  } as never)
  await clock.advance(1_000)
  await $.turn.complete({ turnId: 't2', answer: 'done', durationMs: 10, isAborted: false, reason: 'answer' })
  const text = await list($)
  expect(text).toContain('1/1')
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
