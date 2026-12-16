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
