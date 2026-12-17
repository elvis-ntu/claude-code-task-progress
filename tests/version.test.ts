import { expect, mock, test } from 'claude-code/testing'

// 版本檢查：外掛比對三個版本（正在跑、這台裝的、GitHub 上的），對不上時在提示列下方釘一行說該打什麼。
// 底下沒有引擎：這些 hook 代替 plugin.json、claude CLI、GitHub API 回答，並記下釘了什麼
type World = { running: string; installed: string; latest: string | null; failAt?: string; updateTo?: string }

function engine(on: any, w: World) {
  const clock = mock.clock(on)
  mock.store(on)
  on('tool.register', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'task-progress' } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  const calls: string[] = []
  const status: (string | undefined)[] = []
  on('fs.read', (_: unknown, e: { path: string }) => {
    if (!/[\\/]\.claude-plugin[\\/]plugin\.json$/.test(e.path)) throw new Error(`no such file: ${e.path}`)
    return { value: JSON.stringify({ name: 'task-progress', version: w.running }) }
  })
  on('process.run', (_: unknown, e: { argv: string[] }) => {
    const cmd = e.argv.join(' ')
    calls.push(cmd)
    const ok = (stdout: string) => ({ value: { exitCode: 0, stdout, stderr: '' } })
    if (w.failAt !== undefined && cmd.includes(w.failAt)) return { value: { exitCode: 1, stdout: '', stderr: 'fatal: could not read from remote' } }
    if (cmd === 'claude plugin list --json')
      return ok(JSON.stringify([
        { id: 'other@x', version: '9.9.9', enabled: true },
        { id: 'task-progress@elvis-local', version: w.installed, enabled: true },
      ]))
    if (cmd === 'claude plugin marketplace list --json')
      return ok(JSON.stringify([{ name: 'elvis-local', source: 'github', repo: 'someone/task-progress' }]))
    if (cmd === 'claude plugin marketplace update elvis-local') return ok('updated')
    if (cmd === 'claude plugin update task-progress@elvis-local') {
      if (w.updateTo !== undefined) w.installed = w.updateTo
      return ok('updated')
    }
    return { value: { exitCode: 1, stdout: '', stderr: 'unknown command' } }
  })
  on('http.fetch', (_: unknown, e: { url: string }) => {
    calls.push(`GET ${e.url}`)
    if (w.latest === null) throw new Error('offline')
    return { value: { status: 200, ok: true, headers: {}, text: JSON.stringify({ version: w.latest }) } }
  })
  on('ui.status', (_: unknown, e: { text: string | undefined }) => {
    status.push(e.text)
    return { value: undefined }
  })
  return { clock, calls, status }
}

async function start($: any) {
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
}

const last = (xs: (string | undefined)[]) => xs[xs.length - 1]

test('GitHub newer than this computer: pins a line saying to run /task-progress update', { options: { language: 'en' } }, async ($: any, on: any) => {
  const { clock, status, calls } = engine(on, { running: '0.2.28', installed: '0.2.28', latest: '0.2.29' })
  await start($)
  expect(status.length).toBe(0)
  await clock.advance(8_000)
  expect(last(status)).toContain('GitHub has 0.2.29, this computer has 0.2.28')
  expect(last(status)).toContain('/task-progress update')
  // 讀的是 GitHub API（不是有快取的 raw.githubusercontent.com），repo 來自 marketplace 設定
  expect(calls).toContain('GET https://api.github.com/repos/someone/task-progress/contents/.claude-plugin/plugin.json')
})

test('installed newer than the running copy: pins a line saying to run /reload-plugins', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  const { clock, status } = engine(on, { running: '0.2.28', installed: '0.2.29', latest: '0.2.29' })
  await start($)
  await clock.advance(8_000)
  expect(last(status)).toContain('已裝 0.2.29，但這個 session 還在跑 0.2.28')
  expect(last(status)).toContain('/reload-plugins')
})

test('versions compare as numbers: 0.2.10 is newer than 0.2.9', { options: { language: 'en' } }, async ($: any, on: any) => {
  const { clock, status } = engine(on, { running: '0.2.9', installed: '0.2.9', latest: '0.2.10' })
  await start($)
  await clock.advance(8_000)
  expect(last(status)).toContain('GitHub has 0.2.10')
})

// 紅色檢查：三個一致、GitHub 連不上、選項關掉，都不釘任何提示
test('all three match: no line is pinned, and /task-progress version says up to date', { options: { language: 'en' } }, async ($: any, on: any) => {
  const { clock, status } = engine(on, { running: '0.2.29', installed: '0.2.29', latest: '0.2.29' })
  await start($)
  await clock.advance(8_000)
  expect(last(status)).toBe(undefined)
  const r = (await $.command.run({ command: 'task-progress', args: 'version' })) as { text: string }
  expect(r.text).toContain('running in this session: 0.2.29')
  expect(r.text).toContain('installed on this computer: 0.2.29')
  expect(r.text).toContain('latest on GitHub: 0.2.29')
  expect(r.text).toContain('up to date')
})

test('GitHub unreachable: nothing is pinned and version shows unknown', { options: { language: 'en' } }, async ($: any, on: any) => {
  const { clock, status } = engine(on, { running: '0.2.29', installed: '0.2.29', latest: null })
  await start($)
  await clock.advance(8_000)
  expect(last(status)).toBe(undefined)
  const r = (await $.command.run({ command: 'task-progress', args: 'version' })) as { text: string }
  expect(r.text).toContain('latest on GitHub: unknown')
})

test('updateCheck off never checks', { options: { language: 'en', updateCheck: 'off', cleanOld: 'off' } }, async ($: any, on: any) => {
  const { clock, status, calls } = engine(on, { running: '0.2.28', installed: '0.2.28', latest: '0.2.29' })
  await start($)
  await clock.advance(10_000)
  expect(calls.length).toBe(0)
  expect(status.length).toBe(0)
})

// /task-progress update：先更新 marketplace 再更新外掛，裝好後提示要 /reload-plugins
test('/task-progress update refreshes the marketplace first, then the plugin, then says to reload', { options: { language: 'en' } }, async ($: any, on: any) => {
  const { calls, status } = engine(on, { running: '0.2.28', installed: '0.2.28', latest: '0.2.29', updateTo: '0.2.29' })
  await start($)
  const r = (await $.command.run({ command: 'task-progress', args: 'update' })) as { text: string }
  expect(r.text).toContain('Installed 0.2.29')
  expect(r.text).toContain('/reload-plugins')
  const mkt = calls.indexOf('claude plugin marketplace update elvis-local')
  const plug = calls.indexOf('claude plugin update task-progress@elvis-local')
  expect(mkt).toBeGreaterThan(-1)
  expect(plug).toBeGreaterThan(mkt)
  // 裝好了但這個 session 還是舊的：提示列改成要 reload
  expect(last(status)).toContain('/reload-plugins')
})

test('/task-progress update reports the step that failed', { options: { language: 'en' } }, async ($: any, on: any) => {
  const { calls } = engine(on, { running: '0.2.28', installed: '0.2.28', latest: '0.2.29', failAt: 'marketplace update' })
  await start($)
  const r = (await $.command.run({ command: 'task-progress', args: 'update' })) as { text: string }
  expect(r.text).toContain('Update failed at "claude plugin marketplace update elvis-local"')
  expect(r.text).toContain('could not read from remote')
  expect(calls).not.toContain('claude plugin update task-progress@elvis-local')
})

test('/task-progress update says so when the update did not take', { options: { language: 'en' } }, async ($: any, on: any) => {
  engine(on, { running: '0.2.28', installed: '0.2.28', latest: '0.2.29' })
  await start($)
  const r = (await $.command.run({ command: 'task-progress', args: 'update' })) as { text: string }
  expect(r.text).toContain('still has 0.2.28 while GitHub has 0.2.29')
})

test('/task-progress update when already the latest', { options: { language: 'zh-TW' } }, async ($: any, on: any) => {
  engine(on, { running: '0.2.29', installed: '0.2.29', latest: '0.2.29' })
  await start($)
  const r = (await $.command.run({ command: 'task-progress', args: 'update' })) as { text: string }
  expect(r.text).toContain('這台電腦已經是最新的（0.2.29）')
})
