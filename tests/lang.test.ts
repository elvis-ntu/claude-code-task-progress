import { expect, mock, test } from 'claude-code/testing'

// 共用：底下沒有引擎，這些 hook 代替引擎回答
function engine(on: any, langSetting?: string) {
  mock.clock(on)
  mock.store(on)
  on('tool.register', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'task-progress' } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: 'ok' }))
  on('turn.start', (_: unknown, e: { turnId: string }) => ({ turnId: e.turnId }))
  on('prompt.submit', (_: unknown, e: { text: string }) => ({ text: e.text }))
  // Claude Code 自己的語言設定（auto 時先看這個）
  on('config.list', () => ({ value: langSetting ? [{ key: 'language', value: langSetting }] : [] }))
}

async function listAfterOneStep($: any): Promise<string> {
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ turnId: 't1' })
  await $.tool.call({
    tool: 'mcp__task-progress__set_tasks',
    tasks: [{ title: 'x', status: 'in_progress', total: 2, done: 1 }],
  } as never)
  const r = (await $.command.run({ command: 'task-progress', args: 'list' })) as { text?: string }
  return r.text ?? ''
}

// 每種語言：面板標題用那個語言（指定 language 選項）
const TITLES: Record<string, string> = {
  en: 'Task progress',
  'zh-TW': '任務進度',
  'zh-CN': '任务进度',
  ja: 'タスク進捗',
  ko: '작업 진행',
  es: 'Progreso de tareas',
  de: 'Aufgabenfortschritt',
  fr: 'Progression des tâches',
}
for (const [lang, title] of Object.entries(TITLES)) {
  test(`panel text in ${lang}`, { options: { language: lang } }, async ($: any, on: any) => {
    engine(on)
    expect(await listAfterOneStep($)).toContain(title)
  })
}

// auto：照 Claude Code 的語言設定（語言名或 locale 都認得）
const AUTO: [string, string][] = [
  ['台灣繁體中文', '任務進度'],
  ['简体中文', '任务进度'],
  ['日本語', 'タスク進捗'],
  ['한국어', '작업 진행'],
  ['Español', 'Progreso de tareas'],
  ['de-DE', 'Aufgabenfortschritt'],
  ['français', 'Progression des tâches'],
]
for (const [setting, title] of AUTO) {
  test(`auto picks the panel language from "${setting}"`, { options: { language: 'auto' } }, async ($: any, on: any) => {
    engine(on, setting)
    expect(await listAfterOneStep($)).toContain(title)
  })
}
