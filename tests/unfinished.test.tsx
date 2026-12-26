import { expect, mock, test } from 'claude-code/testing'

// 2026-12-17 Elvis 截圖：「commit / push / 部署」那步，push 被 auto mode 擋下，回覆也寫了
// 「剩下 push 到 main，接著部署」，面板卻打勾、寫「全部完成 4/4」，結束行是綠色「完成」。
// 0.2.30 起：這步有工具被擋、或回覆最後一段說還有剩，都不打勾。

const SCREENSHOT_ANSWER =
  '檢查\n- 主城測試 9 個全過。\n\n這次只在本機 commit 了（380cf90，在 D:\\Elvis\\NTU\\Claygo-Monstar-stopnav）。剩下 push 到 main，接著部署，你在手機上才看得到。'

// 底下沒有引擎：這些 hook 代替引擎回答。deniedTools 裡的工具，權限判斷（tool.check）回 deny
function engine(on: any, deniedTools: string[] = []) {
  const clock = mock.clock(on)
  mock.store(on)
  on('tool.register', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'task-progress' } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('tool.check', (_: unknown, e: { tool: string }) =>
    deniedTools.includes(e.tool) ? { decision: 'deny', reason: 'Blocked by auto mode' } : { decision: 'allow' },
  )
  on('tool.call', () => ({ result: 'ok' }))
  on('classic.PermissionDenied', () => ({}))
  on('turn.start', (_: unknown, e: { turnId: string }) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('ui.render', { component: 'TurnDuration' }, (_: unknown, e: { props: { durationMs: number } }) =>
    h('Text', {}, `Sautéed for ${Math.round(e.props.durationMs / 1000)}s`),
  )
  return clock
}

async function list($: any): Promise<string> {
  const r = (await $.command.run({ command: 'task-progress', args: 'list' })) as { text?: string }
  return r.text ?? ''
}

async function badge($: any, id: string, durationMs: number): Promise<string> {
  const ui = await $.ui.mount({ plugin: 'task-progress', requestId: id, surface: 'terminal', component: 'TurnDuration', props: { word: 'Sautéed', durationMs } })
  const text = JSON.stringify(await ui.drawn())
  await ui.unmount()
  return text
}

// 截圖的四步：前三步做完，最後一步「commit / push / 部署」進行中
async function fourSteps($: any, clock: any, turnId = 't1') {
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ turnId })
  await $.tool.call({
    tool: 'mcp__task-progress__set_tasks',
    tasks: [
      { title: '查出點小地圖後鏡頭停在哪裡', status: 'completed' },
      { title: '改成建築物停在畫面正中間', status: 'completed' },
      { title: '截圖檢查六個地點', status: 'completed' },
      { title: 'commit / push / 部署', status: 'in_progress', total: 2, done: 0 },
    ],
  } as never)
  await clock.advance(1_000)
}

const end = (turnId: string, answer: string, durationMs = 10) => ({ turnId, answer, durationMs, isAborted: false, reason: 'answer' })

// ---------- 截圖重現 ----------

test('the screenshot: push blocked, reply says push and deploy are left → not done, no All done', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const clock = engine(on, ['Bash'])
  await fourSteps($, clock)
  await $.tool.call({ tool: 'Bash', command: 'git commit -m x', tool_use_id: 'u0' } as never)
  await $.tool.call({ tool: 'Bash', command: 'git push origin HEAD:main', tool_use_id: 'u1' } as never)
  await $.turn.complete(end('t1', SCREENSHOT_ANSWER, 349_000))
  const text = await list($)
  expect(text).toContain('任務進度 3/4')
  expect(text).toContain('commit / push / 部署')
  expect(text).toContain('被擋下，沒做完')
  expect(text).not.toContain('✓ commit / push / 部署')
  expect(text).not.toContain('全部完成')
  const b = await badge($, 'm1', 349_000)
  expect(b).toContain('⚠ 沒做完')
  expect(b).not.toContain('✔ 完成')
  expect(b).toContain('Sautéed for 349s')
})

// 只有回覆說還有剩（沒有工具被擋）也不打勾
test('a reply whose last paragraph says work is left does not tick the step', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await fourSteps($, clock)
  await $.turn.complete(end('t1', SCREENSHOT_ANSWER))
  const text = await list($)
  expect(text).toContain('3/4')
  expect(text).toContain('沒做完，回「繼續」就接著做')
  expect(text).not.toContain('全部完成')
  expect(await badge($, 'm1', 10)).toContain('⚠ 沒做完')
})

test('English: "not yet deployed" in the last paragraph leaves the step not done', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await fourSteps($, clock)
  await $.turn.complete(end('t1', 'Fixed the camera.\n\nCommitted locally as 380cf90; it is not yet pushed or deployed.'))
  const text = await list($)
  expect(text).toContain('3/4')
  expect(text).toContain('not done — reply "continue" to go on')
  expect(text).not.toContain('All done')
})

// 沒做完時，後面還沒開始的步驟不能當成「用不到」略過
test('when the step is not done, unstarted steps stay unsettled instead of skipped', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on, ['Bash'])
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ turnId: 't1' })
  await $.tool.call({
    tool: 'mcp__task-progress__set_tasks',
    tasks: [
      { title: 'push', status: 'in_progress', total: 1, done: 0 },
      { title: 'deploy', status: 'pending' },
    ],
  } as never)
  await clock.advance(1_000)
  await $.tool.call({ tool: 'Bash', command: 'git push' } as never)
  await $.turn.complete(end('t1', 'The push was refused.'))
  const text = await list($)
  expect(text).toContain('0/2')
  expect(text).toContain('blocked — not done')
  expect(text).toContain('not settled')
  expect(text).not.toContain('skipped')
})

// ---------- 被擋的各種來源 ----------

test('auto mode denial (classic PermissionDenied) blocks the step', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await fourSteps($, clock)
  await $.classic.PermissionDenied({ tool_name: 'Bash', tool_input: { command: 'git push' }, tool_use_id: 'u1', reason: 'Undermining Oversight' })
  await $.turn.complete(end('t1', 'Done with the camera fix.'))
  const text = await list($)
  expect(text).toContain('blocked — not done')
  expect(text).not.toContain('All done')
})

test('a refusal from beneath the tool call (deny) blocks the step', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = mock.clock(on)
  mock.store(on)
  on('tool.register', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'task-progress' } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('tool.call', (_: unknown, e: { tool: string }) => (e.tool === 'Bash' ? { deny: 'not allowed' } : { result: 'ok' }))
  on('turn.start', (_: unknown, e: { turnId: string }) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  await fourSteps($, clock)
  await $.tool.call({ tool: 'Bash', command: 'git push' } as never)
  await $.turn.complete(end('t1', 'Wrapped up.'))
  expect(await list($)).toContain('blocked — not done')
})

// 子代理被擋：主對話那步不一定因此沒做完
test('a subagent call being denied does not block the main step', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await fourSteps($, clock)
  await $.classic.PermissionDenied({ tool_name: 'Bash', tool_input: {}, tool_use_id: 'u9', reason: 'x', agent_id: 'sub1' })
  await $.turn.complete(end('t1', 'All four steps are done.'))
  const text = await list($)
  expect(text).toContain('4/4')
  expect(text).not.toContain('blocked')
})

// ---------- 不該誤判的情況 ----------

test('a plain finished reply still completes the step (no block, nothing said left)', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await fourSteps($, clock)
  await $.turn.complete(end('t1', '已 push 到 main 並部署完成，手機上重新整理就看得到。'))
  const text = await list($)
  expect(text).toContain('4/4')
  expect(await badge($, 'm1', 10)).toContain('✔ 完成')
})

for (const answer of ['全部做完了，沒有剩下的工作。', 'Pushed and deployed. Nothing remaining.', 'Deployed; no pending changes.']) {
  test(`a negated phrase does not count as work left: ${answer}`, { options: { language: 'en' } }, async ($: any, on: any) => {
    const clock = engine(on)
    await fourSteps($, clock)
    await $.turn.complete(end('t1', answer))
    expect(await list($)).toContain('4/4')
  })
}

// 「剩下」出現在前面的段落（講原因）不算：只看最後一段
test('work-left words in an earlier paragraph do not count', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await fourSteps($, clock)
  await $.turn.complete(end('t1', '原因：上次只剩下 push 沒做。\n\n這次已經 push 並部署好了。'))
  expect(await list($)).toContain('4/4')
})

// 2026-12-26 Elvis 截圖：0.2.37 發佈好、也確認過了，最後一段提到「我還沒在真的終端機上看過」（別的事），
// 那一步卻標「沒做完（回覆說還有剩）」。「還沒」要講到這一步才算
const RELEASED =
  '0.2.37 已經推上 GitHub 的 main（提交 31f0112），這台電腦也裝好了。\n\n'
  + '換版當下已經在背景跑的工作，是舊版記下的，仍會寫「等背景 1 個 shell」；之後新開的才會有名稱和進度。\n\n'
  + '藍色徽章和新的背景列，我還沒在真的終端機上看過。如果顏色或對齊怪怪的，截圖給我就好。'
const oneStep = async ($: any, clock: any, title: string, more: object[] = []) => {
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ turnId: 't1' })
  await $.tool.call({ tool: 'mcp__task-progress__set_tasks', tasks: [{ title, status: 'in_progress', total: 1, done: 0 }, ...more] } as never)
  await clock.advance(1_000)
}

test('the 0.2.37 screenshot: "haven\'t seen it on a real terminal" does not leave the finished check open', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await oneStep($, clock, '確認 GitHub 和這台電腦都是 0.2.37')
  await $.turn.complete(end('t1', RELEASED))
  const text = await list($)
  expect(text).toContain('任務進度 1/1')
  expect(text).not.toContain('沒做完')
  expect(await badge($, 'm1', 10)).toContain('✔ 完成')
})

for (const [title, answer] of [
  ['fix the login bug', 'Fixed and tested.\n\nYou still need to run /reload-plugins in open windows.'],
  ['fix the login bug', 'Fixed. I have not yet looked at the signup page.'],
  ['跑測試', '測試都過。\n\n剩下的檔案也都檢查過了。'],
  ['改 README', '改好了。\n\n其他電腦還沒更新，打 /task-progress update 就好。'],
] as const) {
  test(`"not yet" about something else completes the step: ${answer.split('\n').pop()}`, { options: { language: 'en' } }, async ($: any, on: any) => {
    const clock = engine(on)
    await oneStep($, clock, title)
    await $.turn.complete(end('t1', answer))
    expect(await list($)).toContain('1/1')
  })
}

// 反例：講的就是這一步、或明說事情還有剩，照樣不打勾
for (const [title, answer] of [
  ['部署到正式站', '測試過了。\n\n正式站還沒部署。'],
  ['deploy the site', 'The build is ready.\n\nThe site is up on staging. It is not yet live.'],
  ['畫 45 張圖', '畫了 43 張。\n\n剩下兩張明天畫。'],
  ['migrate the tables', 'Three of nine are in.\n\nSix are left.'],
  ['整理資料', '整理了一半。\n\n還沒弄完。'],
  ['測試登入流程', '改好了。\n\n登入還沒測。'],
] as const) {
  test(`work left on this step keeps it open: ${answer.split('\n').pop()}`, { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
    const clock = engine(on)
    await oneStep($, clock, title)
    await $.turn.complete(end('t1', answer))
    const text = await list($)
    expect(text).toContain('0/1')
    expect(text).toContain('沒做完，回「繼續」就接著做')
    // 寫清楚輪到誰：Claude 停下來了，等再久也不會自己動
    expect(await badge($, 'm1', 10)).toContain('⚠ 沒做完，等你回覆')
  })
}

// 回覆說還沒做的是後面那步：做完的這步打勾，後面那步留著、不當成用不到
test('work left on a later step ticks the finished one and keeps the later one', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await oneStep($, clock, '跑測試', [{ title: '部署到正式站', status: 'pending' }])
  await $.turn.complete(end('t1', '測試都過。\n\n正式站還沒部署。'))
  const text = await list($)
  expect(text).toContain('任務進度 1/2')
  expect(text).toContain('✓ 跑測試')
  expect(text).not.toContain('略過')
  expect(await badge($, 'm1', 10)).toContain('⚠ 沒做完，等你回覆')
})

// 被擋之後，模型自己用別的方法做完、明確標完成：照它說的
test('a step the model marks completed itself after a block stays completed', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on, ['Bash'])
  await fourSteps($, clock)
  await $.tool.call({ tool: 'Bash', command: 'git push' } as never)
  await clock.advance(1_000)
  await $.tool.call({ tool: 'mcp__task-progress__set_tasks', tasks: [{ title: 'commit / push / 部署', status: 'completed' }] } as never)
  await $.turn.complete(end('t1', 'Pushed through the GitHub app instead.'))
  expect(await list($)).toContain('4/4')
  expect(await badge($, 'm1', 10)).toContain('✔ Done')
})

// 同一個呼叫後來跑成功（使用者按允許後重試）：不算被擋
test('a denied call that later goes through (same tool_use_id) does not block', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await fourSteps($, clock)
  await $.classic.PermissionDenied({ tool_name: 'Bash', tool_input: {}, tool_use_id: 'u1', reason: 'x' })
  await $.tool.call({ tool: 'Bash', command: 'git push', tool_use_id: 'u1' } as never)
  await $.turn.complete(end('t1', 'Pushed and deployed.'))
  expect(await list($)).toContain('4/4')
})

// 上一輪被擋、使用者回覆允許後的下一輪正常做完：這一輪不受上一輪影響
test('a block in an earlier turn does not hold the next turn', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await fourSteps($, clock)
  await $.classic.PermissionDenied({ tool_name: 'Bash', tool_input: {}, tool_use_id: 'u1', reason: 'x' })
  await $.turn.complete(end('t1', 'The push was blocked. Shall I try again?'))
  expect(await list($)).toContain('Waiting for your reply')
  await clock.advance(5_000)
  await $.turn.start({ turnId: 't2' })
  await $.tool.call({ tool: 'Bash', command: 'git push' } as never)
  await $.turn.complete(end('t2', 'Pushed and deployed.'))
  expect(await list($)).toContain('4/4')
})

// 被擋又以問句結尾：照舊顯示等待你回應（留在進行中）
test('a block with a question-ending reply shows waiting, not not-done', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on, ['Bash'])
  await fourSteps($, clock)
  await $.tool.call({ tool: 'Bash', command: 'git push' } as never)
  await $.turn.complete(end('t1', 'The push was blocked by auto mode. Want me to push once you allow it?'))
  const text = await list($)
  expect(text).toContain('Waiting for your reply')
  expect(text).not.toContain('blocked — not done')
  expect(text).not.toContain('All done')
})

// ---------- 面板與提示 ----------

test('the panel draws the not-done step and header on terminal and desktop', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const clock = engine(on, ['Bash'])
  await fourSteps($, clock)
  await $.tool.call({ tool: 'Bash', command: 'git push' } as never)
  await $.turn.complete(end('t1', SCREENSHOT_ANSWER))
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({
      plugin: 'task-progress',
      component: 'AbovePrompt',
      surface,
      props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 100, scroll: { offset: 0, bodyRows: 10 } },
    })
    const drawn = JSON.stringify(await ui.drawn())
    expect(drawn).toContain('被擋下，沒做完')
    expect(drawn).toContain('1 ')
    expect(drawn).not.toContain('全部完成')
    await ui.unmount()
  }
})

test('the reminder and the tool description say a blocked step is not completed automatically', { options: { language: 'en' } }, async ($: any, on: any) => {
  let desc = ''
  let ctx: readonly string[] = []
  mock.clock(on)
  mock.store(on)
  on('tool.register', (_: unknown, e: { description?: string }) => {
    desc = e.description ?? desc
    return { value: undefined }
  })
  on('command.register', () => ({ value: { command: 'task-progress' } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('prompt.submit', (_: unknown, e: { text: string; context?: readonly string[] }) => {
    ctx = e.context ?? []
    return { text: e.text }
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'hi' })
  expect(ctx.join('')).toContain('unless a call in it was blocked')
  expect(desc).toContain('blocked or denied')
})
