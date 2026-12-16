import { expect, mock, test } from 'claude-code/testing'

// 模型報了進行中的一步後連跑很多工具都沒更新：第 6 個工具結果後面要附一次提醒（只附一次），
// set_tasks 之後重新計算
test('nudges the model once after many tools without set_tasks', async ($, on) => {
  // 底下沒有引擎：這些 hook 代替引擎回答
  mock.clock(on)
  mock.store(on)
  on('tool.register', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'task-progress' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: 'ok' }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.tool.call({
    tool: 'mcp__task-progress__set_tasks',
    tasks: [{ title: 'step one', status: 'in_progress', total: 1, done: 0 }],
  } as never)

  const ctx: (readonly string[] | undefined)[] = []
  for (let i = 0; i < 7; i++) {
    const r = (await $.tool.call({ tool: 'Bash', command: 'ls' } as never)) as { context?: readonly string[] }
    ctx.push(r.context)
  }
  // 前 5 個沒有提醒，第 6 個有，第 7 個不重複
  for (let i = 0; i < 5; i++) expect(ctx[i]?.length ?? 0).toBe(0)
  expect(ctx[5]?.join('')).toContain('step one')
  expect(ctx[6]?.length ?? 0).toBe(0)

  // 回報之後重新數
  await $.tool.call({
    tool: 'mcp__task-progress__set_tasks',
    tasks: [{ title: 'step one', status: 'in_progress', total: 2, done: 1 }],
  } as never)
  const r = (await $.tool.call({ tool: 'Bash', command: 'ls' } as never)) as { context?: readonly string[] }
  expect(r.context?.length ?? 0).toBe(0)
})
