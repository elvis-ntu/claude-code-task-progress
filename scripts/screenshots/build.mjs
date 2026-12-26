// Makes the pictures in docs/<language>/ (en, zh-TW, zh-CN, jp, kr) from what the plugin itself draws.
//
//   node scripts/screenshots/build.mjs            # every language
//   node scripts/screenshots/build.mjs en jp      # only these
//   PICTURES=states node scripts/screenshots/build.mjs   # only these pictures (hero, desktop, bars, bars-desktop, themes, states, layouts)
//
// How: 1. copies the plugin to a temporary folder and runs gen.tsx there as a test, which drives the
//         plugin through a sample job and prints the element tree it draws at each step;
//      2. lays those trees out as HTML (a terminal grid, or the desktop app's proportional font);
//      3. screenshots the pages with headless Edge or Chrome; 4. slice.py crops them and builds the GIFs.
// So the bars, texts and colors are the plugin's own output; the window around them and the sample job are made up.
// Needs: the claude CLI, Edge or Chrome, Python with Pillow. Fonts: Cascadia Mono plus the system CJK fonts
// (made on Windows 11; other systems fall back to their own fonts). Set CLAUDE, BROWSER or PYTHON to override the programs.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, '..', '..')
const OUT = path.join(os.tmpdir(), 'task-progress-screenshots')
const PAGES = path.join(OUT, 'pages')
const RAW = path.join(OUT, 'raw')
fs.rmSync(OUT, { recursive: true, force: true })
fs.mkdirSync(PAGES, { recursive: true })
fs.mkdirSync(RAW, { recursive: true })
const EDGE =
  process.env.BROWSER ??
  [
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].find(p => fs.existsSync(p))
if (!EDGE) throw new Error('no Edge or Chrome found: set BROWSER to its path')

// ---- 1. a copy of the plugin with gen.tsx as its only test; what it prints is what the plugin drew
const COPY = path.join(OUT, 'plugin')
for (const dir of ['.claude-plugin', 'hooks', 'types']) fs.cpSync(path.join(REPO, dir), path.join(COPY, dir), { recursive: true })
fs.rmSync(path.join(COPY, '.claude-plugin', 'marketplace.json'), { force: true })
fs.mkdirSync(path.join(COPY, 'tests'))
fs.copyFileSync(path.join(HERE, 'gen.tsx'), path.join(COPY, 'tests', 'gen.test.tsx'))
console.log('running the plugin through the sample job…')
// (the test's console output can arrive on either stream, so both are read)
const ran = spawnSync(process.env.CLAUDE ?? 'claude', ['plugin', 'test', COPY], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
if (ran.error) throw ran.error
const log = `${ran.stdout ?? ''}\n${ran.stderr ?? ''}`
const notShots = () => log.split(/\r?\n/).filter(l => !l.startsWith('@@SHOT')).join('\n')
if (/\(fail\)/.test(log)) throw new Error('the generator failed:\n' + notShots())
if (!log.includes('@@SHOT ')) throw new Error('the generator printed nothing:\n' + notShots())
const shots = log
  .split(/\r?\n/)
  .filter(l => l.startsWith('@@SHOT '))
  .map(l => JSON.parse(l.slice(7)))
// jp and kr are the folder names; in here Japanese and Korean stay ja and ko (fonts, the page's lang attribute)
const only = process.argv.slice(2).map(a => ({ jp: 'ja', kr: 'ko' })[a] ?? a)
const LANGS = [...new Set(shots.map(s => s.lang))].filter(l => only.length === 0 || only.includes(l))

const CJK = {
  en: '"Segoe UI"',
  'zh-TW': '"Microsoft JhengHei"',
  'zh-CN': '"Microsoft YaHei"',
  ja: '"Yu Gothic UI","Meiryo"',
  ko: '"Malgun Gothic"',
}
// Words the pictures add around the plugin's own output
const WORDS = {
  en: { working: 'While Claude works', background: 'Reply ended, work goes on in the background', waiting: 'Claude needs your answer', done: 'Everything finished', unfinished: 'Not finished: Claude stopped, reply to go on', blocked: 'A step was blocked: your decision', final: 'Done. All 12 handlers are on v2 and the 148 tests pass.' },
  'zh-TW': { working: 'Claude 處理中', background: '回覆結束，背景還在做（不用回）', waiting: 'Claude 在等你回答', done: '全部做完', unfinished: '沒做完，Claude 停下來等你回', blocked: '被擋下，等你決定', final: '完成。12 個處理程式都已升到 v2，148 個測試全部通過。' },
  'zh-CN': { working: 'Claude 处理中', background: '回复结束，后台还在做（不用回）', waiting: 'Claude 在等你回答', done: '全部做完', unfinished: '没做完，Claude 停下来等你回', blocked: '被拦下，等你决定', final: '完成。12 个处理程序都已升级到 v2，148 个测试全部通过。' },
  ja: { working: 'Claude が作業中', background: '返信は終了、裏で作業継続中（返信不要）', waiting: 'Claude があなたの返信を待っています', done: 'すべて完了', unfinished: '未完了：Claude は停止中、返信で再開', blocked: 'ブロックされた作業：あなたの判断待ち', final: '完了しました。ハンドラー 12 個を v2 に移行し、テストは全 148 件成功です。' },
  ko: { working: 'Claude 작업 중', background: '답변은 끝났고 백그라운드에서 계속 작업 중', waiting: 'Claude가 답변을 기다리는 중', done: '모두 완료', unfinished: '미완료: Claude가 멈춤, 답하면 계속', blocked: '차단된 작업: 결정해 주세요', final: '완료! 핸들러 12개를 v2로 전환했고 테스트 148개가 모두 통과했습니다.' },
}

const css = lang => `
:root{--lh:22px;--fs:16px;--fg:#d6dae1;--dim:#7f8896;--bg:#0f1218;--cell:7.6px;--dlh:26px}
*{box-sizing:border-box}
html,body{margin:0;background:transparent}
body{padding:0}
.mono{font-family:"Cascadia Mono","Cascadia Code",Consolas,"Segoe UI Symbol",${CJK[lang]},monospace;font-size:var(--fs);line-height:var(--lh);color:var(--fg);font-variant-ligatures:none;font-feature-settings:"liga" 0,"calt" 0}
.mono.sm{--fs:14px;--lh:20px}
.c,.w{display:inline-block;text-align:center;height:var(--lh);vertical-align:top;white-space:pre}
.c{width:1ch}.w{width:2ch}
.b{display:flex;min-width:0}
.mono .t{white-space:pre;min-width:0;overflow:hidden;height:var(--lh);flex-shrink:1}
.mono .t .t{display:inline-block;vertical-align:top;overflow:visible}
.dimc{color:var(--dim)}
.ln{height:var(--lh);white-space:pre;overflow:hidden}
.rule{height:var(--lh);background:linear-gradient(#3a4150,#3a4150) center/100% 1px no-repeat}
.user{background:#232833;margin:0 -18px;padding:0 18px}
.cursor{display:inline-block;width:1ch;height:calc(var(--lh) - 4px);margin-top:2px;background:#d6dae1;vertical-align:top}
.win{background:var(--bg);overflow:hidden;display:flex;flex-direction:column}
.titlebar{height:38px;flex:none;background:#191d25;display:flex;align-items:center;padding:0 14px;gap:8px;position:relative;border-bottom:1px solid #0a0c10}
.titlebar i{width:12px;height:12px;border-radius:50%;display:block}
.titlebar span{position:absolute;left:0;right:0;text-align:center;font:13px "Segoe UI",sans-serif;color:#8b93a1}
.body{padding:14px 18px 12px;display:flex;flex-direction:column;flex:1}
.transcript{flex:1}
.panel{position:relative}
.mark{position:absolute;right:0;top:0;color:var(--dim)}
.frame{overflow:hidden}
.heroes{display:grid;gap:0}
.stage{display:inline-block;overflow:hidden;padding:30px;border-radius:22px;background:linear-gradient(135deg,#4f6bff 0%,#8a5cf6 48%,#f06ba8 100%)}
.grid{display:grid;gap:20px}
.card{background:var(--bg);border-radius:12px;padding:12px 14px 14px;box-shadow:0 12px 32px rgba(8,10,30,.42),0 0 0 1px rgba(255,255,255,.07)}
.label{font:600 12.5px "Cascadia Mono",Consolas,${CJK[lang]},monospace;color:#9fb0ff;margin:0 0 8px 2px;letter-spacing:.2px}
.label b{color:#ffd479;font-weight:600}
.desk{font-family:"Segoe UI",${CJK[lang]},sans-serif;font-size:14px;line-height:var(--dlh);color:#e8e6e3}
.desk .t{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.desk .t .t{overflow:visible}
.desk .dimc{color:#9a9790}
.desk img{display:block}
.card.deskcard{background:#262624;padding:14px 16px 16px}
`

const js = `
const WIDE=/[\\u1100-\\u115F\\u2E80-\\u303E\\u3041-\\u33FF\\u3400-\\u4DBF\\u4E00-\\u9FFF\\uA000-\\uA4CF\\uAC00-\\uD7A3\\uF900-\\uFAFF\\uFE30-\\uFE4F\\uFF00-\\uFF60\\uFFE0-\\uFFE6]/
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
function cells(str){let o='';for(const ch of Array.from(String(str))){o+='<span class="'+(WIDE.test(ch)?'w':'c')+'">'+esc(ch)+'</span>'}return o}
function num(v,unit){return typeof v==='number'?v+unit:null}
// one node of the tree the plugin drew; term=true lays it out on the character grid
function T(node,term){
  if(node==null||node===false)return''
  if(typeof node==='string'||typeof node==='number')return term?cells(node):esc(String(node))
  const p=node.props||{}
  const kids=(node.children||[]).map(c=>T(c,term)).join('')
  const unitX=term?'ch':'*var(--cell)'
  const X=n=>term?n+'ch':'calc('+n+' * var(--cell))'
  const Y=n=>term?'calc('+n+' * var(--lh))':'calc('+n+' * var(--dlh))'
  if(node.type==='Text'){
    let st='';let cls='t'
    if(p.color)st+='color:'+p.color+';'
    if(p.backgroundColor)st+='background:'+p.backgroundColor+';'+(term?'':'border-radius:4px;padding:0 2px;')
    if(p.bold)st+='font-weight:700;'
    if(p.dimColor)cls+=' dimc'
    return '<span class="'+cls+'" style="'+st+'">'+kids+'</span>'
  }
  if(node.type==='Svg'){
    return '<img width="'+p.width+'" height="'+p.height+'" src="data:image/svg+xml;charset=utf-8,'+encodeURIComponent(p.source)+'">'
  }
  if(node.type==='Box'){
    const dir=p.flexDirection||'row'
    let st='flex-direction:'+dir+';'
    const cg=p.columnGap!==undefined?p.columnGap:p.gap, rg=p.rowGap!==undefined?p.rowGap:p.gap
    if(typeof cg==='number'&&dir==='row')st+='column-gap:'+X(cg)+';'
    if(typeof rg==='number'&&dir==='column')st+='row-gap:'+Y(rg)+';'
    if(typeof p.width==='number')st+='width:'+X(p.width)+';'
    if(p.flexShrink!==undefined)st+='flex-shrink:'+p.flexShrink+';'
    if(typeof p.paddingX==='number')st+='padding:0 '+X(p.paddingX)+';'
    if(p.alignItems)st+='align-items:'+p.alignItems+';'
    if(!term&&dir==='row')st+='min-height:var(--dlh);'
    if(term&&dir==='row')st+='height:var(--lh);'
    return '<div class="b" style="'+st+'">'+kids+'</div>'
  }
  return kids
}
`

const fmtSpin = ms => {
  const s = Math.floor(ms / 1000)
  return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`
}

// ---------- the animation: one fixed-size frame per step
const HERO = { cols: 85, rows: 20 }
function heroFrame(f, i, loc, lang) {
  const glyph = ['·', '✢', '✳', '✶', '✻', '✽'][i % 6]
  const tok = (1.4 + (f.ms / 1000) * 0.046).toFixed(1)
  const tr = f.done
    ? `<div class="ln user" data-t="${encodeURIComponent('❯ ' + loc.prompt)}"></div><div class="ln"></div>
       <div class="ln" data-t="${encodeURIComponent('● ' + loc.reply)}"></div><div class="ln"></div>
       <div class="ln" data-t="${encodeURIComponent('● ' + WORDS[lang].final)}"></div><div class="ln"></div>
       <div class="ln badge" data-badge="${encodeURIComponent(JSON.stringify(f.badge.children[0]))}" data-t="${encodeURIComponent('  ✻ Worked for ' + fmtSpin(f.ms))}"></div>`
    : `<div class="ln user" data-t="${encodeURIComponent('❯ ' + loc.prompt)}"></div><div class="ln"></div>
       <div class="ln" data-t="${encodeURIComponent('● ' + loc.reply)}"></div><div class="ln"></div>
       <div class="ln spin" data-a="${encodeURIComponent(glyph + ' Simmering' + f.suffix)}" data-b="${encodeURIComponent(' (' + fmtSpin(f.ms) + ' · ↓ ' + tok + 'k tokens)')}"></div>`
  const hint = f.done ? '  ⏵⏵ accept edits on (shift+tab to cycle)' : '  ⏵⏵ accept edits on (shift+tab to cycle) · esc to interrupt'
  return `<div class="frame"><div class="win mono" style="width:100%;height:100%">
    <div class="titlebar"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i><span>~/work/orders-api</span></div>
    <div class="body"><div class="transcript">${tr}</div>
      <div class="panel"><span class="mark" data-t="${encodeURIComponent('[-]')}"></span><div class="tree" data-tree="${encodeURIComponent(JSON.stringify(f.tree))}"></div></div>
      <div class="ln"></div><div class="rule"></div><div class="ln prompt"></div><div class="rule"></div>
      <div class="ln dimc" data-t="${encodeURIComponent(hint)}"></div>
    </div></div></div>`
}
const fill = `
document.querySelectorAll('[data-tree]').forEach(el=>{el.innerHTML=T(JSON.parse(decodeURIComponent(el.dataset.tree)),!el.classList.contains('d'))})
document.querySelectorAll('.spin').forEach(el=>{el.innerHTML='<span style="color:#d97757">'+cells(decodeURIComponent(el.dataset.a))+'</span><span class="dimc">'+cells(decodeURIComponent(el.dataset.b))+'</span>'})
document.querySelectorAll('.badge').forEach(el=>{el.innerHTML='<span style="display:inline-flex;vertical-align:top">'+T(JSON.parse(decodeURIComponent(el.dataset.badge)),true)+'</span><span class="dimc">'+cells(decodeURIComponent(el.dataset.t))+'</span>'})
document.querySelectorAll('[data-t]:not(.badge)').forEach(el=>{el.innerHTML=cells(decodeURIComponent(el.dataset.t))})
document.querySelectorAll('.prompt').forEach(el=>{el.innerHTML=cells('❯ ')+'<span class="cursor"></span>'})
`
const page = (lang, body, extra = '') => `<!doctype html><html lang="${lang}"><meta charset="utf-8"><style>${css(lang)}${extra}</style><body>${body}<script>${js}${fill}</script></body></html>`

const jobs = []
const PICTURES = (process.env.PICTURES ?? '').split(',').filter(Boolean)
function emit(name, lang, html, w, h, scale) {
  if (PICTURES.length > 0 && !PICTURES.includes(name)) return
  const file = path.join(PAGES, `${lang}-${name}.html`)
  fs.writeFileSync(file, html)
  jobs.push({ file, png: path.join(RAW, `${lang}-${name}.png`), w, h, scale })
}

const meta = {}
for (const lang of LANGS) {
  const mine = shots.filter(s => s.lang === lang)
  const by = id => mine.filter(s => s.id === id)

  // ---- hero frames in one grid
  const hero = by('hero')[0]
  // px: 85 cells of a 16px Cascadia Mono (0.586em) + side padding; rows + title bar + padding
  const FW = 836, FH = 38 + 26 + HERO.rows * 22
  const COLS = 6
  const frames = hero.frames.map((f, i) => heroFrame(f, i, hero.loc, lang)).join('')
  const rowsN = Math.ceil(hero.frames.length / COLS)
  emit('hero', lang, page(lang, `<div class="heroes" style="grid-template-columns:repeat(${COLS},${FW}px);grid-auto-rows:${FH}px;width:${FW * COLS}px">${frames}</div>`, `.frame{width:${FW}px;height:${FH}px}`), FW * COLS, FH * rowsN, 1.5)
  meta[lang] = { hero: { fw: FW, fh: FH, cols: COLS, n: hero.frames.length, scale: 1.5 } }

  const card = (s, cls, label) => `<div class="card ${cls.includes('d') ? 'deskcard' : ''}">${label ? `<div class="label">${label}</div>` : ''}<div class="${cls.includes('d') ? 'desk' : 'mono sm'}"><div class="tree ${cls.includes('d') ? 'd' : ''}" data-tree="${encodeURIComponent(JSON.stringify(s.tree))}"></div></div></div>`
  const optLabel = l => l.replace(/^(\w+): (".*")$/, '$1: <b>$2</b>')
  const stage = (inner, cols) => `<div class="stage"><div class="grid" style="grid-template-columns:repeat(${cols},max-content)">${inner}</div></div>`

  emit('desktop', lang, page(lang, stage(card(by('desktop')[0], 'd', ''), 1)), 1100, 500, 2)
  emit('bars', lang, page(lang, stage(by('bars').map(s => card(s, 't', optLabel(s.label))).join(''), 2)), 1400, 900, 2)
  emit('bars-desktop', lang, page(lang, stage(by('bars-desktop').map(s => card(s, 'd', optLabel(s.label))).join(''), 2)), 1700, 700, 2)
  emit('themes', lang, page(lang, stage(by('themes').map(s => card(s, 't', optLabel(s.label))).join(''), 2)), 1400, 900, 2)
  const order = ['working', 'background', 'waiting', 'done', 'unfinished', 'blocked']
  emit('states', lang, page(lang, stage(order.map(k => card(by('states').find(s => s.key === k), 't', WORDS[lang][k])).join(''), 2)), 2000, 900, 2)
  emit('layouts', lang, page(lang, stage(by('layouts').map(s => card(s, 't', optLabel(s.label))).join(''), 1)), 1100, 500, 2)
}
fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta))

for (const j of jobs) {
  execFileSync(EDGE, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
    `--user-data-dir=${path.join(OUT, 'edge-profile')}`,
    `--force-device-scale-factor=${j.scale}`,
    '--default-background-color=00000000',
    `--window-size=${j.w},${j.h}`,
    `--screenshot=${j.png}`,
    pathToFileURL(j.file).href,
  ], { stdio: 'ignore', timeout: 60000 })
  console.log('shot', path.basename(j.png))
}

// ---- 4. crop, and build the GIFs, into docs/<language>/
execFileSync(process.env.PYTHON ?? 'python', [path.join(HERE, 'slice.py'), OUT, path.join(REPO, 'docs'), ...LANGS], { stdio: 'inherit' })
