#!/usr/bin/env node
// Before/after comparison on YOUR real data (never committed).
//   node tools/snapshot.js take  --app app.html --backup <full-backup.ndjson.gz> [--folder <deye-data>] --out before.json
//   node tools/snapshot.js diff  before.json after.json
// "take" restores the backup through the app's own Import code, then reads the deye-data folder like the cloud button,
// and writes every day's calculated summary. "diff" lists every number that changed, so each change can be explained.
'use strict'
const fs = require('fs'), path = require('path')
const { loadApp, fakeFile, fakeDir } = require('./lib/harness')

const args = process.argv.slice(2), mode = args[0]
const opt = n => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : null }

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
  fs.writeFileSync(out, JSON.stringify(snap))
  const billed = snap.bills.map(b => { const k = A.run(`billCycleStartStr(${+b.y},${+b.m})`); return `${b.y}-${String(b.m).padStart(2, '0')}: bill ${b.cost} vs sum ${(snap.periods[k] || {}).totalCost?.toFixed(2)}` })
  console.log(`snapshot ${snap.days.length} days (${snap.days[0].date} .. ${snap.days.at(-1).date}), incomplete: ${snap.incomplete.join(',') || '-'}`)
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
  const cmp = (label, x, y) => {
    const fx = flat(x), fy = flat(y)
    for (const k of new Set([...Object.keys(fx), ...Object.keys(fy)])) if (!same(fx[k], fy[k])) { lines.push(`${label} ${k}: ${fx[k]} -> ${fy[k]}`); byField[k] = (byField[k] || 0) + 1 }
  }
  const da = new Map(a.days.map(d => [d.date, d])), db = new Map(b.days.map(d => [d.date, d]))
  for (const k of [...new Set([...da.keys(), ...db.keys()])].sort()) {
    if (!da.has(k)) { lines.push(`${k} only in AFTER`); continue }
    if (!db.has(k)) { lines.push(`${k} only in BEFORE`); continue }
    cmp(k, { rows: da.get(k).rows, ...da.get(k).s }, { rows: db.get(k).rows, ...db.get(k).s })
  }
  for (const k of [...new Set([...Object.keys(a.periods), ...Object.keys(b.periods)])].sort()) cmp('cycle ' + k, a.periods[k], b.periods[k])
  if (JSON.stringify(a.incomplete) !== JSON.stringify(b.incomplete)) lines.push(`incomplete days: [${a.incomplete}] -> [${b.incomplete}]`)
  if (JSON.stringify(a.bills) !== JSON.stringify(b.bills)) lines.push('bills differ')
  console.log(`${a.app} (${a.days.length} days) vs ${b.app} (${b.days.length} days): ${lines.length} difference(s)`)
  if (lines.length) { console.log('by field: ' + JSON.stringify(byField)); console.log(lines.slice(0, +(opt('max') || 80)).join('\n')); if (lines.length > 80) console.log('... ' + (lines.length - 80) + ' more') }
  process.exitCode = lines.length ? 2 : 0
}

;(mode === 'take' ? take() : mode === 'diff' ? Promise.resolve(diff()) : Promise.reject(new Error('usage: snapshot.js take|diff ...')))
  .catch(e => { console.error('ERROR: ' + e.message); process.exitCode = 1 })
