import { expect, mock, test } from 'claude-code/testing'

// 2026-12-23 Elvis 截圖：只有一步「把 wt-1 的兩筆 commit push 到 GitHub」，push 做完了，
// 回覆最後問的是另一件事（wt-4 那包要留還是丟）。0.2.28 起問句結尾一律不打勾，
// 面板停在「任務進度 0/1、0%、等待你回應」，看起來像沒做。
// 0.2.34 起：問句結尾時，只有問句跟進行中那步有關（提到它、問要不要接著做、說還有沒做的）
// 或這步有工具被擋，才留在進行中；問的是別的事，這步照樣打勾，面板仍顯示「等待你回應」。

const SCREENSHOT_TITLE = '把 wt-1 的兩筆 commit push 到 GitHub'
const SCREENSHOT_ANSWER =
  'push 完成，wt-1 的兩筆 commit 都在 GitHub main 上了（最新是 b1402279），主資料夾也已經跟上。\n\n'
  + '- 上去的東西：WebM 轉 MP4 工具的原始碼（tools/webm-mp4/），和上線手冊裡「怎麼接手 Codex 留下的工作區」那一段。\n'
  + '- 檢查：push 前全部測試又跑了一次（37 秒），都過。\n'
  + '- 沒有部署：這兩筆玩家都看不到差別，線上版本維持 0.29.752。\n'
  + '- wt-1：現在東西全上線，已經空出來可以給別的對話用。\n\n'
  + '沒做：wt-4 那包還是沒動，在等你決定。沒有新欠債。\n\n'
  + 'wt-4 的四本 Excel 和原始資料，要照我的建議搬到主資料夾隔壁留著參考（小瞇那句不放進手冊），還是整包不要了？'

// 底下沒有引擎：這些 hook 代替引擎回答
function engine(on: any) {
  const clock = mock.clock(on)
  mock.store(on)
  on('tool.register', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'task-progress' } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: 'ok' }))
  on('turn.start', (_: unknown, e: { turnId: string }) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  return clock
}

async function list($: any): Promise<string> {
  const r = (await $.command.run({ command: 'task-progress', args: 'list' })) as { text?: string }
  return r.text ?? ''
}

type T = { title: string; status: string; total?: number; done?: number }
const doing = (title: string): T => ({ title, status: 'in_progress', total: 1, done: 0 })

// 列出任務、跑一個工具，然後以 answer 結束回覆
async function reply($: any, clock: any, tasks: T[], answer: string) {
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ turnId: 't1' })
  await $.tool.call({ tool: 'mcp__task-progress__set_tasks', tasks } as never)
  await clock.advance(1_000)
  await $.tool.call({ tool: 'Bash', command: 'true' } as never)
  await clock.advance(1_000)
  await $.turn.complete({ turnId: 't1', answer, durationMs: 2_000, isAborted: false, reason: 'answer' })
}

// ---------- 截圖重現 ----------

test('the screenshot: push done, the closing question is about wt-4 → the step is ticked, still waiting for a reply', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await reply($, clock, [doing(SCREENSHOT_TITLE)], SCREENSHOT_ANSWER)
  const text = await list($)
  expect(text).toContain('任務進度 1/1')
  expect(text).toContain('100%')
  expect(text).toContain(`✓ ${SCREENSHOT_TITLE}`)
  expect(text).not.toContain(`● ${SCREENSHOT_TITLE}`)
  expect(text).toContain('等待你回應')
})

test('the screenshot on the panel: all done and the waiting badge, on terminal and desktop', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await reply($, clock, [doing(SCREENSHOT_TITLE)], SCREENSHOT_ANSWER)
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({
      plugin: 'task-progress',
      component: 'AbovePrompt',
      surface,
      props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 100, scroll: { offset: 0, bodyRows: 10 } },
    })
    const drawn = JSON.stringify(await ui.drawn())
    expect(drawn).toContain('全部完成 1/1')
    expect(drawn).toContain('等待你回應')
    await ui.unmount()
  }
})

// ---------- 問的是別的事：照樣打勾 ----------

test('a follow-up offer about something else completes the step', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await reply($, clock, [doing('fix the login bug')], 'Fixed: the token was read before it was saved.\n\nWant me to update the README too?')
  const text = await list($)
  expect(text).toContain('1/1')
  expect(text).toContain('✓ fix the login bug')
  expect(text).toContain('Waiting for your reply')
})

// 後面還有沒開始的步驟：做完的那步打勾，沒開始的留著（使用者回答後還要接著做），不寫全部完成
test('the finished step is ticked while unstarted steps stay, when the question is about neither', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await reply($, clock, [doing('find the cause'), { title: 'write the fix', status: 'pending' }], 'The cause is a stale cache.\n\nWhich option do you prefer, A or B?')
  const text = await list($)
  expect(text).toContain('1/2')
  expect(text).toContain('✓ find the cause')
  expect(text).toContain('not settled')
  expect(text).not.toContain('skipped')
  expect(text).not.toContain('All done')
  expect(text).toContain('Waiting for your reply')
})

// wt-1 和 wt-4 是不同的東西：連字號的名字要整個一樣才算提到
test('a hyphenated name only matches itself: wt-4 in the question does not hold a wt-1 step', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await reply($, clock, [doing('sync wt-1')], 'Synced.\n\nWhat about wt-4, keep it or drop it?')
  expect(await list($)).toContain('✓ sync wt-1')
})

// ---------- 問的就是這一步：留在進行中（紅色檢查：不能把沒做的打勾） ----------

// 2026-12-17 截圖：「跑測試、升版、提交」進行中，問「要我提交並推上去嗎？」，提交還沒做
test('the 0.2.28 screenshot still holds: the question names the step (提交)', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await reply(
    $,
    clock,
    [{ title: '看原因', status: 'completed' }, { title: '改程式', status: 'completed' }, doing('跑測試、升版、提交')],
    '測試都過，版本升到 0.2.28。\n\n要我提交並推上去嗎？',
  )
  const text = await list($)
  expect(text).toContain('任務進度 2/3')
  expect(text).toContain('● 跑測試、升版、提交')
  expect(text).not.toContain('全部完成')
  expect(text).toContain('等待你回應')
})

const HELD: [string, string, string][] = [
  ['same word, other form', 'run the tests and push', 'Tests pass.\n\nHas it been pushed where you expect?'],
  ['asks to go on', 'migrate the tables', 'Three of nine tables are migrated.\n\nShall I go ahead?'],
  ['asks to continue (zh)', '搬資料表', '搬了三張。\n\n要繼續嗎？'],
  ['says work is left', 'ship it', 'Built.\n\nNothing is uploaded, it is not yet live. OK?'],
  ['same action in another language', 'commit / push / 部署', '本機 commit 好了。\n\n要我現在推上去嗎？'],
  ['same action in another language (title zh)', '提交並部署', 'Tests pass.\n\nShall I commit now?'],
  ['Japanese', 'テストを実行してコミット', 'テストは通りました。\n\nコミットしてよいですか？'],
  ['Korean', '테스트 실행 후 커밋', '테스트 통과했습니다.\n\n커밋할까요?'],
  ['needs something from the user', '看截圖找原因', '我這邊看不到圖。\n\n可以把截圖再丟給我一次嗎？'],
]
for (const [name, title, answer] of HELD) {
  test(`a question about the step holds it: ${name}`, { options: { language: 'en' } }, async ($: any, on: any) => {
    const clock = engine(on)
    await reply($, clock, [doing(title)], answer)
    const text = await list($)
    expect(text).toContain(`● ${title}`)
    expect(text).toContain('0/1')
    expect(text).not.toContain('All done')
    expect(text).toContain('Waiting for your reply')
  })
}

// 標題抽不出任何詞（判斷不了）：寧可留著
test('a title with no usable word is held, not ticked', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await reply($, clock, [doing('修')], '改好了。\n\n要我順便更新說明嗎？')
  expect(await list($)).toContain('● 修')
})

// 模型自己標完成的：不管問什麼都是完成
test('a step the model marked completed stays completed whatever the question', { options: { language: 'en' } }, async ($: any, on: any) => {
  const clock = engine(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ turnId: 't1' })
  await $.tool.call({ tool: 'mcp__task-progress__set_tasks', tasks: [doing('commit')] } as never)
  await clock.advance(1_000)
  await $.tool.call({ tool: 'mcp__task-progress__set_tasks', tasks: [{ title: 'commit', status: 'completed' }] } as never)
  await $.turn.complete({ turnId: 't1', answer: 'Committed.\n\nWant another commit for the docs?', durationMs: 10, isAborted: false, reason: 'answer' })
  expect(await list($)).toContain('✓ commit')
})

// ---------- 提示 ----------

test('the tool description tells Claude when a question keeps the step open', { options: { language: 'en' } }, async ($: any, on: any) => {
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
  expect(desc).toContain('stays open only if that question names it')
  expect(desc).toContain('a question about anything else completes it')
})
