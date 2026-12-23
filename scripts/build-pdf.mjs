// Builds a PDF from a Markdown file in docs/ (no packages needed).
//
//   node scripts/build-pdf.mjs docs/FitTap-Complete.md
//   node scripts/build-pdf.mjs docs/FitTap-Phone-Test.md --phone
//   node scripts/build-pdf.mjs docs/X.md --out C:/somewhere/X.pdf
//
// Needs Node.js 22+ and Google Chrome or Microsoft Edge. Set CHROME=<path to
// chrome.exe or msedge.exe> if neither is in its usual place.
//
// Page 1: the "# " title and the text before the first "## " heading, then a
// table of contents (## and ### headings). {{BUILD_DATE}}, {{BUILD_COMMIT}}
// and {{BUILD_BRANCH}} in the text are filled in from Git at build time.
// Markdown supported: headings, paragraphs, lists (nested by indenting),
// [ ] / [x] boxes, tables, ``` code blocks, > quotes, **bold**, _italic_,
// `code`, [links](url). No raw HTML: everything is shown as text.
import { existsSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, resolve, basename } from 'node:path'
import { pathToFileURL } from 'node:url'

const args = process.argv.slice(2)
const input = args.find((a) => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--out')
if (!input) {
  console.error('Usage: node scripts/build-pdf.mjs docs/<file>.md [--phone] [--out <file.pdf>]')
  process.exit(1)
}
const phone = args.includes('--phone')
const out = args.includes('--out') ? args[args.indexOf('--out') + 1] : input.replace(/\.md$/i, '.pdf')

// ---------- Browser ----------
const candidates = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  `${process.env.LOCALAPPDATA ?? ''}/Google/Chrome/Application/chrome.exe`,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean)
const browser = candidates.find((p) => existsSync(p))
if (!browser) {
  console.error('Chrome or Edge not found. Set CHROME to the path of chrome.exe or msedge.exe.')
  process.exit(1)
}
process.env.CHROME = browser
const { launch, sleep } = await import(pathToFileURL(resolve(import.meta.dirname, 'perf/cdp.mjs')).href)

// ---------- Git facts ----------
const git = (cmd) => { try { return execSync(`git ${cmd}`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() } catch { return 'unknown' } }
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' })

// ---------- Markdown to HTML ----------
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const slugs = new Map()
function slug(text) {
  const base = text.toLowerCase().replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 's'
  const n = slugs.get(base) ?? 0
  slugs.set(base, n + 1)
  return n ? `${base}-${n}` : base
}
function inline(s) {
  const codes = []
  s = s.replace(/(`+)([\s\S]+?)\1/g, (_, _t, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000` })
  s = esc(s).replace(/\\\|/g, '|').replace(/\\([*_[\]()#>`])/g, '$1')
  s = s.replace(/\*\*([^*]+?)\*\*/g, '<strong>$1</strong>')
  s = s.replace(/(^|[\s(>])_([^_\s][^_]*?)_(?=[\s).,;:!?<]|$)/g, '$1<em>$2</em>')
  s = s.replace(/(^|[\s(>])\*([^*\s][^*]*?)\*(?=[\s).,;:!?<]|$)/g, '$1<em>$2</em>')
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) =>
    /^(https?:|mailto:|#)/.test(u) ? `<a href="${u}">${t}</a>` : `${t} <span class="path">(${u})</span>`)
  return s.replace(/\u0000(\d+)\u0000/g, (_, k) => `<code>${esc(codes[k].trim()).replace(/\\\|/g, '|')}</code>`)
}
const indentOf = (l) => l.match(/^ */)[0].length
const blank = (l) => l.trim() === ''
const listRe = /^( *)([-*+]|\d+[.)]) +(.*)$/
// Column widths from the content: the longest word sets a minimum, the
// average length adds room for text. With table-layout: fixed, a long word
// can never push the table wider than the page.
function colgroup(head, rows) {
  const plain = (c) => String(c ?? '').replace(/[`*\\]/g, '')
  // About 125 characters fit across a table row. Each column first gets its
  // longest word (so no word has to break), the rest is shared by text length.
  const ROW = 125
  const cols = head.map((h, k) => {
    const all = [h, ...rows.map((r) => r[k])].map(plain)
    const word = Math.max(3, ...all.map((c) => Math.max(0, ...c.split(/\s+/).map((x) => x.length))))
    const avg = all.reduce((a, c) => a + c.length, 0) / all.length
    return { word: Math.min(word, 48), want: Math.max(word, Math.min(avg * 0.55, 60)) }
  })
  const min = cols.reduce((a, c) => a + c.word, 0)
  const extra = cols.reduce((a, c) => a + (c.want - c.word), 0)
  const share = min >= ROW || extra === 0 ? 0 : (ROW - min) / extra
  const w = cols.map((c) => c.word + (c.want - c.word) * Math.min(share, 1))
  const sum = w.reduce((a, b) => a + b, 0)
  return `<colgroup>${w.map((x) => `<col style="width:${((x / sum) * 100).toFixed(1)}%">`).join('')}</colgroup>`
}

const isTableSep = (l) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(l)
const startsBlock = (l, next) => /^ {0,3}(#{1,6} |```|>|---+\s*$)/.test(l) || listRe.test(l) || (/^\s*\|/.test(l) && next !== undefined && isTableSep(next))
const cells = (row) => row.trim().replace(/^\|/, '').replace(/(?<!\\)\|\s*$/, '').split(/(?<!\\)\|/).map((c) => c.trim())

function blocks(lines, toc) {
  const html = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (blank(line)) { i++; continue }
    let m
    if (/^ *```/.test(line)) {
      const body = []
      const ind = indentOf(line)
      i++
      while (i < lines.length && !/^ *```/.test(lines[i])) body.push(lines[i++].slice(ind))
      i++
      html.push(`<pre><code>${esc(body.join('\n'))}</code></pre>`)
    } else if ((m = line.match(/^(#{1,6}) +(.*?) *#*$/))) {
      const level = m[1].length
      const text = inline(m[2])
      const id = slug(text)
      if (toc && (level === 2 || level === 3)) toc.push({ level, id, text })
      html.push(`<h${level} id="${id}">${text}</h${level}>`)
      i++
    } else if (/^---+\s*$/.test(line)) {
      html.push('<hr>')
      i++
    } else if (/^\s*\|/.test(line) && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const head = cells(line)
      i += 2
      const rows = []
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(cells(lines[i++]))
      html.push(`<table>${colgroup(head, rows)}<thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows
        .map((r) => `<tr>${head.map((_, k) => `<td>${inline(r[k] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table>`)
    } else if (/^ *>/.test(line)) {
      const body = []
      while (i < lines.length && /^ *>/.test(lines[i])) body.push(lines[i++].replace(/^ *> ?/, ''))
      html.push(`<blockquote>${blocks(body)}</blockquote>`)
    } else if ((m = line.match(listRe))) {
      const base = m[1].length
      const ordered = /\d/.test(m[2])
      const items = []
      while (i < lines.length) {
        const im = lines[i].match(listRe)
        if (!im || im[1].length !== base || /\d/.test(im[2]) !== ordered) break
        const content = im[1].length + im[2].length + 1
        const body = [im[3]]
        i++
        while (i < lines.length) {
          const l = lines[i]
          if (blank(l)) {
            let j = i
            while (j < lines.length && blank(lines[j])) j++
            if (j < lines.length && indentOf(lines[j]) >= content) { body.push(''); i++; continue }
            break
          }
          if (indentOf(l) >= content) { body.push(l.slice(content)); i++; continue }
          if (indentOf(l) > base && !listRe.test(l)) { body.push(l.trim()); i++; continue }
          if (!startsBlock(l, lines[i + 1]) && indentOf(l) <= base && body.length && !blank(body[body.length - 1])) { body.push(l.trim()); i++; continue }
          break
        }
        let box = ''
        const bm = body[0].match(/^\[( |x|X)\] +(.*)$/)
        if (bm) { box = bm[1] === ' ' ? '<span class="box"></span>' : '<span class="box done">&#10003;</span>'; body[0] = bm[2] }
        let inner = blocks(body)
        const single = inner.match(/^<p>([\s\S]*)<\/p>$/)
        if (single && !single[1].includes('<p>')) inner = single[1]
        items.push(`<li${box ? ' class="task"' : ''}>${box}${inner}</li>`)
      }
      html.push(ordered ? `<ol>${items.join('')}</ol>` : `<ul>${items.join('')}</ul>`)
    } else {
      const para = []
      while (i < lines.length && !blank(lines[i]) && !(para.length && startsBlock(lines[i], lines[i + 1]))) para.push(lines[i++])
      html.push(`<p>${para.map((l, k) => inline(l.trim()) + (/ {2,}$/.test(l) && k < para.length - 1 ? '<br>' : '')).join(' ')}</p>`)
    }
  }
  return html.join('\n')
}

// ---------- The page ----------
let src = readFileSync(input, 'utf8').replace(/\r/g, '')
  .replace(/\{\{BUILD_DATE\}\}/g, today)
  .replace(/\{\{BUILD_COMMIT\}\}/g, git('rev-parse --short HEAD'))
  .replace(/\{\{BUILD_BRANCH\}\}/g, git('rev-parse --abbrev-ref HEAD'))
const titleMatch = src.match(/^# +(.*)$/m)
const title = titleMatch ? titleMatch[1].trim() : basename(input, '.md')
const firstH2 = src.search(/^## /m)
const intro = firstH2 > 0 ? src.slice(0, firstH2).replace(/^# .*$/m, '') : ''
const rest = firstH2 > 0 ? src.slice(firstH2) : src.replace(/^# .*$/m, '')
const toc = []
const body = blocks(rest.split('\n'), toc)
const tocHtml = toc.filter((t) => t.level === 2).map((t) => {
  const subs = toc.slice(toc.indexOf(t) + 1)
  const end = subs.findIndex((s) => s.level === 2)
  const kids = (end < 0 ? subs : subs.slice(0, end)).filter((s) => s.level === 3)
  return `<li><a href="#${t.id}">${t.text}</a>${kids.length && !phone ? `<div class="sub">${kids.map((k) => `<a href="#${k.id}">${k.text}</a>`).join(' · ')}</div>` : ''}</li>`
}).join('')

const css = `
  @page { size: ${phone ? '105mm 180mm' : 'A4'}; }
  :root { --navy:#14213D; --blue:#2563EB; --ink:#1e293b; --muted:#64748b; --line:#dbe3ec; --soft:#f3f6fa; }
  * { box-sizing: border-box; }
  body { font-family: "Segoe UI", Arial, sans-serif; color: var(--ink); font-size: ${phone ? '11.5pt' : '9.5pt'}; line-height: 1.45; margin: 0; overflow-wrap: break-word; }
  h1, h2, h3, h4 { color: var(--navy); line-height: 1.25; break-after: avoid; }
  h1 { font-size: ${phone ? '22pt' : '26pt'}; margin: 0 0 10px; }
  h2 { font-size: ${phone ? '16pt' : '15pt'}; margin: 0 0 8px; padding-bottom: 4px; border-bottom: 2px solid var(--navy); break-before: page; }
  h3 { font-size: ${phone ? '13pt' : '11.5pt'}; margin: 14px 0 5px; }
  h4 { font-size: ${phone ? '12pt' : '10pt'}; margin: 10px 0 4px; }
  p { margin: 5px 0; }
  ul, ol { margin: 5px 0 5px 20px; padding: 0; }
  li { margin: 2px 0; }
  li.task { list-style: none; margin-left: -18px; }
  ${phone ? 'li.task { border: 1px solid var(--line); border-radius: 8px; padding: 6px 8px; margin: 6px 0 6px -18px; break-inside: avoid; }' : ''}
  .box { display: inline-block; width: 11px; height: 11px; border: 1.5px solid var(--navy); border-radius: 2px; margin-right: 5px; vertical-align: -1px; }
  .done { background: var(--navy); color: #fff; font-size: 8px; line-height: 9px; text-align: center; }
  a { color: var(--blue); text-decoration: none; }
  .path { color: var(--muted); }
  table { width: 100%; table-layout: fixed; border-collapse: collapse; margin: 6px 0 10px; font-size: ${phone ? '10pt' : '8pt'}; line-height: 1.35; }
  th, td { border: 1px solid var(--line); padding: 3px 5px; text-align: left; vertical-align: top; overflow-wrap: normal; }
  th { background: var(--navy); color: #fff; font-weight: 600; }
  tr { break-inside: avoid; }
  tr:nth-child(even) td { background: var(--soft); }
  code { font-family: Consolas, "Courier New", monospace; font-size: 0.92em; background: var(--soft); padding: 0 2px; border-radius: 3px; overflow-wrap: normal; }
  .nw { white-space: nowrap; }
  pre { font-family: Consolas, "Courier New", monospace; font-size: ${phone ? '10pt' : '8pt'}; line-height: 1.35; background: #0f172a; color: #e2e8f0; padding: 8px 10px; border-radius: 6px; white-space: pre; overflow-wrap: normal; break-inside: avoid; }
  pre code { background: none; padding: 0; color: inherit; font-size: inherit; }
  blockquote { margin: 5px 0 10px; padding: 6px 10px; border-left: 4px solid var(--blue); background: #eef4ff; break-inside: avoid; }
  blockquote p { margin: 0; }
  hr { border: none; border-top: 1px solid var(--line); margin: 8px 0; }
  .cover .band { background: var(--navy); color: #fff; padding: ${phone ? '18px 16px' : '26px 28px'}; border-radius: 10px; margin-bottom: 12px; }
  .cover .band h1 { color: #fff; margin: 0; }
  .cover p { font-size: ${phone ? '11pt' : '10.5pt'}; }
  .toc h2 { break-before: auto; border: none; margin-top: 14px; }
  .toc ol { list-style: none; margin-left: 0; }
  .toc li { margin: 4px 0; font-weight: 600; }
  .toc .sub { font-weight: 400; font-size: 8pt; color: var(--muted); margin: 1px 0 0 14px; }
  .toc .sub a { color: var(--muted); }
`
// Commands, file names and addresses ("generate-vapid-keys", "fit-tap.vercel.app")
// must never break at a line end: AI tools then read them wrong. Every word
// that contains - / . _ : or @ between letters or digits becomes one
// unbreakable piece; lines still break at spaces.
function noBreak(htmlText) {
  let inPre = 0
  return htmlText.split(/(<[^>]+>)/).map((part) => {
    if (part.startsWith('<')) {
      if (/^<(pre|style|title)\b/i.test(part)) inPre++
      else if (/^<\/(pre|style|title)>/i.test(part)) inPre--
      return part
    }
    if (inPre > 0) return part
    return part.replace(/[^\s<>]*[A-Za-z0-9][-/._:@][^\s<>]+/g, (w) => `<span class="nw">${w}</span>`)
  }).join('')
}

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style></head><body>
<section class="cover"><div class="band"><h1>${inline(title)}</h1></div>${blocks(intro.split('\n'))}
<div class="toc"><h2>Contents</h2><ol>${tocHtml}</ol></div></section>
${body}
</body></html>`

// ---------- Print ----------
const dir = mkdtempSync(join(tmpdir(), 'fittap-pdf-'))
const htmlFile = join(dir, 'page.html')
writeFileSync(htmlFile, noBreak(html))
const page = await launch({ width: 1000, height: 1400, port: 9480 + Math.floor(Math.random() * 100) })
try {
  await page.go(pathToFileURL(htmlFile).href)
  await sleep(800)
  // Lay the page out at the printed width, then make every table and code
  // block fit: smaller text first, a free column layout next, and only as the
  // last resort a break inside a word (reported, so it can be fixed).
  const widthPx = Math.floor(((phone ? 105 : 210) / 25.4 - (phone ? 0.5 : 1)) * 96)
  await page.send('Emulation.setEmulatedMedia', { media: 'print' })
  await page.send('Emulation.setDeviceMetricsOverride', { width: widthPx, height: 1400, deviceScaleFactor: 1, mobile: false })
  await sleep(300)
  const warnings = await page.eval(`(() => {
    const warn = []
    const over = (el) => el.scrollWidth > el.clientWidth + 1
    const pt = (el) => parseFloat(getComputedStyle(el).fontSize)
    for (const pre of document.querySelectorAll('pre')) {
      let size = pt(pre)
      while (over(pre) && size > 8) { size -= 0.5; pre.style.fontSize = size + 'px' }
      if (over(pre)) { pre.style.whiteSpace = 'pre-wrap'; warn.push('code block wraps: ' + pre.textContent.slice(0, 60)) }
    }
    for (const table of document.querySelectorAll('table')) {
      const box = table.parentElement
      const cells = () => [...table.querySelectorAll('th, td')]
      const bad = () => table.scrollWidth > box.clientWidth + 1 || cells().some(over)
      let size = pt(table)
      while (bad() && size > 8.7) { size -= 0.5; table.style.fontSize = size + 'px' }
      if (bad()) for (const c of cells().filter(over)) {
        for (const nw of c.querySelectorAll('.nw')) {
          if (nw.offsetWidth <= c.clientWidth) continue
          nw.style.whiteSpace = 'normal'; nw.style.overflowWrap = 'anywhere'
          warn.push('a word in a table breaks: ' + nw.textContent.slice(0, 70))
        }
        if (over(c)) { c.style.overflowWrap = 'anywhere'; warn.push('a table cell breaks a word: ' + c.textContent.slice(0, 70)) }
      }
    }
    for (const nw of document.querySelectorAll('.nw')) {
      if (nw.closest('table, pre')) continue
      const block = nw.closest('p, li, blockquote, div')
      if (block && nw.offsetWidth > block.clientWidth) { nw.style.whiteSpace = 'normal'; nw.style.overflowWrap = 'anywhere'; warn.push('long word breaks: ' + nw.textContent.slice(0, 60)) }
    }
    // Anything still wider than the page would make Chrome shrink every page.
    const right = document.body.clientWidth + 1
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect()
      if (r.right > right && !el.closest('.sticking')) { el.classList.add('sticking'); warn.push('wider than the page (' + el.tagName.toLowerCase() + ', ' + Math.round(r.right) + ' px): ' + el.textContent.slice(0, 70)) }
    }
    return warn
  })()`)
  for (const w of warnings) console.warn('Warning: ' + w)
  const m = phone ? { top: 0.3, bottom: 0.45, side: 0.25, font: 8 } : { top: 0.45, bottom: 0.55, side: 0.5, font: 8 }
  const r = await page.send('Page.printToPDF', {
    printBackground: true, preferCSSPageSize: true, generateDocumentOutline: true,
    marginTop: m.top, marginBottom: m.bottom, marginLeft: m.side, marginRight: m.side,
    displayHeaderFooter: true, headerTemplate: '<span></span>',
    footerTemplate: `<div style="font-size:${m.font}px;width:100%;padding:0 ${m.side}in;color:#666;display:flex;justify-content:space-between"><span>${esc(title)}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
  })
  const pdf = Buffer.from(r.data, 'base64')
  writeFileSync(out, pdf)
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length
  console.log(`Wrote ${out}: ${pages} pages, ${Math.round(pdf.length / 1024)} KB (${basename(browser)})`)
} finally {
  await page.close()
  rmSync(dir, { recursive: true, force: true })
}
