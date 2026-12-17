import { expect, mock, test } from 'claude-code/testing'

// 底下沒有引擎：這些 hook 代替引擎回答；結束行由底下畫成一行純文字
function engine(on: any) {
  mock.clock(on)
  mock.store(on)
  on('tool.register', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'task-progress' } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('turn.start', (_: unknown, e: { turnId: string }) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('ui.render', { component: 'TurnDuration' }, (_: unknown, e: { props: { word: string; durationMs: number } }) =>
    h('Text', {}, `${e.props.word} for ${Math.round(e.props.durationMs / 1000)}s`),
  )
}

async function line($: any, id: string, durationMs: number, extra: object = {}) {
  const ui = await $.ui.mount({
    plugin: 'task-progress',
    requestId: id,
    surface: 'terminal',
    component: 'TurnDuration',
    props: { word: 'Baked', durationMs, ...extra },
  })
  const text = JSON.stringify(await ui.drawn())
  await ui.unmount()
  return text
}

async function turn($: any, id: string, durationMs: number, answer: string, reason = 'answer') {
  await $.turn.start({ turnId: id })
  await $.turn.complete({ turnId: id, answer, durationMs, isAborted: reason === 'aborted', reason })
}

// 純對話（沒有任務）答完：結束行前面有綠色「完成」，原本那行留著
test('a plain reply gets a green Done badge before the turn line', { options: { language: 'en' } }, async ($: any, on: any) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await turn($, 't1', 4000, 'Here is the answer.')
  const text = await line($, 'm1', 4000)
  expect(text).toContain('✔ Done')
  expect(text).toContain('Baked for 4s')
  expect(text).toContain('#48bb78')
  // 內建那行上面有一行空白：徽章要靠下對齊，跟那行字同一行，不要落在空白那行（0.2.27 的錯）
  expect(text).toContain('"alignItems":"flex-end"')
})

// 問句結尾：琥珀色「等待你回應」；中斷：紅色「中斷」
test('a question gets the amber badge and an interrupted turn the red one', { options: { language: 'en' } }, async ($: any, on: any) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await turn($, 't1', 3000, 'Which one do you want?')
  await turn($, 't2', 9000, '', 'aborted')
  const ask = await line($, 'm1', 3000)
  expect(ask).toContain('Waiting for your reply')
  expect(ask).toContain('#f59e0b')
  const stop = await line($, 'm2', 9000)
  expect(stop).toContain('✖ Stopped')
  expect(stop).toContain('#ef4444')
})

// 兩輪一樣長：各自對到自己那一輪，已對過的行重畫時不變
test('two turns of the same length each keep their own badge', { options: { language: 'en' } }, async ($: any, on: any) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await turn($, 't1', 2000, 'Shall I go on?')
  await turn($, 't2', 2000, 'Finished.')
  const newer = await line($, 'm2', 2000)
  const older = await line($, 'm1', 2000)
  expect(newer).toContain('✔ Done')
  expect(older).toContain('Waiting for your reply')
  expect(await line($, 'm2', 2000)).toContain('✔ Done')
})

// 紅色檢查：對不到任何一輪（外掛載入前的舊行）、還在等背景工作、或關掉選項時，照內建畫，不加徽章
test('an unknown line, a waiting line or the option off draws the line unchanged', { options: { language: 'en' } }, async ($: any, on: any) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const old = await line($, 'm0', 7000)
  expect(old).toContain('Baked for 7s')
  expect(old).not.toContain('Done')
  await turn($, 't1', 5000, 'ok')
  const waiting = await line($, 'm1', 5000, { waitingFor: { agents: 1, shells: 0, workflows: 0 } })
  expect(waiting).not.toContain('Done')
})

test('turnBadge off leaves the line alone', { options: { language: 'en', turnBadge: 'off' } }, async ($: any, on: any) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await turn($, 't1', 4000, 'Here is the answer.')
  const text = await line($, 'm1', 4000)
  expect(text).toContain('Baked for 4s')
  expect(text).not.toContain('Done')
})

// 介面語言跟著設定
test('the badge follows the panel language', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await turn($, 't1', 4000, '好了。')
  expect(await line($, 'm1', 4000)).toContain('✔ 完成')
})
