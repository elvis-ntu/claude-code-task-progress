import { expect, mock, test } from 'claude-code/testing'

// 清舊版：Claude Code 每次更新都裝進新的 cache/<marketplace>/<plugin>/<version>/，舊的留著不刪。
// 外掛在開 session（含 /reload-plugins）、/task-progress update 之後刪掉自己的舊版資料夾，
// 留下 `claude plugin list` 列出的任何 installPath。底下沒有引擎：一棵記憶體裡的檔案樹代替磁碟
const CACHE = 'C:\\Users\\me\\.claude\\plugins\\cache'
const at = (...p: string[]) => [CACHE, ...p].join('\\')

type World = { installed: string; tree: Set<string>; listFails?: boolean; installPath?: string; updateTo?: string }

// 檔案樹：每個路徑一筆；資料夾就是有東西以它為前綴的路徑，或標了結尾 \ 的空資料夾
function makeTree(paths: string[]): Set<string> {
  const t = new Set<string>()
  for (const p of paths) {
    const parts = p.split('\\')
    for (let i = CACHE.split('\\').length; i <= parts.length; i++) t.add(parts.slice(0, i).join('\\'))
  }
  t.add(CACHE)
  return t
}

function engine(on: any, w: World) {
  const clock = mock.clock(on)
  mock.store(on)
  on('tool.register', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'task-progress' } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  const toasts: string[] = []
  const removed: string[] = []
  const children = (dir: string) => [...w.tree].filter(p => p.startsWith(`${dir}\\`) && !p.slice(dir.length + 1).includes('\\'))
  const isDir = (p: string) => !/\.[a-z_]+$/i.test(p.split('\\').pop() ?? '')
  on('fs.read', (_: unknown, e: { path: string }) => {
    if (!/[\\/]\.claude-plugin[\\/]plugin\.json$/.test(e.path)) throw new Error(`no such file: ${e.path}`)
    return { value: JSON.stringify({ name: 'task-progress', version: w.installed }) }
  })
  on('fs.list', (_: unknown, e: { path: string }) => {
    if (!w.tree.has(e.path)) throw new Error(`ENOENT: ${e.path}`)
    return { value: children(e.path).map(p => ({ name: p.split('\\').pop(), kind: isDir(p) ? 'dir' : 'file', size: 0, mtimeMs: 0, isLink: false })) }
  })
  on('fs.remove', (_: unknown, e: { path: string }) => {
    if (!w.tree.has(e.path)) throw new Error(`ENOENT: ${e.path}`)
    if (children(e.path).length > 0) throw new Error(`ENOTEMPTY: ${e.path}`)
    w.tree.delete(e.path)
    removed.push(e.path)
    return { value: undefined }
  })
  on('process.run', (_: unknown, e: { argv: string[] }) => {
    const cmd = e.argv.join(' ')
    const ok = (stdout: string) => ({ value: { exitCode: 0, stdout, stderr: '' } })
    if (cmd === 'claude plugin list --json') {
      if (w.listFails) return { value: { exitCode: 1, stdout: '', stderr: 'boom' } }
      return ok(JSON.stringify([
        { id: 'other@elvis-local', version: '1.0.0', enabled: true, installPath: at('elvis-local', 'other', '1.0.0') },
        { id: 'task-progress@elvis-local', version: w.installed, enabled: true, installPath: w.installPath ?? at('elvis-local', 'task-progress', w.installed) },
      ]))
    }
    if (cmd === 'claude plugin marketplace list --json') return ok(JSON.stringify([{ name: 'elvis-local', source: 'github', repo: 'someone/task-progress' }]))
    if (cmd === 'claude plugin marketplace update elvis-local') return ok('updated')
    if (cmd === 'claude plugin update task-progress@elvis-local') {
      if (w.updateTo !== undefined) {
        w.installed = w.updateTo
        for (const p of makeTree([at('elvis-local', 'task-progress', w.updateTo, 'README.md')])) w.tree.add(p)
      }
      return ok('updated')
    }
    return { value: { exitCode: 1, stdout: '', stderr: 'unknown command' } }
  })
  on('http.fetch', () => ({ value: { status: 200, ok: true, headers: {}, text: JSON.stringify({ version: w.updateTo ?? w.installed }) } }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', (_: unknown, e: { text: string }) => {
    toasts.push(e.text)
    return { value: undefined }
  })
  return { clock, toasts, removed }
}

// 這台電腦的樣子：同一個 marketplace 留了 0.2.28、0.2.29，舊 marketplace 還留著 0.2.27；另一個外掛也有舊版
function cache(installed: string): Set<string> {
  const v = (mkt: string, plugin: string, ver: string) => [
    at(mkt, plugin, ver, '.claude-plugin', 'plugin.json'),
    at(mkt, plugin, ver, 'hooks', 'register.tsx'),
    at(mkt, plugin, ver, '.orphaned_at'),
  ]
  return makeTree([
    ...v('elvis-local', 'task-progress', '0.2.28'),
    ...v('elvis-local', 'task-progress', '0.2.29'),
    ...v('elvis-local', 'task-progress', installed),
    ...v('old-mkt', 'task-progress', '0.2.27'),
    ...v('elvis-local', 'other', '0.9.0'),
    ...v('elvis-local', 'other', '1.0.0'),
  ])
}

async function start($: any) {
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
}

test('a session start removes old versions, keeps the installed one, and says so', { options: { language: 'en' } }, async ($: any, on: any) => {
  const w = { installed: '0.2.30', tree: cache('0.2.30') }
  const { clock, toasts } = engine(on, w)
  await start($)
  await clock.advance(8_000)
  expect(w.tree.has(at('elvis-local', 'task-progress', '0.2.30', 'hooks', 'register.tsx'))).toBe(true)
  expect(w.tree.has(at('elvis-local', 'task-progress', '0.2.28'))).toBe(false)
  expect(w.tree.has(at('elvis-local', 'task-progress', '0.2.29'))).toBe(false)
  // 舊 marketplace 底下那份也刪，清空了的資料夾一起收掉
  expect(w.tree.has(at('old-mkt', 'task-progress', '0.2.27'))).toBe(false)
  expect(w.tree.has(at('old-mkt'))).toBe(false)
  expect(toasts[toasts.length - 1]).toBe('Removed old versions from this computer: 0.2.27 (old-mkt), 0.2.28, 0.2.29')
})

// 紅色檢查：別的外掛的舊版、任何 installPath 都不碰
test('other plugins are never touched', { options: { language: 'en' } }, async ($: any, on: any) => {
  const w = { installed: '0.2.30', tree: cache('0.2.30') }
  const { clock, removed } = engine(on, w)
  await start($)
  await clock.advance(8_000)
  expect(w.tree.has(at('elvis-local', 'other', '0.9.0', 'hooks', 'register.tsx'))).toBe(true)
  expect(w.tree.has(at('elvis-local', 'other', '1.0.0', 'hooks', 'register.tsx'))).toBe(true)
  expect(removed.some(p => p.includes('\\other\\'))).toBe(false)
  expect(removed.some(p => p.includes('0.2.30'))).toBe(false)
})

test('cleanOld off leaves old versions at session start', { options: { language: 'en', cleanOld: 'off' } }, async ($: any, on: any) => {
  const w = { installed: '0.2.30', tree: cache('0.2.30') }
  const { clock, removed, toasts } = engine(on, w)
  await start($)
  await clock.advance(10_000)
  expect(removed.length).toBe(0)
  expect(toasts.length).toBe(0)
})

test('/task-progress clean removes them by hand, even with cleanOld off', { options: { language: 'zh-TW', cleanOld: 'off' } }, async ($: any, on: any) => {
  const w = { installed: '0.2.30', tree: cache('0.2.30') }
  engine(on, w)
  await start($)
  const r = (await $.command.run({ command: 'task-progress', args: 'clean' })) as { text: string }
  expect(r.text).toBe('已刪除這台電腦上的舊版：0.2.27 (old-mkt)、0.2.28、0.2.29')
  const again = (await $.command.run({ command: 'task-progress', args: 'clean' })) as { text: string }
  expect(again.text).toContain('沒有舊版可刪')
})

test('/task-progress update installs the new version, then removes the old ones', { options: { language: 'en' } }, async ($: any, on: any) => {
  const w: World = { installed: '0.2.30', tree: cache('0.2.30'), updateTo: '0.2.31' }
  engine(on, w)
  await start($)
  const r = (await $.command.run({ command: 'task-progress', args: 'update' })) as { text: string }
  expect(r.text).toContain('Installed 0.2.31')
  expect(r.text).toContain('Removed old versions from this computer:')
  expect(w.tree.has(at('elvis-local', 'task-progress', '0.2.31', 'README.md'))).toBe(true)
  expect(w.tree.has(at('elvis-local', 'task-progress', '0.2.29'))).toBe(false)
})

// 紅色檢查：讀不到已裝清單、路徑不像外掛快取，一律不刪
test('nothing is removed when the plugin list cannot be read', { options: { language: 'en' } }, async ($: any, on: any) => {
  const w = { installed: '0.2.30', tree: cache('0.2.30'), listFails: true }
  const { clock, removed } = engine(on, w)
  await start($)
  await clock.advance(8_000)
  expect(removed.length).toBe(0)
})

test('nothing is removed when the install path is not in a plugin cache', { options: { language: 'en' } }, async ($: any, on: any) => {
  const w = { installed: '0.2.30', tree: cache('0.2.30'), installPath: 'C:\\dev\\task-progress' }
  const { clock, removed } = engine(on, w)
  await start($)
  await clock.advance(8_000)
  expect(removed.length).toBe(0)
})
