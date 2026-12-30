import { expect, mock, test } from 'claude-code/testing'

// 2026-12-26 Elvis 截圖：45 張圖還在背景 shell 裡畫，回覆先結束，結束行寫綠色「✔ 完成」，
// 同一行後面卻是「Baked for 7m 41s · done 1:22 PM · 1 shell still running」，面板也還在「等背景 1 個 shell」。
// 這種結束行不帶 waitingFor，外掛只看 waitingFor 就漏了。
// 0.2.37 起：這件工作發出去的背景 shell／代理還在跑，結束行寫藍色「◐ 還在做：畫 45 張圖（背景）」。
//
// 同一天接著問：「shell still running 沒有寫在 task 上面，常常不知道現在到底發生什麼事」。
// 面板原本只寫「等背景 1 個 shell」，現在寫它在做什麼、做到哪（讀輸出檔裡的 12/45）、跑多久。

const SCREENSHOT_ANSWER =
  '本機的 Qwen 改圖模型能做出很接近左邊那張的效果，15 種各三版、共 45 張，正在背景畫。\n\n'
  + '沒做什麼\n- 45 張還沒畫完、還沒檢查，先不附截圖。\n\n'
  + '畫完我會每種挑一版最好的，跟左邊那張並排給你看，再把顯示卡讓給等著畫第二到八章圖的那個對話。這段時間不用你做什麼。'

// 底下沒有引擎：這些 hook 代替引擎回答。command 以 bg: 開頭的呼叫算背景工作，後面是它的 id；
// files 是輸出檔的內容（鍵是 /out/<id>；引擎在 Windows 上會把路徑改寫成 D:\\out\\<id>，所以比對前先還原），reads 記下讀過哪些檔
const outKey = (path: string): string => path.replace(/^[A-Za-z]:/, '').replace(/\\/g, '/')
function engine(on: any, deniedTools: string[] = [], files: Record<string, string> = {}, reads: string[] = []) {
  const clock = mock.clock(on)
  mock.store(on)
  on('tool.register', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'task-progress' } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('prompt.submit', (_: unknown, e: { text: string }) => ({ text: e.text }))
  on('tool.check', (_: unknown, e: { tool: string }) =>
    deniedTools.includes(e.tool) ? { decision: 'deny', reason: 'Blocked by auto mode' } : { decision: 'allow' },
  )
  on('tool.call', (_: unknown, e: { tool: string; command?: string; description?: string }) => {
    if (e.tool === 'Agent') return { result: { status: 'async_launched', agentId: e.description } }
    if (e.command?.startsWith('bg:')) return { result: { backgroundTaskId: e.command.slice(3), backgroundOutputPath: `/out/${e.command.slice(3)}` } }
    return { result: 'ok' }
  })
  on('fs.stat', (_: unknown, e: { path: string }) => {
    const text = files[outKey(e.path)]
    if (text === undefined) throw new Error('ENOENT')
    return { value: { kind: 'file', size: text.length, mtimeMs: 0, isLink: false } }
  })
  on('fs.read', (_: unknown, e: { path: string; offset?: number }) => {
    reads.push(outKey(e.path))
    return { value: (files[outKey(e.path)] ?? '').slice(e.offset ?? 0) }
  })
  on('turn.start', (_: unknown, e: { turnId: string }) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('ui.render', { component: 'TurnDuration' }, (_: unknown, e: { props: { durationMs: number } }) =>
    h('Text', {}, `Baked for ${e.props.durationMs}ms · 1 shell still running`),
  )
  return clock
}

async function list($: any): Promise<string> {
  const r = (await $.command.run({ command: 'task-progress', args: 'list' })) as { text?: string }
  return r.text ?? ''
}

async function badge($: any, id: string, durationMs: number): Promise<string> {
  const ui = await $.ui.mount({ plugin: 'task-progress', requestId: id, surface: 'terminal', component: 'TurnDuration', props: { word: 'Baked', durationMs } })
  const text = JSON.stringify(await ui.drawn())
  await ui.unmount()
  return text
}

const setTasks = ($: any, tasks: object[]) => $.tool.call({ tool: 'mcp__task-progress__set_tasks', tasks } as never)
const shell = ($: any, id: string, tool = 'Bash', description = 'draw') =>
  $.tool.call({ tool, command: `bg:${id}`, description, run_in_background: true } as never)
const end = ($: any, turnId: string, answer: string, durationMs: number, reason = 'answer') =>
  $.turn.complete({ turnId, answer, durationMs, isAborted: reason === 'aborted', reason })
const notice = ($: any, id: string) =>
  $.prompt.submit({
    text: `<task-notification>\n<task-id>${id}</task-id>\n<status>completed</status>\n</task-notification>`,
    origin: { kind: 'task-notification' },
  } as never)

// 開一輪、列出一個進行中的步驟
async function step($: any, clock: any) {
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  // 時鐘從 0 開始：先撥一點，開始時間才不會是 0（面板把 0 當成沒有時間）
  await clock.advance(1_000)
  await $.turn.start({ turnId: 't1' })
  await setTasks($, [{ title: 'draw 45 pictures', status: 'in_progress', total: 45, done: 0 }])
  await clock.advance(1_000)
}

// ---------- 截圖重現 ----------

test('the screenshot: 45 pictures still drawing in a background shell → not Done', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ turnId: 't1' })
  await setTasks($, [
    { title: '找本地訓練的模型，檢查本機環境', status: 'completed' },
    { title: '用本地模型試畫火、風、龍', status: 'completed' },
    { title: '和左邊那張比對，拼對照表', status: 'completed' },
    { title: '本機畫齊 15 種，每種三版', status: 'in_progress', total: 45, done: 0 },
    { title: '挑最好的、去背對齊、拼對照表', status: 'pending' },
    { title: '關掉 ComfyUI，把顯示卡讓給另一個對話', status: 'pending' },
  ])
  await clock.advance(1_000)
  await shell($, 'b1', 'Bash', '用 ComfyUI 畫 45 張圖')
  await end($, 't1', SCREENSHOT_ANSWER, 461_000)
  const b = await badge($, 'm1', 461_000)
  // 終端機裡全形冒號畫成半形加空格（同 0.2.32 的對齊修正）
  expect(b).toContain('◐ 還在做: 用 ComfyUI 畫 45 張圖（背景）')
  expect(b).toContain('#2563eb')
  expect(b).not.toContain('✔ 完成')
  // 內建那行原樣留著；面板照舊停在 3/6
  expect(b).toContain('1 shell still running')
  const text = await list($)
  expect(text).toContain('任務進度 3/6')
  expect(text).toContain('背景：用 ComfyUI 畫 45 張圖')
})

for (const tool of ['Bash', 'PowerShell']) {
  test(`a background ${tool} command holds the step open and gets the background badge`, { options: { language: 'en' } }, async ($: any, on: any) => {
    const clock = engine(on)
    await step($, clock)
    await shell($, 'b1', tool)
    await end($, 't1', 'Drawing now.', 5_000)
    expect(await badge($, 'm1', 5_000)).toContain('◐ Still working: ')
    expect(await list($)).toContain('0/1')
  })
}

test('a background agent gets the background badge', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await step($, clock)
  await $.tool.call({ tool: 'Agent', description: 'a1', prompt: 'x', run_in_background: true } as never)
  await end($, 't1', 'The agent is on it.', 5_000)
  expect(await badge($, 'm1', 5_000)).toContain('◐ Still working: ')
})

// 回覆說「還沒畫完」：剩的就是背景那份，寫背景還在跑，不寫沒做完
test('a last paragraph that says work is left still reads as background while it runs', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await step($, clock)
  await shell($, 'b1')
  await end($, 't1', '45 張還沒畫完，畫完我再挑。', 5_000)
  const b = await badge($, 'm1', 5_000)
  expect(b).toContain('◐ 還在做')
  expect(b).not.toContain('沒做完')
})

// ---------- 跑完之後 ----------

test('once the background work reports back, the next reply reads Done and the old line keeps its badge', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await step($, clock)
  await shell($, 'b1')
  await end($, 't1', 'Drawing now.', 5_000)
  expect(await badge($, 'm1', 5_000)).toContain('◐ Still working: ')
  await clock.advance(60_000)
  await notice($, 'b1')
  await $.turn.start({ turnId: 't2' })
  await end($, 't2', 'All 45 are drawn.', 9_000)
  expect(await badge($, 'm2', 9_000)).toContain('✔ Done')
  expect(await badge($, 'm1', 5_000)).toContain('◐ Still working: ')
  expect(await list($)).toContain('1/1')
})

test('two jobs, one reported back: still running in background', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await step($, clock)
  await shell($, 'b1')
  await shell($, 'b2')
  await end($, 't1', 'Drawing now.', 5_000)
  await clock.advance(60_000)
  await notice($, 'b1')
  await $.turn.start({ turnId: 't2' })
  await end($, 't2', 'The first half is drawn.', 9_000)
  expect(await badge($, 'm2', 9_000)).toContain('◐ Still working: ')
})

// 反例：回答還沒結束就跑完了（通知送進正在跑的回合）→ 完成
test('background work that finished during the reply reads Done', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await step($, clock)
  await shell($, 'b1')
  await clock.advance(5_000)
  await notice($, 'b1')
  await end($, 't1', 'All 45 are drawn.', 7_000)
  expect(await badge($, 'm1', 7_000)).toContain('✔ Done')
})

// ---------- 其他結束方式排在前面 ----------

test('a question, a blocked call and an interruption still win over background', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on, ['Write'])
  await step($, clock)
  await shell($, 'b1')
  await end($, 't1', 'Drawing now. Shall I also draw the 45 icons?', 5_000)
  expect(await badge($, 'm1', 5_000)).toContain('Waiting for your reply')
  await $.turn.start({ turnId: 't2' })
  await end($, 't2', '', 15_000, 'aborted')
  expect(await badge($, 'm2', 15_000)).toContain('✖ Stopped')
  await $.turn.start({ turnId: 't3' })
  await $.tool.call({ tool: 'Write', file_path: 'x', content: 'x' } as never)
  await end($, 't3', 'The file could not be written.', 25_000)
  expect(await badge($, 'm3', 25_000)).toContain('⚠ Not finished')
})

// ---------- 不該誤判的情況 ----------

// 前面步驟留下的背景工作不擋這一步（跟面板的結算同一個規則）
test('background work left over from an earlier step does not turn a finished reply into background', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await step($, clock)
  await shell($, 'dev-server')
  await clock.advance(1_000)
  await setTasks($, [
    { title: 'draw 45 pictures', status: 'completed' },
    { title: 'commit', status: 'in_progress', total: 1, done: 0 },
  ])
  await clock.advance(1_000)
  await end($, 't1', 'Committed.', 5_000)
  expect(await badge($, 'm1', 5_000)).toContain('✔ Done')
})

// 沒有任務的純對話：這一輪發出去的才算；更早留下的（dev server）跟這則回覆無關
test('with no tasks, only background work this reply launched counts', { options: { language: 'en', requireReport: 'off' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ turnId: 't1' })
  await clock.advance(1_000)
  await shell($, 'dev-server')
  await end($, 't1', 'The dev server is up.', 5_000)
  expect(await badge($, 'm1', 5_000)).toContain('◐ Still working: ')
  await clock.advance(60_000)
  await $.prompt.submit({ text: 'what does this function do' })
  await $.turn.start({ turnId: 't2' })
  await end($, 't2', 'It adds two numbers.', 15_000)
  expect(await badge($, 'm2', 15_000)).toContain('✔ Done')
})

// ---------- 面板看得到背景在做什麼、做到哪 ----------

async function panel($: any, surface: 'terminal' | 'desktop' = 'terminal', maxRows = 10): Promise<string> {
  const ui = await $.ui.mount({
    plugin: 'task-progress',
    component: 'AbovePrompt',
    surface,
    props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows, bodyColumns: 120, scroll: { offset: 0, bodyRows: maxRows } },
  })
  const text = JSON.stringify(await ui.drawn())
  await ui.unmount()
  return text
}

const POLL = 3_000

test('the panel names the background job and moves its step with the counts it prints', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const files: Record<string, string> = {}
  const clock = engine(on, [], files)
  await step($, clock)
  await shell($, 'b1', 'Bash', '畫 45 張圖')
  await end($, 't1', '正在背景畫。', 5_000)
  // 什麼都還沒印
  expect(await list($)).toContain('背景：畫 45 張圖  —  已 0s · 還沒有輸出')
  files['/out/b1'] = 'loading model\n9/45 fire.png\n'
  await clock.advance(90_000)
  const text = await list($)
  expect(text).toContain('背景：畫 45 張圖  20%  9/45 · 已 1m30s')
  // 它所屬的那一步也跟著往前，不再停在 0/45
  expect(text).toContain('draw 45 pictures  20%  9/45')
  for (const surface of ['terminal', 'desktop'] as const) {
    const drawn = await panel($, surface)
    expect(drawn).toContain('畫 45 張圖')
    expect(drawn).toContain('9/45')
    expect(drawn).not.toContain('個 shell')
  }
})

test('the time left follows the pace so far', { options: { language: 'en' } }, async ($: any, on: any) => {
  const files: Record<string, string> = {}
  const clock = engine(on, [], files)
  await step($, clock)
  await shell($, 'b1')
  await end($, 't1', 'Drawing now.', 5_000)
  await clock.advance(POLL * 10)
  files['/out/b1'] = '15/45 a.png\n'
  await clock.advance(1_000)
  // 31 秒做完 15 個，剩 30 個約 62 秒
  expect(await list($)).toContain('15/45 · 31s elapsed · ~1m2s left')
})

test('without counts it shows the latest line, cleaned of terminal codes, and no percentage', { options: { language: 'en' } }, async ($: any, on: any) => {
  const files: Record<string, string> = { '/out/b1': 'start\n\u001b[31mBuilding\u001b[0m \u001b]0;title\u0007shaders\u0008\n' }
  const clock = engine(on, [], files)
  await step($, clock)
  await shell($, 'b1')
  await end($, 't1', 'Building now.', 5_000)
  await clock.advance(POLL)
  const text = await list($)
  expect(text).toContain('Background: draw  —  3s elapsed · latest output: Building shaders')
  expect(text).toContain('draw 45 pictures  0%  0/45')
})

// 反例：長得像 n/m 但不是這件工作的進度，都不能畫成進度
for (const [why, out] of [
  ['the steps of one picture', ' 100%|█████| 20/20 [00:11<00:00]\n'],
  ['a date', '12/26 10:33:02 started\n'],
  ['a full date', '12/26/2026 started\n'],
  ['a path', 'wrote out/3/45.png\n'],
  ['more done than total', '46/45 x\n'],
  ['a line still being written', '3/4'],
] as const) {
  test(`not taken for progress: ${why}`, { options: { language: 'en' } }, async ($: any, on: any) => {
    const clock = engine(on, [], { '/out/b1': out })
    await step($, clock)
    await shell($, 'b1')
    await end($, 't1', 'Drawing now.', 5_000)
    await clock.advance(POLL)
    const text = await list($)
    expect(text).toContain('Background: draw  —  ')
    expect(text).toContain('draw 45 pictures  0%  0/45')
  })
}

test('counts that are not the step total show on the background row only', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on, [], { '/out/b1': '[3/12] Building CXX object\n' })
  await step($, clock)
  await shell($, 'b1')
  await end($, 't1', 'Building now.', 5_000)
  await clock.advance(POLL)
  const text = await list($)
  expect(text).toContain('Background: draw  25%  3/12')
  expect(text).toContain('draw 45 pictures  0%  0/45')
})

test('several background jobs get a row each, and one row with +n when there is no room', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await step($, clock)
  await shell($, 'b1', 'Bash', 'fire set')
  await shell($, 'b2', 'PowerShell', 'wind set')
  await end($, 't1', 'Drawing now.', 5_000)
  const roomy = await panel($)
  expect(roomy).toContain('Background: fire set')
  expect(roomy).toContain('Background: wind set')
  const tight = await panel($, 'terminal', 3)
  expect(tight).toContain('Background: fire set +1')
  expect(tight).not.toContain('wind set')
})

test('backgroundOutput off reads no output file but still names the job', { options: { language: 'en', backgroundOutput: 'off' } }, async ($: any, on: any) => {
  const reads: string[] = []
  const clock = engine(on, [], { '/out/b1': '9/45 a.png\n' }, reads)
  await step($, clock)
  await shell($, 'b1')
  await end($, 't1', 'Drawing now.', 5_000)
  await clock.advance(POLL * 3)
  const text = await list($)
  expect(text).toContain('Background: draw  —  9s elapsed')
  expect(text).not.toContain('no output yet')
  expect(reads.filter(r => r.startsWith('/out/'))).toEqual([])
})

// 新程式遇到舊版記下的背景工作（沒有說明）：照舊寫幾個 shell，不能壞掉
test('a job without a description falls back to its command, then to the count', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await step($, clock)
  await shell($, 'b1', 'Bash', '')
  await end($, 't1', 'Drawing now.', 5_000)
  expect(await list($)).toContain('Background: bg:b1')
})

// ---------- 被擋下的動作後來重做成功 ----------

// 2026-12-31 Elvis 截圖：結束行寫橘色「⚠ 沒做完，等你回覆」，同一行後面是「2 shells still running」，
// 面板也還在算背景那兩件。「你為什麼顯示等我回復這個錯誤？到底有沒有需要我回復？」不用：那一輪專案的 PreToolUse hook
// （手冊守門）擋了一個 Bash、一個 Edit，照它說的先讀手冊，同一個指令、同一個檔再做一次就過了，全掃也還在背景跑。
// 0.2.38 只認「同一個 tool_use_id 後來跑成功」；重做的呼叫是新的 id，所以整輪都算被擋，又排在背景工作前面。
// 0.2.39 起：同一個工具對同一個對象（同一個檔、同一道指令）後來放行了，就不算被擋。
test('the 2026-12-31 screenshot: calls a project hook refused were redone and went through, the sweep still runs → still working, not waiting for you', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const denied: string[] = []
  const clock = engine(on, denied)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.advance(1_000)
  await $.turn.start({ turnId: 't1' })
  await setTasks($, [
    { title: '盤點所有畫面和現有的檢查工具', status: 'completed' },
    { title: '全畫面 × 全語言 × 全尺寸掃描，找切字和版面問題', status: 'in_progress', total: 4, done: 2 },
    { title: '修正掃出來的問題並統一做法', status: 'pending' },
  ])
  await clock.advance(1_000)
  await shell($, 'b1', 'Bash', '全掃：所有畫面 × 六種語言 × 七種尺寸')
  await clock.advance(60_000)
  denied.push('Bash')
  await $.tool.call({ tool: 'Bash', command: 'cat >> components/theme/ui-kit.css', tool_use_id: 'u1' } as never)
  await clock.advance(5_000)
  denied.length = 0
  await $.tool.call({ tool: 'Bash', command: 'cat >> components/theme/ui-kit.css', tool_use_id: 'u2' } as never)
  await clock.advance(5_000)
  denied.push('Edit')
  await $.tool.call({ tool: 'Edit', file_path: 'C:\\repo\\web\\components\\app-lock.tsx', old_string: 'a', new_string: 'b', tool_use_id: 'u3' } as never)
  await clock.advance(5_000)
  denied.length = 0
  // 同一個檔的另一處先改成了（路徑的斜線寫法不同也算同一個檔）
  await $.tool.call({ tool: 'Edit', file_path: 'C:/repo/web/components/app-lock.tsx', old_string: 'c', new_string: 'd', tool_use_id: 'u4' } as never)
  // 全掃是被擋之前就發出去的：這裡只靠「重做成功就不算被擋」才會是藍色（被擋之後才發的背景工作另有一條，見最後一個測試）
  await clock.advance(300_000)
  await end($, 't1', '全掃還在跑最後兩種語言，跑完會自動把「字被切掉」的清單交給我，我再接著整理和修正。', 1_462_000)
  const b = await badge($, 'm1', 1_462_000)
  expect(b).toContain('◐ 還在做')
  expect(b).not.toContain('沒做完')
  expect(b).not.toContain('等你回覆')
  const text = await list($)
  expect(text).not.toContain('被擋下')
  expect(text).toContain('背景：全掃')
})

test('a refused call redone on the same file goes through → the step completes', { options: { language: 'en' } }, async ($: any, on: any) => {
  const denied = ['Write']
  const clock = engine(on, denied)
  await step($, clock)
  await $.tool.call({ tool: 'Write', file_path: '/repo/lib/fit-text.ts', content: 'x', tool_use_id: 'u1' } as never)
  await clock.advance(2_000)
  denied.length = 0
  await $.tool.call({ tool: 'Write', file_path: '/repo/lib/fit-text.ts', content: 'x', tool_use_id: 'u2' } as never)
  await end($, 't1', 'The file is written.', 9_000)
  expect(await badge($, 'm1', 9_000)).toContain('✔ Done')
  expect(await list($)).toContain('1/1')
})

test('the same call refused again stays blocked', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on, ['Bash'])
  await step($, clock)
  await $.tool.call({ tool: 'Bash', command: 'git push', tool_use_id: 'u1' } as never)
  await clock.advance(2_000)
  await $.tool.call({ tool: 'Bash', command: 'git push', tool_use_id: 'u2' } as never)
  await end($, 't1', 'Wrapped up.', 9_000)
  expect(await badge($, 'm1', 9_000)).toContain('⚠ Not finished')
  expect(await list($)).toContain('blocked — not done')
})

// push 被擋之後 git status 跑得過，不代表 push 做了：要同一道指令、同一個檔才算重做
test('another command of the same tool going through does not lift the block', { options: { language: 'en' } }, async ($: any, on: any) => {
  const denied = ['Bash']
  const clock = engine(on, denied)
  await step($, clock)
  await $.tool.call({ tool: 'Bash', command: 'git push', tool_use_id: 'u1' } as never)
  await clock.advance(2_000)
  denied.length = 0
  await $.tool.call({ tool: 'Bash', command: 'git status', tool_use_id: 'u2' } as never)
  await $.tool.call({ tool: 'Edit', file_path: '/repo/notes.md', old_string: 'a', new_string: 'b', tool_use_id: 'u3' } as never)
  await end($, 't1', 'Wrapped up.', 9_000)
  expect(await badge($, 'm1', 9_000)).toContain('⚠ Not finished')
  expect(await list($)).toContain('blocked — not done')
})

// auto mode 的分類器擋下（classic.PermissionDenied 帶 tool_input），之後同一道指令放行
test('an auto mode denial followed by the same command going through does not block', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  on('classic.PermissionDenied', () => ({}))
  await step($, clock)
  await $.classic.PermissionDenied({ tool_name: 'Bash', tool_input: { command: 'npm run deploy' }, tool_use_id: 'u1', reason: 'x' })
  await clock.advance(2_000)
  await $.tool.call({ tool: 'Bash', command: 'npm run deploy', tool_use_id: 'u2' } as never)
  await end($, 't1', 'Deployed.', 9_000)
  expect(await badge($, 'm1', 9_000)).toContain('✔ Done')
})

// 被擋之後換個做法、又發了背景工作在等它：Claude 沒有停在被擋的地方，背景跑完它會自己接著做。
// （前景 sleep 被 hook 擋下 → 改成背景等。）背景工作比被擋還早發出去的照舊算被擋，見上面 "still win over background"
test('refused, then background work launched afterwards still runs → still working, not waiting for you', { options: { language: 'en' } }, async ($: any, on: any) => {
  const denied = ['Bash']
  const clock = engine(on, denied)
  await step($, clock)
  await $.tool.call({ tool: 'Bash', command: 'sleep 50', tool_use_id: 'u1' } as never)
  await clock.advance(2_000)
  denied.length = 0
  await shell($, 'b1', 'Bash', 'wait for the sweep')
  await end($, 't1', 'The sweep is on its last two languages; I will sort the list when it reports back.', 9_000)
  const b = await badge($, 'm1', 9_000)
  expect(b).toContain('◐ Still working: wait for the sweep')
  expect(b).not.toContain('Not finished')
})
