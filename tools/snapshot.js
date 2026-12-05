#!/usr/bin/env node
// Before/after comparison on YOUR real data (never committed).
//   node tools/snapshot.js take  --app app.html --backup <full-backup.ndjson.gz> [--folder <deye-data>] --out before.json
//   node tools/snapshot.js diff  before.json after.json
// "take" restores the backup through the app's own Import code, then reads the deye-data folder like the cloud button,
// and writes every day's calculated summary plus what every tab draws for every week, bill cycle and year (cards, chart
// data, heat maps, analysis rows, the monthly e-mail). "diff" lists every number that changed, so each change can be explained.
'use strict'
const fs = require('fs'), path = require('path'), crypto = require('crypto')
const { loadApp, fakeFile, fakeDir } = require('./lib/harness')

const args = process.argv.slice(2), mode = args[0]
const opt = n => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : null }

// Renders every tab for every period and records what reached the screen.
// Text is stored per element (only when it changed since the previous render); chart and heat-map calls are stored as data,
// so "diff" can compare the numbers behind a chart with a tolerance instead of comparing pictures.
async function screens(A) {
  const BIG = 6000, out = {}, prev = new Map()
  const pack = v => typeof v === 'string' && v.length > BIG ? `sha1:${crypto.createHash('sha1').update(v).digest('hex')} (${v.length} chars)` : v
  A.run(`(()=>{
    globalThis.__rec=[]
    const plain=(k,v)=>typeof v==='function'?undefined:v
    for(const n of ['mkChart','mkPie','renderCalendarHeatmap','renderCostHeatmap']){
      const f=globalThis[n];if(typeof f!=='function')continue
      globalThis[n]=function(...a){__rec.push([n,JSON.parse(JSON.stringify(a.slice(0,n==='mkChart'?5:4),plain))]);return f.apply(this,a)}
    }
  })()`)
  const shot = async (name, code, { hashCharts = false, full = false } = {}) => {
    const o = {}
    A.run('__rec.length=0')
    try { const r = await A.run(code); if (typeof r === 'string') o.result = full ? r : pack(r) } catch (e) { o.error = String(e && e.message || e) }
    for (const [id, el] of A.els) {
      if (id === 'appVersion') continue   // the version label differs between any two versions; it is not a calculated value
      const v =String(el.innerHTML || '') + (el.textContent ? ' [text] ' + el.textContent : '')
      if ((prev.get(id) ?? '') !== v) { prev.set(id, v); o['#' + id] = pack(v) }   // an element that was only looked up and is still empty is not a change
    }
    const seen = {}
    for (const [fnName, a] of JSON.parse(A.run('JSON.stringify(__rec)'))) {
      const k = fnName + ':' + a[0], key = seen[k] ? k + '#' + (++seen[k]) : (seen[k] = 1, k)
      o[key] = hashCharts ? pack(JSON.stringify(a.slice(1)).padEnd(BIG + 1)) : a.slice(1)
    }
    out[name] = o
  }
  const list = code => JSON.parse(A.run(`JSON.stringify(${code})`))
  for (const k of list('[...new Set(allDaysSummary.map(d=>weekStartKey(d.date)))].sort()'))
    await shot('week ' + k, `(async()=>{await renderWeek(${JSON.stringify(k)});renderWeekAnalysis(allDaysSummary)})()`)
  for (const k of list('[...new Set(allDaysSummary.map(d=>billPeriodKey(d.date)))].sort()'))
    await shot('month ' + k, `(async()=>{curMonthKey=${JSON.stringify(k)};await renderMonth();renderMonthAnalysis(allDaysSummary)})()`)
  for (const y of list('[...new Set(allDaysSummary.map(d=>toDate(d.date).getFullYear()))].sort()'))
    await shot('year ' + y, `(async()=>{curYear=${+y};await renderYear();renderYearAnalysis(allDaysSummary)})()`)
  await shot('all-time', 'renderAllTime()')
  await shot('analysis', 'renderAnalysis()')
  for (const b of list('(actualBills||[]).filter(b=>b&&b.y&&b.m).map(b=>[+b.y,+b.m])'))
    await shot(`e-mail ${b[0]}-${String(b[1]).padStart(2, '0')}`, `(()=>{const sm=buildMonthlySummary(${b[0]},${b[1]});return sm?sm.title+' | '+sm.html:'(none)'})()`, { full: true })
  for (const d of list('allDaysSummary.map(d=>d.date)'))
    await shot('day ' + d, `renderDay(${JSON.stringify(d)})`, { hashCharts: true })
  return out
}

async function take() {
  const appPath = opt('app') || path.join(__dirname, '..', 'app.html'), backup = opt('backup'), folder = opt('folder'), out = opt('out')
  if (!backup || !out) throw new Error('need --backup and --out')
  const A = loadApp(appPath, { today: opt('today') || '2026-12-04' })
  A.ctx.__backup = fakeFile(path.basename(backup), fs.readFileSync(backup))
  await A.run(`(async()=>{await loadHistBills();await importSettingsBackup([__backup])})()`)
  const fail = A.alerts.find(m => /ไม่สำเร็จ/.test(m)); if (fail) throw new Error('restore failed: ' + fail)
  let folderResult = null
  if (folder) {
    const dir = fakeDir('deye-data')
    for (const f of fs.readdirSync(folder).filter(f => /^deye_\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort()) {
      const st = fs.statSync(path.join(folder, f))
      dir.put(f, fakeFile(f, fs.readFileSync(path.join(folder, f)), Math.round(st.mtimeMs)))
    }
    A.ctx.__dir = dir
    folderResult = await A.run(`folderSync({silent:true,handle:__dir}).then(r=>JSON.stringify(r||null))`)
  }
  const snap = JSON.parse(await A.run(`(async()=>{
    await refresh()
    const days=allDaysSummary.map(d=>({date:d.date,rows:d.rows.length,s:{...d.s,probs:undefined}}))
    const cycles={}
    allDaysSummary.forEach(d=>{const k=billPeriodKey(d.date);(cycles[k]=cycles[k]||[]).push(d)})
    const periods={}
    for(const [k,ds] of Object.entries(cycles)){
      const p=summarizePeriod(ds),o={}
      for(const [f,v] of Object.entries(p))if(typeof v==='number')o[f]=v
      periods[k]=o
    }
    return JSON.stringify({bills:actualBills,incomplete:[...INCOMPLETE_DAYS].sort(),days,periods})
  })()`))
  snap.app = path.basename(appPath); snap.folderResult = folderResult && JSON.parse(folderResult)
  snap.screens = await screens(A)
  fs.writeFileSync(out, JSON.stringify(snap))
  const billed = snap.bills.map(b => { const k = A.run(`billCycleStartStr(${+b.y},${+b.m})`); return `${b.y}-${String(b.m).padStart(2, '0')}: bill ${b.cost} vs sum ${(snap.periods[k] || {}).totalCost?.toFixed(2)}` })
  const failed = Object.entries(snap.screens).filter(([, o]) => o.error)
  console.log(`snapshot ${snap.days.length} days (${snap.days[0].date} .. ${snap.days.at(-1).date}), incomplete: ${snap.incomplete.join(',') || '-'}`)
  console.log(`screens: ${Object.keys(snap.screens).length} renders` + (failed.length ? `, ${failed.length} could not be drawn (first: ${failed[0][0]}: ${failed[0][1].error})` : ''))
  console.log('billed cycles: ' + billed.join(' | '))
}

function flat(o, pre = '', out = {}) {
  for (const [k, v] of Object.entries(o || {})) {
    if (v && typeof v === 'object') flat(v, pre + k + '.', out); else out[pre + k] = v
  }
  return out
}
function diff() {
  const a = JSON.parse(fs.readFileSync(args[1], 'utf8')), b = JSON.parse(fs.readFileSync(args[2], 'utf8'))
  const same = (x, y) => x === y || (typeof x === 'number' && typeof y === 'number' && Math.abs(x - y) < 1e-9)
  const lines = [], byField = {}
  // two long texts: show only the part around the first character that differs
  const show = (x, y) => {
    if (typeof x !== 'string' || typeof y !== 'string' || x.length + y.length < 160) return `${x} -> ${y}`
    let i = 0; while (i < x.length && x[i] === y[i]) i++
    const cut = t => JSON.stringify(t.slice(Math.max(0, i - 50), i + 50))
    return `at char ${i}: ${cut(x)} -> ${cut(y)}`
  }
  const cmp = (label, x, y) => {
    const fx = flat(x), fy = flat(y)
    for (const k of new Set([...Object.keys(fx), ...Object.keys(fy)])) if (!same(fx[k], fy[k])) { lines.push(`${label} ${k}: ${show(fx[k], fy[k])}`); byField[k] = (byField[k] || 0) + 1 }
  }
  const da = new Map(a.days.map(d => [d.date, d])), db = new Map(b.days.map(d => [d.date, d]))
  for (const k of [...new Set([...da.keys(), ...db.keys()])].sort()) {
    if (!da.has(k)) { lines.push(`${k} only in AFTER`); continue }
    if (!db.has(k)) { lines.push(`${k} only in BEFORE`); continue }
    cmp(k, { rows: da.get(k).rows, ...da.get(k).s }, { rows: db.get(k).rows, ...db.get(k).s })
  }
  for (const k of [...new Set([...Object.keys(a.periods), ...Object.keys(b.periods)])].sort()) cmp('cycle ' + k, a.periods[k], b.periods[k])
  if (a.screens && b.screens) for (const k of [...new Set([...Object.keys(a.screens), ...Object.keys(b.screens)])]) cmp('screen [' + k + ']', a.screens[k], b.screens[k])
  else console.log('note: one snapshot has no screens section (taken by an older tool) - only day summaries were compared')
  if (JSON.stringify(a.incomplete) !== JSON.stringify(b.incomplete)) lines.push(`incomplete days: [${a.incomplete}] -> [${b.incomplete}]`)
  if (JSON.stringify(a.bills) !== JSON.stringify(b.bills)) lines.push('bills differ')
  console.log(`${a.app} (${a.days.length} days${a.screens ? ', ' + Object.keys(a.screens).length + ' screens' : ''}) vs ${b.app} (${b.days.length} days${b.screens ? ', ' + Object.keys(b.screens).length + ' screens' : ''}): ${lines.length} difference(s)`)
  if (lines.length) { console.log('by field: ' + JSON.stringify(byField)); console.log(lines.slice(0, +(opt('max') || 80)).join('\n')); if (lines.length > 80) console.log('... ' + (lines.length - 80) + ' more') }
  process.exitCode = lines.length ? 2 : 0
}

;(mode === 'take' ? take() : mode === 'diff' ? Promise.resolve(diff()) : Promise.reject(new Error('usage: snapshot.js take|diff ...')))
  .catch(e => { console.error('ERROR: ' + e.message); process.exitCode = 1 })
