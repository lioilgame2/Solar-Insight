#!/usr/bin/env node
// Release gate for Solar Insight:  node tools/check.js [--app app.html] [--only <text>]
// Part 1 checks the files agree with each other. Part 2 runs the app's real code on synthetic days
// and compares against numbers worked out here by hand (tariff constants are repeated on purpose:
// the test must not borrow the app's own arithmetic).
'use strict'
const fs = require('fs'), path = require('path'), vm = require('vm')
const H = require('./lib/harness')

const args = process.argv.slice(2)
const opt = n => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : null }
const ROOT = path.join(__dirname, '..')
const APP = path.resolve(opt('app') || path.join(ROOT, 'app.html'))
const PS1 = path.resolve(opt('ps1') || path.join(ROOT, 'deye-sync.ps1'))
const ONLY = opt('only')

const tests = []
const test = (name, fn) => tests.push({ name, fn })
const near = (a, b, tol, msg) => { if (!(Math.abs(a - b) <= tol)) throw new Error(`${msg}: got ${a}, expected ${b} (±${tol})`) }
const eq = (a, b, msg) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`) }
const ok = (c, msg) => { if (!c) throw new Error(msg) }

// MEA TOU residential (1.2.2) and tiered (1.1.2) rates the app ships with, baht/kWh before VAT
const T = { on: 5.7982, off: 2.6369, ft: 0.0972, srv: 24.62, vat: 1.07, t1: 3.2484, t2: 4.2218, t3: 4.4217 }

async function boot(today = '2026-12-01') {
  const A = H.loadApp(APP, { today })
  await A.run('loadHistBills()')
  A.sync = async dir => { A.ctx.__dir = dir; return JSON.parse(await A.run('folderSync({silent:true,handle:__dir}).then(r=>JSON.stringify(r||null))')) }
  A.day = async date => JSON.parse(await A.run(`(async()=>{await refresh();const d=allDaysSummary.find(x=>x.date===${JSON.stringify(date)});return JSON.stringify(d?{rows:d.rows.length,cols:d.cols,s:d.s,incomplete:INCOMPLETE_DAYS.has(d.date)}:null)})()`))
  A.json = async code => JSON.parse(await A.run(`(async()=>JSON.stringify(await (${code})))()`))
  return A
}
const dirOf = (files) => { const d = H.fakeDir('deye-data'); files.forEach(f => d.put(f.name, f)); return d }
const datesFrom = (start, n) => { const out = [], [y, m, d] = start.split('-').map(Number); for (let i = 0; i < n; i++) { const x = new Date(Date.UTC(y, m - 1, d + i)); out.push(x.toISOString().slice(0, 10)) } return out }

// ───────────────────────── Part 1: files agree ─────────────────────────
test('files: every inline <script> parses', () => {
  const { blocks } = H.readApp(APP)
  blocks.filter(b => !/\bsrc=|type="text\/plain"/.test(b.attrs)).forEach((b, i) => new vm.Script(b.src, { filename: `inline-${i + 1}.js` }))
})
test('files: sync script embedded in the app is identical to deye-sync.ps1', () => {
  const norm = s => s.replace(/^﻿/, '').replace(/\r\n/g, '\n').trim()
  const emb = H.readApp(APP).embeddedPs1
  ok(emb != null, 'app has no <script id="deyeSyncPs1">')
  const a = norm(emb).split('\n'), b = norm(fs.readFileSync(PS1, 'utf8')).split('\n')
  for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) throw new Error(`differs at line ${i + 1}:\n  app : ${a[i]}\n  ps1 : ${b[i]}`)
})
test('files: deye-sync.ps1 is plain ASCII (Windows PowerShell 5.1 misreads other characters)', () => {
  const m = fs.readFileSync(PS1, 'utf8').replace(/^﻿/, '').match(/[^\x00-\x7F]/)
  ok(!m, 'non-ASCII character found: ' + (m && JSON.stringify(m[0])))
})
test('files: one version number everywhere', () => {
  const { html, main } = H.readApp(APP)
  const v = (main.match(/const APP_VERSION='([\d.]+)'/) || [])[1]
  ok(v, "const APP_VERSION='x.y.z' not found in the app")
  eq((html.match(/console\.log\("New Version ([\d.]+)"\)/) || [])[1], v, 'console.log version at the top of app.html')
  eq((fs.readFileSync(PS1, 'utf8').match(/Solar Insight helper \(v([\d.]+)\)/) || [])[1], v, 'version in the deye-sync.ps1 header')
})
test('files: Off-Peak holiday table covers this year, and next year from October on', () => {
  const A = H.loadApp(APP)
  const now = new Date(), y = now.getFullYear()
  ok(A.run(`!!(TOU_HOLIDAYS_BY_YEAR[${y}]||TOU_HOLIDAYS_PROVISIONAL[${y}])`), `no holiday list for ${y}`)
  if (now.getMonth() >= 9) ok(A.run(`!!(TOU_HOLIDAYS_BY_YEAR[${y + 1}]||TOU_HOLIDAYS_PROVISIONAL[${y + 1}])`), `no holiday list for ${y + 1} — add it before the year turns`)
})

// ───────────────────────── Part 2: behaviour ─────────────────────────
test('cost: TOU weekday splits on/off-peak at 09:00 and 22:00', async () => {
  const A = await boot(), date = '2026-09-01'   // Tuesday, cycle 15 Aug–14 Sep = 31 days
  await A.sync(dirOf([H.apiDayFile(date)]))
  const d = await A.day(date), imp = H.purchaseAt(1439), on = H.purchaseAt(1320) - H.purchaseAt(540)
  near(d.s.imp, imp, 1e-9, 'grid import kWh'); near(d.s.onPeakImp, on, 1e-9, 'on-peak kWh'); near(d.s.offPeakImp, imp - on, 1e-9, 'off-peak kWh')
  near(on, 0.9, 1e-9, 'oracle sanity')
  near(d.s.costOn, on * (T.on + T.ft) * T.vat, 0.005, 'on-peak baht')
  near(d.s.costOff, ((imp - on) * (T.off + T.ft) + T.srv / 31) * T.vat, 0.005, 'off-peak baht')
  near(d.s.costTotal, d.s.costOn + d.s.costOff, 0.005, 'total baht')
})
test('cost: Saturday and an MEA holiday are off-peak all day; the day after is not', async () => {
  const A = await boot()
  await A.sync(dirOf(['2026-09-05', '2026-08-12', '2026-08-13'].map(d => H.apiDayFile(d))))
  for (const date of ['2026-09-05', '2026-08-12']) {
    const d = await A.day(date)
    eq(d.s.onPeakImp, 0, date + ' on-peak kWh'); near(d.s.offPeakImp, H.purchaseAt(1439), 1e-9, date + ' off-peak kWh'); eq(d.s.costOn, 0, date + ' on-peak baht')
  }
  near((await A.day('2026-08-13')).s.onPeakImp, 0.9, 1e-9, 'Thursday after the holiday is a normal on-peak day')
})
test('cost: day before the TOU meter uses the tiered rate', async () => {
  const A = await boot(), date = '2026-04-21'   // before touStart 2026-05-05, cycle 15 Apr–14 May = 30 days
  await A.sync(dirOf([H.apiDayFile(date)]))
  const d = await A.day(date), imp = H.purchaseAt(1439)
  eq(d.s.onPeakImp, 0, 'no on-peak before TOU')
  near(d.s.costTotal, (imp * (T.t1 + T.ft) + T.srv / 30) * T.vat, 0.005, 'flat baht (75 kWh/month sits in tier 1)')
  near(A.run('tieredEnergyCost(150,getP())'), 150 * T.t1, 1e-6, 'tier edge 150')
  near(A.run('tieredEnergyCost(400,getP())'), 150 * T.t1 + 250 * T.t2, 1e-6, 'tier edge 400')
  near(A.run('tieredEnergyCost(500,getP())'), 150 * T.t1 + 250 * T.t2 + 100 * T.t3, 1e-6, 'above 400')
})
test('holidays: 2027 list (provisional) and Buddhist-era input', async () => {
  const A = await boot()
  ok(A.run(`isOffPeakHoliday('2027-01-01')&&isOffPeakHoliday('2027-05-20')&&isOffPeakHoliday('2027-07-19')`), '2027 regular holidays must be off-peak')
  ok(!A.run(`isOffPeakHoliday('2027-02-22')||isOffPeakHoliday('2027-12-06')`), 'substitute holidays stay on-peak')
  ok(!A.run('holidayYearVerified(2027)'), '2027 must still be flagged as not confirmed by MEA')
  ok(A.run('TOU_HOLIDAYS_BY_YEAR[2026].length===19'), '2026 list must keep its 19 dates')
  A.run(`applySystemInfo({customHolidays:['2570-05-21','2027-08-13','bad']})`)
  eq(JSON.parse(A.run('JSON.stringify(customHolidays)')), ['2027-05-21', '2027-08-13'], 'B.E. year converted, junk dropped')
  A.els.set('sysCustomHolidays', Object.assign(A.ctx.document.getElementById('sysCustomHolidays'), { value: '2570-05-21\n2027-08-13 , 2027-10-25' }))
  eq(JSON.parse(A.run('JSON.stringify(readSystemInfoForm().customHolidays)')), ['2027-05-21', '2027-08-13', '2027-10-25'], 'comma, space or new line all separate dates')
})
test('import: morning partial file is replaced by the full day', async () => {
  const A = await boot('2026-09-01'), date = '2026-09-01'
  await A.sync(dirOf([H.apiDayFile(date, { untilMin: 420 }, 1)]))
  let d = await A.day(date); eq(d.rows, 140, 'rows after the 07:00 file'); ok(d.incomplete, 'partial day must be flagged incomplete')
  const r = await A.sync(dirOf([H.apiDayFile(date, {}, 2)]))
  d = await A.day(date); eq(r.cnt, 1, 'days imported'); eq(d.rows, 480, 'rows after the full file'); ok(!d.incomplete, 'full day must not be flagged')
  near(d.s.imp, H.purchaseAt(1439), 1e-9, 'import kWh after the full file')
})
test('import: re-download with one group missing keeps the columns it lacks', async () => {
  const A = await boot(), date = '2026-09-01'
  await A.sync(dirOf([H.apiDayFile(date, {}, 1)]))
  const before = await A.day(date)
  await A.sync(dirOf([H.apiDayFile(date, { dropParts: [5] }, 2)]))   // DailyConsumption + temperatures missing
  const after = await A.day(date)
  ok(after.cols.loadK, 'load column name was wiped')
  near(after.s.load, before.s.load, 1e-9, 'daily load kWh'); near(after.s.acT.max, before.s.acT.max, 1e-9, 'AC temperature')
  eq(after.rows, 480, 'rows')
})
test('import: a day that could not be saved is retried on the next sync', async () => {
  const A = await boot(), dir = dirOf([H.apiDayFile('2026-09-01')])
  A.run('db={}')                                    // every IndexedDB write now fails
  const r1 = await A.sync(dir)
  ok(r1.errs.length > 0, 'failed save must be reported')
  eq(await A.json(`settingsGet('syncFolderSeen')`), {}, 'file must not be remembered as read')
  A.run('db=null')
  eq((await A.sync(dir)).cnt, 1, 'second sync imports it again')
})
test('import: deleting a day (or all days) lets the folder bring it back', async () => {
  const A = await boot(), dir = dirOf(['2026-09-01', '2026-09-02'].map(d => H.apiDayFile(d)))
  eq((await A.sync(dir)).cnt, 2, 'first import')
  await A.run(`deleteDay('2026-09-01')`)
  ok(!(await A.day('2026-09-01')), 'day is gone after delete')
  eq((await A.sync(dir)).cnt, 1, 're-import after deleting one day')
  await A.run('deleteAllData()')
  eq((await A.sync(dir)).cnt, 2, 're-import after deleting everything')
})
test('import: a day holding only the 00:00 row of the next file counts as incomplete', async () => {
  const A = await boot()
  ok(A.run(`dayIsIncomplete({rows:[{Time:'2026/09/02 00:00:20'}],cols:{time:'Time'}})`), 'one-row day must be incomplete')
})
test('alerts: problems of a day do not depend on which day was opened last', async () => {
  const A = await boot()
  const night = t => Math.round(H.lin(t, [[0, 80], [360, 30], [780, 100], [1080, 100], [1440, 40]]))
  A.put('__x', H.xlsxRows('2026-06-10', { socFn: night }))
  await A.run(`(async()=>{detectC(__x[0]);await saveDayRows('2026-06-10',__x,JSON.parse(JSON.stringify(C)),'xlsx')})()`)
  await A.sync(dirOf([H.apiDayFile('2026-09-01')]))
  const probs = last => A.json(`(async()=>{const x=await dbGet('2026-06-10'),o=await dbGet(${JSON.stringify(last)});await refresh();Object.assign(C,o.cols);return getDayProblems(getSum(x),x.rows,x.date,x.cols)})()`)
  const afterApi = await probs('2026-09-01'), afterSelf = await probs('2026-06-10')
  eq(afterApi, afterSelf, 'same day, same problems')
  ok(afterSelf.includes('ใช้แบตกลางคืนสูง'), 'night battery use (80→30 and 60→40) must be flagged')
})
const cycleFiles = (o = {}) => datesFrom('2026-08-15', 31).map(d => H.apiDayFile(d, d === o.partial ? { untilMin: 600 } : {}))
const cycleSum = A => A.json(`(async()=>{await refresh();const k=billCycleStartStr(2026,9);const ds=allDaysSummary.filter(d=>billPeriodKey(d.date)===k);return {n:ds.length,sum:ds.reduce((a,d)=>a+d.s.costTotal,0),kwhSame:ds.every(d=>d.s.imp===d.s._orig.imp),mOn:ds.reduce((a,d)=>a+d.s.meterOnKwh,0),mOff:ds.reduce((a,d)=>a+d.s.meterOffKwh,0),hiddenW:CYCLE_CALIBRATION['2026-09'].hiddenW}})()`)
test('bill: daily costs of a billed TOU cycle add up to the bill, kWh untouched', async () => {
  const A = await boot()
  await A.sync(dirOf(cycleFiles({ partial: '2026-08-20' })))
  A.put('__b', [{ y: 2026, m: 9, cost: 900, onPeakKwh: 30, offPeakKwh: 55, ft: 0.1 }])
  A.run('actualBills=__b')
  const r = await cycleSum(A)
  eq(r.n, 31, 'days in cycle'); ok(r.hiddenW > 0, 'bill kWh above inverter kWh must give a positive hidden load')
  near(r.sum, 900, 0.01, 'sum of daily costs'); ok(r.kwhSame, 'inverter kWh must not be altered')
  near(r.mOn, 30, 1e-9, 'meter-side on-peak kWh of the days (one of them incomplete) add up to the bill'); near(r.mOff, 55, 1e-9, 'meter-side off-peak kWh add up to the bill')
})
test('bill: same when the cycle is before the TOU meter and the meter reads more than the inverter', async () => {
  const A = await boot()
  A.run(`applySystemInfo({touStart:'2026-12-31'})`)
  await A.sync(dirOf(cycleFiles()))
  A.put('__b', [{ y: 2026, m: 9, cost: 500, normalKwh: 110, ft: 0.1 }])
  A.run('actualBills=__b')
  const r = await cycleSum(A)
  ok(r.hiddenW > 20, 'hidden load expected (110 kWh billed vs 77 kWh seen)')
  near(r.sum, 500, 0.01, 'sum of daily costs')
  near(r.mOn + r.mOff, 110, 1e-9, 'meter-side kWh of the days add up to the bill'); eq(r.mOn, 0, 'no on-peak before the TOU meter')
})
test('projection: end-of-cycle estimate ignores the unfinished day', async () => {
  const A = await boot('2026-08-25'), days = datesFrom('2026-08-15', 11)
  await A.sync(dirOf(days.map(d => H.apiDayFile(d, d === '2026-08-25' ? { untilMin: 420 } : {}))))
  const r = await A.json(`(async()=>{await refresh();const k=billPeriodKey('2026-08-25'),ds=allDaysSummary.filter(d=>billPeriodKey(d.date)===k)
    const full=ds.filter(d=>!isPartialDay(d.date)),tot=ds.reduce((a,d)=>a+d.s.costTotal,0)
    return {n:ds.length,nFull:full.length,avgFull:full.reduce((a,d)=>a+d.s.costTotal,0)/full.length,p:projectBillingCycle(billCycleDays(k),ds,tot)}})()`)
  eq([r.n, r.nFull], [11, 10], 'days / full days')
  near(r.p.projectedCost, r.avgFull * 31, 0.01, 'projected cost = average full day × 31')
})
test('e-mail: the monthly summary is queued once per bill month', async () => {
  const A = await boot('2026-09-20'), dir = dirOf(cycleFiles())
  await A.sync(dir)
  dir.rw = 'granted'
  A.put('__b', [{ y: 2026, m: 9, cost: 900, onPeakKwh: 30, offPeakKwh: 55, ft: 0.1 }])
  await A.run(`(async()=>{actualBills=__b;await refresh()})()`)
  const first = await A.json('autoQueueSummaryOnce(2026,9,{handle:__dir})')
  ok(first === true, 'first call must write the summary')
  const outbox = dir._map.get('_outbox'); ok(outbox && outbox._map.has('summary_2026-09.html'), 'summary file written')
  outbox._map.clear()                                // the sync script moves sent files away
  ok((await A.json('autoQueueSummaryOnce(2026,9,{handle:__dir})')) === false, 'second call must not queue again')
  eq(outbox._map.size, 0, 'nothing written the second time')
})
test('e-mail: summary queued right after saving a bill already uses that bill', async () => {
  const A = await boot('2026-09-20'), dir = dirOf(cycleFiles())
  await A.sync(dir)
  dir.rw = 'granted'
  const before = await A.json(`(async()=>{await refresh();return cycleDaysOf(2026,9).reduce((a,d)=>a+d.s.costOn,0)})()`)
  const set = (id, v) => { A.ctx.document.getElementById(id).value = v }
  set('brYM', '2026-09'); set('brC', '900'); set('brFt', '0.1')
  A.run(`{const q=queueMonthlySummary;queueMonthlySummary=(y,m,o)=>q(y,m,{...o,handle:__dir})};billReviewCur={mode:'new'}`)
  await A.run('confirmBillReview()')
  const after = await A.json(`cycleDaysOf(2026,9).reduce((a,d)=>a+d.s.costOn,0)`)
  ok(Math.abs(after - before) > 50, 'test needs the bill to change the on-peak cost (before ' + before + ', after ' + after + ')')
  const html = await dir._map.get('_outbox')._map.get('summary_2026-09.html').text()
  const money = v => '฿' + Number(v).toLocaleString('th-TH', { maximumFractionDigits: 0 })
  ok(html.includes('>' + money(after) + '<'), 'summary must show the calibrated on-peak cost ' + money(after))
  ok(!html.includes('>' + money(before) + '<'), 'summary still shows the cost from before the bill: ' + money(before))
})
test('sync: one click raises one permission prompt, and refusing write access still syncs', async () => {
  const mk = (o) => Object.assign(dirOf([H.apiDayFile('2026-09-01')]), { permission: 'prompt' }, o)
  let A = await boot(), dir = mk({ onRequest: 'granted' })
  eq((await A.sync(dir)).cnt, 1, 'sync when the user allows read+write'); eq(dir.requests, ['readwrite'], 'prompts raised')
  await A.run('_autoBackupRun'); ok(dir._map.has('_backup'), 'backup written in the same click')
  A = await boot(); dir = mk({ onRequest: 'denied' })
  eq((await A.sync(dir)).cnt, 1, 'sync when the user refuses write access'); eq(dir.requests, ['readwrite', 'read'], 'falls back to a read prompt')
  A = await boot(); dir = mk({ permission: 'granted', onRequest: 'denied' })
  await A.sync(dir); await A.sync(dir)
  eq(dir.requests, ['readwrite'], 'write access is asked once per app session, not on every click')
})
test('backup: weekly automatic backup into the data folder restores everything', async () => {
  const dir = dirOf(['2026-09-01', '2026-09-02', '2026-09-03'].map(d => H.apiDayFile(d)))
  const A = await boot('2026-09-10')
  await A.sync(dir)
  A.put('__b', [{ y: 2026, m: 9, cost: 900, onPeakKwh: 30, offPeakKwh: 55, ft: 0.1 }])
  await A.run(`(async()=>{actualBills=__b;await settingsPut('actualBills',actualBills);FT_AUTO=false;await settingsPut('ftAuto',false)})()`)
  eq((await A.json('autoBackupToFolder(__dir)')).why, 'no-permission', 'no backup until the user allows writing to the folder')
  dir.rw = 'granted'
  const r1 = await A.json('autoBackupToFolder(__dir)')
  ok(r1 && r1.written, 'first backup must be written: ' + JSON.stringify(r1))
  const bdir = dir._map.get('_backup'); eq([...bdir._map.keys()], ['solar-insight-auto-backup-2026-09-10.ndjson.gz'], 'backup file')
  ok(!(await A.json('autoBackupToFolder(__dir)')).written, 'not due again the same day')
  const B = await boot('2026-09-11')                 // a different browser, empty
  B.ctx.__f = bdir._map.get('solar-insight-auto-backup-2026-09-10.ndjson.gz'); B.ctx.__f.name = 'solar-insight-auto-backup-2026-09-10.ndjson.gz'
  await B.run('importSettingsBackup([__f])')
  ok(!B.alerts.some(m => /ไม่สำเร็จ/.test(m)), 'restore failed: ' + B.alerts.join(' | '))
  eq(await B.json(`(async()=>{await refresh();return {days:dates,bills:actualBills.map(b=>[b.y,b.m,+b.cost]),ftAuto:FT_AUTO}})()`),
    { days: ['2026-09-01', '2026-09-02', '2026-09-03'], bills: [[2026, 9, 900]], ftAuto: false }, 'restored state')
  for (const day of ['2026-09-18', '2026-09-26', '2026-10-04']) {                      // 8 days apart → 3 more backups
    const C = await boot(day); await C.sync(dir); await C.run('_autoBackupRun')   // the cloud button itself makes the backup
  }
  eq(bdir._map.size, 3, 'only the 3 newest automatic backups are kept')
  ok(!bdir._map.has('solar-insight-auto-backup-2026-09-10.ndjson.gz'), 'oldest one removed')
})
test('sync: warns when the script has not run for days, and when a month has only a receipt', async () => {
  const A = await boot('2026-12-04')
  A.run(`readBillFile=async f=>({text:'',method:'test',parsed:{kind:'receipt',y:2026,m:10,cost:500,found:[]}})`)
  const dir = dirOf([H.apiDayFile('2026-09-01'), H.fakeFile('_status.json', JSON.stringify({ time: '2026-11-28 07:00', ok: true, warnings: [] }))])
  dir.put('bills', H.fakeDir('bills', { 'SIGN_1.pdf': H.fakeFile('SIGN_1.pdf', '%PDF-test') }))
  const r = await A.sync(dir)
  ok(r.errs.some(e => /ไม่ได้รันมา 6 วัน/.test(e)), 'stale script warning missing: ' + JSON.stringify(r.errs))
  ok(r.errs.some(e => /ต\.ค\. 69.*ใบเสร็จ/.test(e)), 'receipt-only month notice missing: ' + JSON.stringify(r.errs))
  eq((await A.sync(dir)).errs.filter(e => /ใบเสร็จ/.test(e)).length, 0, 'receipt notice is shown once')
})
test('script: -Plan lists missing days, the newest day, and half-day files', () => {
  if (process.platform !== 'win32') return
  const { spawnSync } = require('child_process'), os = require('os')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'solar-check-')), data = path.join(tmp, 'deye-data')
  fs.mkdirSync(data)
  const day = n => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  const put = (n, savedN) => fs.writeFileSync(path.join(data, `deye_${day(n)}.json`), `{"type":"deye-history","date":"${day(n)}","deviceSn":"T","tz":"Asia/Bangkok","savedAt":"${day(savedN)}T07:00:15","parts":[]}`)
  put(5, 4)          // complete: saved the morning after
  put(4, 4)          // half a day: saved on its own date, and never re-downloaded
  put(3, 2)          // complete
  /* day 2 missing */
  put(1, 1)          // newest file
  fs.writeFileSync(path.join(tmp, 'cfg.json'), JSON.stringify({ dc: 'eu', startDate: day(5), outDir: data }))
  const r = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', PS1, '-Config', path.join(tmp, 'cfg.json'), '-Plan'], { encoding: 'utf8' })
  const got = (r.stdout.match(/^PLAN (\S+)/gm) || []).map(l => l.slice(5))
  const touched = fs.existsSync(path.join(data, '_folder.txt'))
  fs.rmSync(tmp, { recursive: true, force: true })
  ok(!touched, '-Plan must not write _folder.txt (the app reads it as "script last ran")')
  eq(r.status, 0, 'exit code (stderr: ' + r.stderr.slice(0, 300) + ')')
  eq(got, [day(4), day(2), day(1), day(0)], 'days planned')
})
// A tiny stand-in for the DeyeCloud OpenAPI on 127.0.0.1, so the real download loop of deye-sync.ps1 can run offline.
function fakeDeyeCloud(rule) {
  const http = require('http'), log = []
  const srv = http.createServer((req, res) => {
    let body = ''
    req.on('data', d => { body += d })
    req.on('end', () => {
      const b = body ? JSON.parse(body) : {}, p = req.url.split('?')[0]
      let out
      if (p === '/v1.0/account/token') out = { success: true, accessToken: 'test-token' }
      else if (p === '/v1.0/station/listWithDevice') out = { success: true, stationList: [{ regionTimezone: 'Asia/Bangkok', deviceListItems: [{ deviceType: 'INVERTER', deviceSn: 'TEST000001' }] }] }
      else if (p === '/v1.0/device/measurePoints') out = { success: true, measurePoints: Array.from({ length: 25 }, (_, i) => 'DailyEnergy' + String(i + 1).padStart(2, '0')) }
      else if (p === '/v1.0/device/history') {
        log.push({ day: b.startAt, endAt: b.endAt, points: b.measurePoints.length })
        const r = rule(b)
        if (r === 'fail') out = { code: '2101019', msg: 'Service Currently Unavailable', success: false }
        else if (b.measurePoints.length > 5) out = { code: '2101017', msg: 'measurePoints list too long', success: false }
        else out = { code: '1000000', msg: 'success', success: true, dataList: r === 'empty' ? [] : [1, 2, 3].map(i => ({ time: String(1796230000 + i * 180), itemList: b.measurePoints.map(k => ({ key: k, unit: 'kWh', value: '1.00' })) })) }
      } else out = { success: false, msg: 'unknown path ' + p }
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(out))
    })
  })
  return new Promise(resolve => srv.listen(0, '127.0.0.1', () => resolve({ port: srv.address().port, log, close: () => new Promise(r => srv.close(r)) })))
}
function runSyncScript(cfgPath) {
  const { spawn } = require('child_process')
  return new Promise(resolve => {
    const p = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', PS1, '-Config', cfgPath, '-Auto'])
    let out = ''
    p.stdout.on('data', d => { out += d }); p.stderr.on('data', d => { out += d })
    p.on('close', code => resolve({ code, out }))
  })
}
test('script: download loop against a fake DeyeCloud (real PowerShell, no internet)', async () => {
  if (process.platform !== 'win32') return
  const os = require('os')
  const day = n => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  const setup = (cloud, extra = {}) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'solar-check-')), data = path.join(tmp, 'deye-data')
    fs.mkdirSync(data)
    fs.writeFileSync(path.join(tmp, 'cfg.json'), JSON.stringify({ dc: 'eu', apiBase: 'http://127.0.0.1:' + cloud.port, appId: '1', appSecret: 's', login: 'tester', loginType: 'username', passwordSha256: 'x', deviceSn: '', startDate: day(3), outDir: data, gmailUser: '', ...extra }))
    return { tmp, data, cfg: path.join(tmp, 'cfg.json'), status: () => JSON.parse(fs.readFileSync(path.join(data, '_status.json'), 'utf8')) }
  }
  // run 1: a healthy morning with one half-day file, one day DeyeCloud answers incompletely, one day without data
  // (whether DeyeCloud answers the same-day endAt with data or with nothing is not known for sure, so both are run)
  const rule1 = sameDayEmpty => b => (sameDayEmpty && b.endAt === b.startAt) || b.startAt === day(1) ? 'empty' : (b.startAt === day(3) && b.measurePoints.includes('DailyEnergy21') ? 'empty' : 'data')
  let cloud = await fakeDeyeCloud(rule1(false))
  let S = setup(cloud)
  const halfDay = `{"type":"deye-history","date":"${day(3)}","deviceSn":"T","tz":"Asia/Bangkok","savedAt":"${day(3)}T07:00:15","parts":[${Array(5).fill('{"dataList":[{"time":"1"}]}').join(',')}]}`
  fs.writeFileSync(path.join(S.data, `deye_${day(3)}.json`), halfDay)
  let r = await runSyncScript(S.cfg), st = S.status(), files = fs.readdirSync(S.data).filter(f => /^deye_/.test(f)).sort()
  const kept = fs.readFileSync(path.join(S.data, `deye_${day(3)}.json`), 'utf8'), newDay = JSON.parse(fs.readFileSync(path.join(S.data, `deye_${day(2)}.json`), 'utf8'))
  await cloud.close(); fs.rmSync(S.tmp, { recursive: true, force: true })
  eq([r.code, st.ok, st.saved, st.failStreak], [0, true, 2, 0], 'exit code / ok / days saved / fail streak — output:\n' + r.out.slice(-600))
  eq(files, [day(3), day(2), day(0)].map(d => `deye_${d}.json`), 'day files (the day without data gets none)')
  eq(kept, halfDay, 'incomplete re-download must not replace the existing file')
  ok(st.warnings.length === 1 && /incomplete/.test(st.warnings[0]), 'incomplete reply must be reported: ' + JSON.stringify(st.warnings))
  eq(newDay.parts.length, 5, 'all 5 measure-point groups saved for a normal day')
  ok(cloud.log.every(q => q.points <= 5), 'requests must start at 5 points, not at a size DeyeCloud refuses')
  ok(!/TerminatingError|too long/.test(r.out), 'no error lines in the log of a healthy run')
  // same morning, but DeyeCloud answers the same-day endAt with nothing: the script must fall through to endAt = next day
  cloud = await fakeDeyeCloud(rule1(true)); S = setup(cloud)
  r = await runSyncScript(S.cfg); st = S.status(); files = fs.readdirSync(S.data).filter(f => /^deye_/.test(f)).sort()
  await cloud.close(); fs.rmSync(S.tmp, { recursive: true, force: true })
  eq([st.ok, st.saved], [true, 3], 'ok / days saved when only endAt = next day returns data')
  eq(files, [day(3), day(2), day(0)].map(d => `deye_${d}.json`), 'day files with the next-day endAt')
  // run 2: DeyeCloud down on the second scheduled morning in a row
  cloud = await fakeDeyeCloud(() => 'fail')
  S = setup(cloud)
  fs.writeFileSync(path.join(S.data, '_status.json'), JSON.stringify({ time: day(1) + ' 07:00', ok: false, failStreak: 1 }))
  r = await runSyncScript(S.cfg); st = S.status()
  await cloud.close(); fs.rmSync(S.tmp, { recursive: true, force: true })
  eq([r.code, st.ok, st.failStreak], [0, false, 2], 'failed scheduled run: exit code / ok / fail streak')
  ok(/DeyeCloud replied: .*Service Currently Unavailable/.test(r.out), 'the log must show the DeyeCloud error')
})
// ── ⚙ settings window ──
const fillForm = (A, o) => Object.entries(o).forEach(([id, v]) => { const el = A.ctx.document.getElementById(id); if (typeof v === 'boolean') el.checked = v; else el.value = v })
test('settings: every field is saved the moment it changes, and survives reopening', async () => {
  const A = await boot()
  await A.run('openDeyeModal()')
  fillForm(A, { dyDc: 'eu', dyAppId: '2026123', dyAppSecret: 'sec', dyLoginType: 'email', dyLogin: 'me@example.com', dyPassword: 'pw1', dyFirstDate: '2026-04-10', dyMode: 'folder', dyAuto: true })
  await A.run('autoSaveDeyeForm()')                 // what each field's onchange does — no Save button involved
  const saved = await A.json(`settingsGet('deyeCfg')`)
  eq([saved.appId, saved.appSecret, saved.login, saved.firstDate, saved.mode, saved.autoSync], ['2026123', 'sec', 'me@example.com', '2026-04-10', 'folder', true], 'stored values')
  ok(/^[0-9a-f]{64}$/.test(saved.pwHash), 'password stored as a SHA-256 hash')
  await A.run('openDeyeModal()')                    // reopening shows them again; the password box stays empty by design
  const v = id => A.ctx.document.getElementById(id).value
  eq([v('dyAppId'), v('dyLogin'), v('dyPassword')], ['2026123', 'me@example.com', ''], 'form after reopening')
  await A.run('autoSaveDeyeForm()')
  eq((await A.json(`settingsGet('deyeCfg')`)).pwHash, saved.pwHash, 'an empty password box keeps the saved password')
  ok(A.run('deyeSetupState').constructor.name === 'AsyncFunction' && (await A.json('deyeSetupState()')).account === true, 'account step shown as done')
})
test('settings: an existing deye-sync.config.json fills the form (nothing to type)', async () => {
  const A = await boot()
  const cfg = { dc: 'eu', appId: '2026999', appSecret: 's3', deviceSn: '', startDate: '2026-04-10', outDir: 'deye-data', login: 'me@example.com', loginType: 'email', passwordSha256: 'AB'.repeat(32), gmailUser: 'me@example.com', gmailAppPasswordDpapi: 'xxxx' }
  A.ctx.__f = H.fakeFile('deye-sync.config.json', '﻿' + JSON.stringify(cfg))      // PowerShell writes it with a BOM
  await A.run('loadDeyeConfigFile([__f])')
  const s = await A.json(`settingsGet('deyeCfg')`)
  eq([s.appId, s.appSecret, s.login, s.loginType, s.pwHash, s.firstDate], ['2026999', 's3', 'me@example.com', 'email', 'ab'.repeat(32), '2026-04-10'], 'values taken from the file')
  ok(!('gmailAppPasswordDpapi' in s) && !('gmailUser' in s), 'Gmail login must not be copied into the browser')
  ok(A.run('deyeConfigured()'), 'account complete')
  eq(A.ctx.document.getElementById('dyAppId').value, '2026999', 'form shows the loaded value')
  A.ctx.__f = H.fakeFile('other.json', '{"hello":1}')
  await A.run('loadDeyeConfigFile([__f])')
  ok(A.alerts.some(m => /ไม่ใช่ไฟล์ตั้งค่า/.test(m)), 'a wrong file is refused with a clear message')
  eq((await A.json(`settingsGet('deyeCfg')`)).appId, '2026999', 'and changes nothing')
})
test('PR: full battery hides the hour only when nothing is sold or the panels hit the inverter limit', async () => {
  const A = await boot()
  const r = await A.json(`(()=>{
    CFG.strings={aSpec:'5 West',bSpec:'5 West'};CFG.sys.wp=645;CFG.sys.panels=10;CFG.sys.invKw=5
    const mk=(w,g)=>{const rows=[];for(let m=5*60;m<=19*60;m+=5){const hh=String(Math.floor(m/60)).padStart(2,'0'),mm=String(m%60).padStart(2,'0');rows.push({t:'2026-11-01 '+hh+':'+mm+':00',s:String(w),c:'100',b:'0',g:String(g)})}return {rows,cols:{time:'t',solar:'s',soc:'c',batt:'b',grid:'g'}}}
    const irr={90:Array(24).fill(700)}
    const lo=dayPR(mk(3600,-1500),irr),hi=dayPR(mk(4600,-1500),irr),nosell=dayPR(mk(3600,0),irr)
    return {lo:lo&&lo.pr,hi:hi&&hi.pr,ns:nosell&&nosell.pr,loH:lo.hours.map(x=>x.why).join('|'),hiWhy:hi.hours.filter(x=>x.why==='clip').length,hiPr1:lo.hours[5].pr1,hiPr:lo.hours[5].pr}
  })()`)
  ok(r.lo != null && Math.abs(r.lo - 3600 / 4515) < 0.02, 'battery full but selling 1.5 kW at 3.6 kW: the hours count, PR = produced / expected (' + r.lo + ')')
  ok(r.ns == null, 'battery full and not selling (grid 0): the inverter holds the panels down to the load, so the hours are skipped as clipped')
  ok(r.hi == null, 'battery full and panels at the inverter limit (4.6 kW of 5 kW): the hours are skipped as clipped')
  ok(!/clip|dim|cov/.test(r.loH) && r.loH.split('|').length === 13, 'hourly PR (daily tab chart): 13 hours 06-18, none skipped in the 3.6 kW case')
  ok(r.hiWhy >= 5, 'hourly PR marks the clipped hours so the chart shows a gap, not a low point')
  ok(Math.abs(r.hiPr - 3600 / 4515) < 0.02, 'hourly PR of one hour = produced / expected (' + r.hiPr + ')')
})
test('settings: choosing the app folder instead of deye-data still connects the right folder', async () => {
  const A = await boot()
  const data = dirOf([H.apiDayFile('2026-09-01')])
  A.ctx.__parent = H.fakeDir('Solar-Insight', { 'solar-insight.html': H.fakeFile('solar-insight.html', 'x'), 'deye-data': data })
  A.ctx.__data = data
  eq(await A.run('resolveDataFolder(__parent).then(h=>h.name)'), 'deye-data', 'parent folder → its deye-data sub-folder')
  eq(await A.run('resolveDataFolder(__data).then(h=>h.name)'), 'deye-data', 'the data folder itself is kept')
  A.ctx.__other = H.fakeDir('Documents', { 'notes.txt': H.fakeFile('notes.txt', 'x') })
  eq(await A.run('resolveDataFolder(__other).then(h=>h.name)'), 'Documents', 'an unrelated folder is left alone')
})
test('settings: the status line says plainly whether anything is left to do', async () => {
  const A = await boot('2026-12-04')
  let s = await A.json('deyeSetupState()')
  eq([s.ready, s.folder, s.account], [false, null, false], 'fresh app: not ready')
  const dir = dirOf([H.apiDayFile('2026-09-01'), H.fakeFile('_folder.txt', ['D:/x/deye-data', '2026-12-04 07:00', ''].join('\r\n'))])
  await A.sync(dir)
  await A.run(`settingsPut('syncFolder',{name:'deye-data'})`)
  s = await A.json('deyeSetupState()')
  eq([s.ready, s.folder, s.scriptLastRun, s.scriptStaleDays], [true, 'deye-data', '2026-12-04 07:00', 0], 'connected folder: ready, script ran today')
  ok(s.lastImport && s.lastImport.cnt === 1, 'last import remembered: ' + JSON.stringify(s.lastImport))
  await A.run('openDeyeModal()')
  const box = A.ctx.document.getElementById('dyStatusBox').innerHTML
  ok(/พร้อมใช้งาน/.test(box) && /ไม่ต้องตั้งค่า/.test(box), 'status box must say ready: ' + box.slice(0, 120))
})
// ── MEA bill for customers who also sell to the grid (layout since the user's Oct 2026 bill) ──
const meaNetBill = o => [
  'การไฟฟ้านครหลวง เขตตัวอย่าง ใบแจ้งเลขที่ 12345678901',
  'วันที่จัดทำใบแจ้ง 14/' + o.mm + '/2569',
  'ผู้ใช้ไฟฟ้า นายทดสอบ ระบบ',
  'สถานที่ใช้ไฟฟ้า 1/1 ซ . ตัวอย่าง ถ . ตัวอย่าง แขวงตัวอย่าง เขตตัวอย่าง กรุงเทพมหานคร',
  'บัญชีแสดงสัญญา รหัสเครื่องวัดฯ วันที่จดเลขอ่าน 15/' + o.mm + '/69 ประเภทอัตรา 1.3.2 ประจำเดือน ' + o.mm + '/69',
  '123456789 11223344 เลขอ่านครั้งก่อน เลขอ่านครั้งหลัง ตัวคูณ จำนวนหน่วย',
  'รายการซื้อไฟฟ้าจาก กฟน .',
  o.buy,
  '( หน่วยเข้า )',
  'รายการขายไฟฟ้าให้ กฟน .',
  o.sell,
  '( หน่วยออก )',
  'รายการซื้อไฟฟ้าจาก กฟน . ( หน่วยเข้า ) รายการขายไฟฟ้าให้ กฟน . ( หน่วยออก )',
  'ประวัติการซื้อไฟฟ้า ประวัติการขายไฟฟ้า',
  'วันที่จดเลขอ่าน วันที่จดเลขอ่าน',
  '15/07/69 15/08/69 15/09/69 15/07/69 15/08/69 15/09/69',
  'Meter Reading Date Meter Reading Date',
  'จำนวนหน่วย จำนวนหน่วย',
  '174 188 197 0 0 0',
  'kWh kWh',
  'รายการ จำนวนเงิน ( บาท ) รายการ จำนวนเงิน ( บาท )',
  'Description Amount (Baht) Description Amount (Baht)',
  ...o.money,
  'รายการหักกลบลบหนี้ ค่าซื้อ / ค่าขายไฟฟ้า',
  'ยอดรวมค่าซื้อไฟฟ้าจาก กฟน . ยอดรวมค่าขายไฟฟ้าให้ กฟน . ผู้ใช้ไฟฟ้าชำระค่าไฟฟ้าให้ กฟน . กฟน . จ่ายค่าไฟฟ้าให้ผู้ใช้ไฟฟ้า',
  '( บาท ) ( บาท ) ( บาท ) ( บาท )',
  o.net,
  'หมายเหตุ',
  '1. กรณีผู้ใช้ไฟฟ้าชำระค่าไฟฟ้าให้ กฟน . ผู้ใช้ไฟฟ้าสามารถชำระเงินให้ กฟน . ได้ ผ่านทุกช่องทางการชำระเงินได้ภายในวันที่ 30/11/69',
  'หรือสอบถามกรณีไม่ได้รับหนังสือรับรองการหักภาษี ณ ที่จ่าย แผนกบริหารทั่วไป',
  'แผนกประมวลผลข้อมูลและจัดเตรียมใบเสร็จรับเงิน',       // this department name is why the app used to call the bill a receipt
  'โทร . 0-2792-3208',
].join('\n')
// 40 on-peak + 150 off-peak kWh: 40×5.7982 + 150×2.6369 = 627.46 · Ft 190×0.1623 = 30.84 · +24.62 = 682.92 · VAT 47.80 → 730.72
const NET_BILL_NO_SALE = meaNetBill({ mm: '10', buy: '815 0 - On : 40 / Off : 150', sell: '0 0 - 0', net: '730.72 0.00 730.72 -', money: [
  'ค่าพลังงานไฟฟ้า 627.46 ค่าพลังงานไฟฟ้า (2.2000 บาท / หน่วย ) 0.00', 'ค่าบริการ 24.62', 'ค่าไฟฟ้าผันแปร (Ft) 0.1623 บาท / หน่วย 30.84',
  'รวมค่าไฟฟ้าก่อนภาษีมูลค่าเพิ่ม 682.92 รวมค่าไฟฟ้าก่อนภาษี 0.00', 'ภาษีมูลค่าเพิ่ม 7% 47.80', 'รวมค่าไฟฟ้าเดือนปัจจุบัน 730.72',
  'ยอดรวมค่าซื้อไฟฟ้าจาก กฟน . 730.72 ยอดรวมค่าขายไฟฟ้าให้ กฟน . 0.00'] })
// 20 + 180 kWh bought (693.03), 60 kWh sold at 2.20 = 132.00 less 1% withholding 1.32, and last month's bill still unpaid
const NET_BILL_WITH_SALE = meaNetBill({ mm: '11', buy: '0 200 - On : 20 / Off : 180', sell: '0 60 - 60', net: '1,423.75 130.68 562.35 -', money: [
  'ค่าพลังงานไฟฟ้า 590.61 ค่าพลังงานไฟฟ้า (2.2000 บาท / หน่วย ) 132.00', 'ค่าบริการ 24.62', 'ค่าไฟฟ้าผันแปร (Ft) 0.1623 บาท / หน่วย 32.46',
  'รวมค่าไฟฟ้าก่อนภาษีมูลค่าเพิ่ม 647.69 รวมค่าไฟฟ้าก่อนภาษี 132.00', 'ภาษีมูลค่าเพิ่ม 7% 45.34 หักภาษี ณ ที่จ่าย 1% - 1.32', 'รวมค่าไฟฟ้าเดือนปัจจุบัน 693.03',
  'ค่าไฟฟ้าค้างชำระเดือนก่อน 1 ฉบับ 730.72', 'ยอดรวมค่าซื้อไฟฟ้าจาก กฟน . 1,423.75 ยอดรวมค่าขายไฟฟ้าให้ กฟน . 130.68'] })
// withholding-tax certificate that comes with a sale: pdf.js drops some vowels, exactly like this
const WHT_CERT = ['ฉบับที่ 1 ( สำ \u0001 หรับผู้ถูกหักภ \u0001 ษี ณ ที่จ่ \u0001 ย ใช้แนบพร้อมกับแบบแสดงร \u0001 ยก \u0001 รภ \u0001 ษี )',
  '(1) ภ . ง . ด . 1 ก . (2) ภ . ง . ด .1 ก . พิเศษ (3) ภ . ง . ด . 2 X (4) ภ . ง . ด . 3', 'ค่ \u0001 ซื้อ 16 พ . ย . 2569 132 00 1 32',
  'ฝ่ \u0001 ฝืนไม่ปฏิบัติต \u0001 มม \u0001 ตร \u0001 50 ทวิ แห่งประมวล'].join('\n')
const parseBill = async txt => { const A = await boot(); A.ctx.__txt = txt; return JSON.parse(A.run('JSON.stringify(parseBillText(__txt))')) }
test('bill reader: MEA buy/sell layout is read as a bill, not skipped as a receipt', async () => {
  const p = await parseBill(NET_BILL_NO_SALE)
  ok(!p.kind || !/receipt/.test(p.kind), 'must not be classed as a receipt (kind=' + p.kind + ')')
  eq([p.y, p.m, p.onPeakKwh, p.offPeakKwh, p.ft, p.cost], [2026, 10, 40, 150, 0.1623, 730.72], 'month / on-peak / off-peak / Ft / amount')
  eq([p.invoiceNo, p.sellKwh, p.sellAmt], ['12345678901', 0, 0], 'invoice number / sold kWh / sold baht')
  ok(p.found.length >= 4, 'enough fields found from the PDF text so no OCR is needed: ' + p.found)
})
test('bill reader: with a sale and an unpaid previous bill, the amount is this month\'s purchase only', async () => {
  const p = await parseBill(NET_BILL_WITH_SALE)
  eq([p.y, p.m, p.onPeakKwh, p.offPeakKwh, p.ft], [2026, 11, 20, 180, 0.1623], 'month / on-peak / off-peak / Ft')
  eq(p.cost, 693.03, 'amount = "รวมค่าไฟฟ้าเดือนปัจจุบัน", not the total with arrears (1,423.75) or the netted payment (562.35)')
  eq([p.sellKwh, p.sellAmt, p.sellWht], [60, 132, 1.32], 'sold kWh / baht before tax / withholding tax')
})
test('bill reader: a withholding-tax certificate is not a bill', async () => {
  const p = await parseBill(WHT_CERT)
  eq(p.kind, 'receipt-other', 'kind'); ok(p.cost == null && p.y == null, 'no bill fields taken from it')
})
test('bill reader: a buy/sell bill from the folder is queued for review and keeps the sale figures when saved', async () => {
  const A = await boot('2026-12-04')
  A.ctx.__nb = NET_BILL_WITH_SALE
  A.run(String.raw`readBillFile=async f=>({text:__nb,method:'PDF text',parsed:parseBillText(__nb)});fileToDataUrl=async()=>'data:application/pdf;base64,AAAA'`)
  const dir = dirOf([H.apiDayFile('2026-11-01')])
  dir.put('bills', H.fakeDir('bills', { 'SIGN_1.pdf': H.fakeFile('SIGN_1.pdf', '%PDF-test') }))
  const r = await A.sync(dir)
  eq([r.queued, r.skipped], [1, 0], 'queued / skipped')
  await A.run(String.raw`(async()=>{billReviewCur=billReviewCur||billReviewQueue.shift();const p=billReviewCur.parsed,set=(id,v)=>{document.getElementById(id).value=v==null?'':String(v)}
    set('brYM',p.y+'-'+pad2(p.m));set('brOn',p.onPeakKwh);set('brOff',p.offPeakKwh);set('brFt',p.ft);set('brC',p.cost)
    getBillType=()=>'tou';await confirmBillReview()})()`)
  const b = (await A.json('actualBills')).find(x => x.y === 2026 && x.m === 11)
  ok(b, 'bill saved'); eq([+b.cost, b.onPeakKwh, b.offPeakKwh, b.sellKwh, b.sellAmt, b.sellWht], [693.03, 20, 180, 60, 132, 1.32], 'saved bill')
})
// ── real sale income (bills of customers who sell to the grid) ──
test('sale income: daily rate counts from the first cycle that really sold, net of withholding tax', async () => {
  const A = await boot('2026-12-20')
  A.put('__b', [
    { y: 2026, m: 9, cost: 700 },                                              // ordinary bill before registering to sell
    { y: 2026, m: 10, cost: 800, sellKwh: 0, sellAmt: 0 },                     // registered, nothing sold yet → not counted
    { y: 2026, m: 11, cost: 750, sellKwh: 60, sellAmt: 132, sellWht: 1.32 },   // first real sale (15 Oct–14 Nov = 31 days)
    { y: 2026, m: 12, cost: 760, sellKwh: 0, sellAmt: 0 },                     // a later month with no sale still counts (15 Nov–14 Dec = 30 days)
  ])
  A.run('actualBills=__b')
  const r = JSON.parse(A.run('JSON.stringify(realSellRate())'))
  eq([r.cycles, r.days, r.kwh], [2, 61, 60], 'cycles / days / kWh used')
  near(r.baht, 130.68, 1e-9, 'baht received (132.00 − 1.32)'); near(r.perDay, 130.68 / 61, 1e-9, 'baht per day')
  A.put('__b', [{ y: 2026, m: 9, cost: 700 }]); A.run('actualBills=__b')
  eq(JSON.parse(A.run('JSON.stringify(realSellRate())')).perDay, 0, 'no buy/sell bill → no sale income')
})
test('sale income: ROI saving per day = no-solar cost − actual cost + real sale income', async () => {
  const roi = async bill => {
    const A = await boot('2026-09-20')
    await A.sync(dirOf(cycleFiles()))
    A.put('__b', [bill]); await A.run('(async()=>{actualBills=__b;await refresh();calcROI()})()')
    const t = id => parseFloat(A.ctx.document.getElementById(id).textContent.replace(/[^\d.-]/g, ''))
    return { perDay: t('roiPerDay'), base: t('roiBaseDay'), actual: t('roiActualDay'), formula: A.ctx.document.getElementById('roiFormulaDay').textContent }
  }
  const plain = await roi({ y: 2026, m: 9, cost: 900, onPeakKwh: 30, offPeakKwh: 55, ft: 0.1 })
  near(plain.perDay, plain.base - plain.actual, 0.011, 'without a sale the formula is unchanged')
  const sold = await roi({ y: 2026, m: 9, cost: 900, onPeakKwh: 30, offPeakKwh: 55, ft: 0.1, sellKwh: 230, sellAmt: 500, sellWht: 5 })
  eq([sold.base, sold.actual], [plain.base, plain.actual], 'the sale does not touch the cost side')
  near(sold.perDay, plain.perDay + 495 / 31, 0.011, 'saving per day rises by the sale income per day (495 / 31 days)')
  ok(/ขายไฟ/.test(sold.formula), 'the formula line must show the sale term: ' + sold.formula)
})
test('sale income: the monthly e-mail adds it to "saved"', async () => {
  const saved = async extra => {
    const A = await boot('2026-09-20')
    await A.sync(dirOf(cycleFiles()))
    A.put('__b', [{ y: 2026, m: 9, cost: 900, onPeakKwh: 30, offPeakKwh: 55, ft: 0.1, ...extra }])
    const title = await A.run('(async()=>{actualBills=__b;await refresh();return buildMonthlySummary(2026,9).title})()')
    const html = await A.run('buildMonthlySummary(2026,9).html')
    return { n: parseFloat((title.match(/ประหยัด\s*฿([\d,.]+)/) || [])[1].replace(/,/g, '')), html }
  }
  const a = await saved({}), b = await saved({ sellKwh: 230, sellAmt: 500, sellWht: 5 })
  near(b.n - a.n, 495, 1.01, 'saved amount rises by the sale income')
  ok(/ขายไฟให้ กฟน/.test(b.html) && !/ขายไฟให้ กฟน/.test(a.html), 'the e-mail says so only when something was sold')
})
test('e-mail: the ROI card gives the years to pay back since the start - the same figures as the ROI card in the app', async () => {
  const A = await boot('2026-09-20')
  await A.sync(dirOf(cycleFiles()))
  A.put('__b', [{ y: 2026, m: 9, cost: 900, onPeakKwh: 30, offPeakKwh: 55, ft: 0.1 }])
  const r = await A.json(`(async()=>{actualBills=__b;await refresh()
    for(const [id,v] of [['roiCost',152350],['roiInflation',2.89],['roiEscalation',0],['roiDegradation',0.4]])document.getElementById(id).value=v
    calcROI();return {nom:document.getElementById('roiNominalPayback').textContent,disc:document.getElementById('roiDiscountPayback').textContent,html:buildMonthlySummary(2026,9).html}})()`)
  ok(r.nom !== '—' && r.disc !== '—', 'the ROI card itself must have a payback to compare with: ' + r.nom + ' / ' + r.disc)
  ok(r.html.includes('คุ้มทุน') && r.html.includes('นับจากวันเริ่มใช้ Solar'), 'the e-mail says it counts from the start of Solar')
  ok(r.html.includes('<b>' + r.nom + '</b>'), 'payback without discount in the e-mail must equal the ROI card: ' + r.nom)
  ok(r.html.includes('<b>' + r.disc + '</b>'), 'discounted payback in the e-mail must equal the ROI card: ' + r.disc)
  ok(/ประมาณการ/.test(r.html), 'the figure is labelled as an estimate')
  const none = await A.json(`(async()=>{document.getElementById('roiCost').value=0;return buildMonthlySummary(2026,9).html.includes('นับจากวันเริ่มใช้ Solar')})()`)
  eq(none, false, 'no investment cost entered = no payback sentence')
})
test('e-mail: the observations say whether the system ran normally, give the temperatures, and carry no advice', async () => {
  const A = await boot('2026-09-20')
  await A.sync(dirOf(cycleFiles({ partial: '2026-09-05' })))
  A.put('__b', [{ y: 2026, m: 9, cost: 900, onPeakKwh: 30, offPeakKwh: 55, ft: 0.1 }])
  const html = await A.run('(async()=>{actualBills=__b;await refresh();return buildMonthlySummary(2026,9).html})()')
  ok(/ระบบทำงานปกติ/.test(html), 'a clean cycle says the system ran normally')
  ok(/อุณหภูมิสูงสุด/.test(html) && /แบตเตอรี่ <b>33.0°C/.test(html), 'highest temperatures of the cycle are listed (battery 33 in the test data)')
  ok(/ไม่เต็มวัน 1 วัน/.test(html), 'the half day is reported as missing data, not as a fault')
  for (const advice of ['ย้ายโหลดหนัก', 'ตั้ง inverter', 'ลองตรวจ']) ok(!html.includes(advice), 'advice text must be gone: ' + advice)
  const bad = await A.run(`(async()=>{const ds=cycleDaysOf(2026,9).filter(d=>!isPartialDay(d.date));ds[2].s.dcT.max=65;ds[2].s.acV={min:190,max:230};ds[3].s.dcT.max=66;return buildMonthlySummary(2026,9).html})()`)
  ok(/พบความผิดปกติ/.test(bad) && !/ระบบทำงานปกติ/.test(bad), 'faults are reported instead of "normal"')
  ok(bad.includes('AC Voltage ผิดปกติ') && /อุณหภูมิ Inverter สูง[^<]{0,12}2 วัน/.test(bad), 'each kind of fault is named with how many days: ' + bad.replace(/<[^>]+>/g, ' ').match(/พบความผิดปกติ[^·]{0,200}/))
  ok(/DC <b>66.0°C/.test(bad), 'the highest temperature of the cycle is the one shown')
})
test('backup: restoring an older backup keeps bills entered after it', async () => {
  const A = await boot('2026-11-20')
  await A.sync(dirOf([H.apiDayFile('2026-09-01')]))
  A.put('__b', [{ y: 2026, m: 9, cost: 900 }])
  await A.run(`(async()=>{actualBills=__b;await settingsPut('actualBills',actualBills)})()`)
  const blob = await A.run('buildFullBackup().then(r=>r.blob)')
  const file = H.fakeFile('old.ndjson.gz', Buffer.from(await blob.arrayBuffer()))
  A.put('__b', [{ y: 2026, m: 10, cost: 700 }, { y: 2026, m: 9, cost: 901 }])
  await A.run(`(async()=>{actualBills=__b;await settingsPut('actualBills',actualBills)})()`)
  A.ctx.__f = file
  await A.run('importSettingsBackup([__f])')
  eq(await A.json('actualBills.map(b=>[b.y,b.m,+b.cost])'), [[2026, 10, 700], [2026, 9, 900]], 'October kept, September taken from the backup')
})
// ── period totals: one function adds days up, and every tab shows the same sums ──
// 31 days = bill cycle 15 Aug–14 Sep 2026, each day buying a different amount so a skipped or doubled day shows
const mixedCycle = () => datesFrom('2026-08-15', 31).map((d, i) => H.apiDayFile(d, { scale: 1 + (i % 5) * 0.3 }))
// three bill cycles of data: 15 Aug–14 Sep, 15 Sep–14 Oct, 15 Oct–14 Nov
const threeCycles = () => datesFrom('2026-08-15', 92).map((d, i) => H.apiDayFile(d, { scale: 1 + (i % 5) * 0.3 }))
const SUM_KEYS = ['solar', 'load', 'imp', 'exp', 'onPeakImp', 'offPeakImp', 'costOn', 'costOff', 'costTotal', 'pv1', 'pv2', 'clipKwh']
test('totals: aggregateDays adds a period exactly like adding its days by hand', async () => {
  const A = await boot('2026-09-20')
  await A.sync(dirOf(mixedCycle()))
  const r = await A.json(`(async()=>{await refresh();const ds=allDaysSummary
    return {s:ds.map(d=>d.s),all:aggregateDays(ds),dup:aggregateDays(ds.map((d,i)=>({date:d.date,s:{...d.s,_mergedDup:i===3}})))}})()`)
  eq(r.s.length, 31, 'days loaded')
  const add = (k, skip = -1) => r.s.reduce((a, s, i) => a + (i === skip ? 0 : s[k] || 0), 0)
  for (const k of SUM_KEYS) near(r.all[k], add(k), 1e-9, 'sum of ' + k)
  ok(add('imp') > 60 && add('costTotal') > 100, 'oracle sanity: the days really carry energy and cost')
  eq(r.all.days, 31, 'day count')
  near(r.all.self, (add('load') - add('imp')) / add('load') * 100, 1e-9, 'self-sufficiency is energy-weighted, not an average of daily %')
  // a day already merged into its neighbour (power cut split over two dates) is shown but must not be added twice
  for (const k of SUM_KEYS) near(r.dup[k], add(k, 3), 1e-9, 'merged day left out of ' + k)
  eq(r.dup.days, 31, 'a merged day still counts as a day of data')
})
test('totals: average battery-empty time of a period ignores incomplete days and handles times after midnight', async () => {
  const A = await boot()
  const r = await A.json(`(()=>{INCOMPLETE_DAYS.add('2026-09-03')
    const a=aggregateDays([{date:'2026-09-01',s:{socEmptyT:'23:30'}},{date:'2026-09-02',s:{socEmptyT:'00:30'}},{date:'2026-09-03',s:{socEmptyT:'18:00'}},{date:'2026-09-04',s:{}}])
    return {t:a.socEmptyT,v:a.socEmptyV,dates:a.emptyDates,none:aggregateDays([{date:'2026-09-04',s:{}}]).socEmptyT}})()`)
  eq([r.t, r.v, r.dates], ['00:00', 24, ['2026-09-01', '2026-09-02']], 'mean of 23:30 and 00:30 (next morning) is midnight')
  eq(r.none, null, 'no empty time when the battery never ran out')
})
test('totals: week, bill-cycle, year, all-time, analysis and e-mail all show the sums of the same days', async () => {
  const A = await boot('2026-09-20')
  await A.sync(dirOf(mixedCycle()))
  A.put('__b', [{ y: 2026, m: 9, cost: 900, onPeakKwh: 30, offPeakKwh: 55, ft: 0.1 }])
  const days = await A.json(`(async()=>{actualBills=__b;await refresh();return allDaysSummary.map(d=>({date:d.date,solar:d.s.solar,load:d.s.load,imp:d.s.meterKwh,cost:d.s.costTotal}))})()`)   // imp = kWh bought as the cards show it (the cycle has a bill, so the bill kWh shared over its days)
  const add = (list, k) => list.reduce((a, d) => a + d[k], 0)
  // what a card shows: {label, big number, baht}
  const cards = id => [...A.ctx.document.getElementById(id).innerHTML.matchAll(/card-lbl"[^>]*>([^<]*)<\/div>(?:<div><span class="card-val"[^>]*>([^<]*)<\/span>)?(?:(?:(?!card-lbl).)*?card-price"[^>]*>฿([\d.]+))?/gs)].map(m => ({ lbl: m[1], val: m[2], baht: m[3] }))
  const card = (id, word) => { const c = cards(id).find(c => c.lbl.includes(word)); ok(c, `card "${word}" not found in #${id}`); return c }
  const expectTab = (id, list, name, buyWord = 'รวมซื้อ') => {
    eq(card(id, 'ผลิต').val, add(list, 'solar').toFixed(1), name + ': solar kWh')
    eq(card(id, 'ใช้').val, add(list, 'load').toFixed(1), name + ': load kWh')
    eq(card(id, buyWord).baht, add(list, 'cost').toFixed(2), name + ': baht bought')
    if (buyWord === 'รวมซื้อ') eq(card(id, buyWord).val, add(list, 'imp').toFixed(1), name + ': kWh bought')
  }
  await A.run(`renderWeek('2026-08-31')`)
  expectTab('wCards', days.filter(d => d.date >= '2026-08-31' && d.date <= '2026-09-06'), 'week tab')
  await A.run(`(async()=>{curMonthKey=billPeriodKey('2026-09-01');await renderMonth()})()`)
  expectTab('mCards', days, 'bill-cycle tab')
  await A.run(`(async()=>{curYear=2026;await renderYear()})()`)
  expectTab('yCards', days, 'year tab')
  await A.run('renderAllTime()')
  expectTab('tCards', days, 'all-time tab', 'ค่าไฟรวม')
  near(add(days, 'cost'), 900, 0.01, 'the cycle has a bill, so its days add up to the bill')
  const p = await A.json(`summarizePeriod(allDaysSummary)`)
  near(p.totalCost, add(days, 'cost'), 1e-9, 'analysis: cost'); near(p.totalSolar, add(days, 'solar'), 1e-9, 'analysis: solar'); near(p.totalLoad, add(days, 'load'), 1e-9, 'analysis: load')
  const html = await A.run('buildMonthlySummary(2026,9).html')
  ok(html.includes(`Solar ${add(days, 'solar').toFixed(0)} kWh`), 'e-mail: solar kWh of the cycle')
  ok(html.includes(`ไฟที่บ้านใช้ ${add(days, 'load').toFixed(0)} kWh`), 'e-mail: load kWh of the cycle')
})
// ── "sell" card: the real sale from the bill replaces the "(if)" estimate ──
// 31 days of bill cycle 15 Aug–14 Sep 2026 plus 6 days of the next cycle (no bill yet).
// Export differs by day and the first 10 days export nothing (selling began in the middle of the cycle).
const sellDays = () => datesFrom('2026-08-15', 37).map((d, i) => H.apiDayFile(d, { feedIn: i < 10 ? 0 : 1 + (i % 3) }))
const SALE_BILL = { y: 2026, m: 9, cost: 900, onPeakKwh: 30, offPeakKwh: 55, ft: 0.1, sellKwh: 60, sellAmt: 132, sellWht: 1.32 }   // received 132.00 − 1.32 = 130.68
// what the cards of a tab show: [{label, big number, baht}]
const cardsOf = (A, id) => [...A.ctx.document.getElementById(id).innerHTML.matchAll(/card-lbl"[^>]*>([^<]*)<\/div>(?:<div><span class="card-val"[^>]*>([^<]*)<\/span>)?(?:(?:(?!card-lbl).)*?card-price"[^>]*>฿([\d.]+))?/gs)].map(m => ({ lbl: m[1], val: m[2], baht: m[3] }))
const sellCardOf = (A, id) => { const c = cardsOf(A, id).find(c => c.lbl.includes('ขายไฟ')); ok(c, `sell card not found in #${id}`); return c }
const dayText = (A, id) => { const el = A.ctx.document.getElementById(id); return String(el.innerHTML || el.textContent) }
async function sellApp(bills) {
  const A = await boot('2026-09-21')
  await A.sync(dirOf(sellDays()))
  A.put('__b', bills)
  const days = await A.json(`(async()=>{actualBills=__b;await refresh();return allDaysSummary.map(d=>({date:d.date,exp:d.s.exp,clip:d.s.clipKwh||0}))})()`)
  const cyc = days.filter(d => d.date <= '2026-09-14'), expSum = cyc.reduce((a, d) => a + d.exp, 0)
  ok(days.length === 37 && cyc.length === 31 && cyc.slice(0, 10).every(d => d.exp === 0) && expSum > 50, 'oracle sanity: 31 cycle days, none exported in the first 10, the rest did')
  // the test's own split of a bill over its days: in proportion to what the inverter exported that day
  const share = (list, total) => list.reduce((a, d) => a + total * d.exp / expSum, 0)
  const ifKwh = list => list.reduce((a, d) => a + d.exp + d.clip, 0)
  return { A, days, cyc, share, ifKwh }
}
test('sell card: a cycle with a buy/sell bill shows the bill, split over days by what each day exported', async () => {
  const { A, cyc, share } = await sellApp([SALE_BILL])
  await A.run(`(async()=>{curMonthKey=billPeriodKey('2026-09-01');await renderMonth()})()`)
  const m = sellCardOf(A, 'mCards')
  eq([m.val, m.baht], ['60.0', '130.68'], 'bill-cycle tab: kWh sold and baht received, straight from the bill')
  ok(m.lbl.includes('บิลจริง') && !m.lbl.includes('if'), 'bill-cycle tab label says it is the real bill: ' + m.lbl)
  const wk = cyc.filter(d => d.date >= '2026-08-31' && d.date <= '2026-09-06')
  await A.run(`renderWeek('2026-08-31')`)
  const w = sellCardOf(A, 'wCards')
  eq([w.val, w.baht], [share(wk, 60).toFixed(1), share(wk, 130.68).toFixed(2)], 'week tab: the share of the bill that belongs to these 7 days')
  ok(w.lbl.includes('บิลจริง') && !w.lbl.includes('if'), 'week tab label: ' + w.lbl)
  const late = cyc[20]
  await A.run(`renderDay(${JSON.stringify(late.date)})`)
  eq([dayText(A, 'cSellKwh'), dayText(A, 'cSellCost')], [share([late], 60).toFixed(1), share([late], 130.68).toFixed(2)], 'day tab: that day\'s share')
  ok(dayText(A, 'cSellLbl').includes('บิลจริง'), 'day tab label: ' + dayText(A, 'cSellLbl'))
  await A.run(`renderDay('2026-08-16')`)
  eq([dayText(A, 'cSellKwh'), dayText(A, 'cSellCost')], ['0.0', '0.00'], 'a day before selling began (nothing exported) gets nothing from the bill')
})
test('sell card: after selling began, a cycle without a bill is estimated from the inverter export and the latest sale bill', async () => {
  const { A, days, cyc, share, ifKwh } = await sellApp([SALE_BILL])
  const open = days.filter(d => d.date > '2026-09-14'), expOf = l => l.reduce((a, d) => a + d.exp, 0)
  // the bill said 60 kWh were sold while the inverter exported expOf(cyc): the same proportion is applied to the days without a bill,
  // and each estimated kWh is worth what a billed kWh paid (130.68 / 60)
  const est = l => expOf(l) * 60 / expOf(cyc), paid = 130.68 / 60
  ok(expOf(open) > 10 && Math.abs(60 / expOf(cyc) - 1) > 0.2, 'oracle sanity: unbilled days exported, and meter and inverter differ clearly')
  const both = (kwh, baht) => [kwh.toFixed(1), baht.toFixed(2)]
  await A.run(`(async()=>{curMonthKey=billPeriodKey('2026-09-16');await renderMonth()})()`)
  let c = sellCardOf(A, 'mCards')
  eq([c.val, c.baht], both(est(open), est(open) * paid), 'cycle without a bill: inverter export × the proportion of the latest bill')
  ok(c.lbl.includes('ประมาณ') && !c.lbl.includes('if') && !c.lbl.includes('บิลจริง'), 'cycle without a bill is labelled as an estimate: ' + c.lbl)
  // week Mon 14 Sep – Sun 20 Sep: one billed day + six estimated days
  await A.run(`renderWeek('2026-09-14')`)
  c = sellCardOf(A, 'wCards')
  const last = cyc.slice(-1)
  eq([c.val, c.baht], both(share(last, 60) + est(open), share(last, 130.68) + est(open) * paid), 'week across the cycle boundary: bill share of 14 Sep + estimate of 15–20 Sep')
  ok(c.lbl.includes('บิลจริง + ประมาณ'), 'mixed week label: ' + c.lbl)
  for (const [id, code, name] of [['yCards', '(async()=>{curYear=2026;await renderYear()})()', 'year tab'], ['tCards', 'renderAllTime()', 'all-time tab']]) {
    await A.run(code); c = sellCardOf(A, id)
    eq([c.val, c.baht], both(60 + est(open), 130.68 + est(open) * paid), name + ': the whole bill + estimate of the unbilled days')
    ok(c.lbl.includes('บิลจริง + ประมาณ'), name + ' label: ' + c.lbl)
  }
  // day tab: the label follows the day being shown
  await A.run(`renderDay('2026-09-10')`); ok(dayText(A, 'cSellLbl').includes('บิลจริง'), 'billed day label')
  await A.run(`renderDay('2026-09-16')`); ok(dayText(A, 'cSellLbl').includes('ขายไฟ (ประมาณ)'), 'on an unbilled day the label changes to the estimate: ' + dayText(A, 'cSellLbl'))
  const d16 = days.find(d => d.date === '2026-09-16')
  eq([dayText(A, 'cSellKwh'), dayText(A, 'cSellCost')], both(est([d16]), est([d16]) * paid), 'unbilled day: estimate')
  ok(ifKwh(open) > est(open), 'the estimate no longer adds clipping that was never sold')
})
test('sell card: which bills count as a real sale', async () => {
  const monthCard = async bills => {
    const { A, cyc, ifKwh } = await sellApp(bills)
    await A.run(`(async()=>{curMonthKey=billPeriodKey('2026-09-01');await renderMonth()})()`)
    return { ...sellCardOf(A, 'mCards'), est: ifKwh(cyc).toFixed(1) }
  }
  const plain = { y: 2026, m: 9, cost: 900, onPeakKwh: 30, offPeakKwh: 55, ft: 0.1 }
  let c = await monthCard([plain])
  ok(c.lbl.includes('ขายไฟ(if)') && c.val === c.est, `ordinary bill → estimate (${c.lbl} ${c.val}, expected ${c.est})`)
  c = await monthCard([{ ...plain, sellKwh: 0, sellAmt: 0 }])
  ok(c.lbl.includes('ขายไฟ(if)') && c.val === c.est, `registered to sell but nothing sold yet → still the estimate (${c.lbl} ${c.val})`)
  c = await monthCard([{ y: 2026, m: 8, cost: 800, sellKwh: 50, sellAmt: 110, sellWht: 1.1 }, { ...plain, sellKwh: 0, sellAmt: 0 }])
  eq([c.val, c.baht], ['0.0', '0.00'], 'after the first real sale, a cycle whose bill says 0 sold shows the real 0'); ok(c.lbl.includes('บิลจริง'), 'and is labelled as the bill: ' + c.lbl)
})
test('sell card: a year holding days before selling began, a billed cycle and an unbilled cycle shows all three', async () => {
  // three cycles of data; only the middle one (15 Sep–14 Oct) has a sale bill
  const A = await boot('2026-11-20')
  await A.sync(dirOf(threeCycles()))
  A.put('__b', [{ y: 2026, m: 10, cost: 800, sellKwh: 40, sellAmt: 88, sellWht: 0.88 }])   // received 87.12
  const days = await A.json(`(async()=>{actualBills=__b;await refresh();return allDaysSummary.map(d=>({date:d.date,exp:d.s.exp,clip:d.s.clipKwh||0}))})()`)
  const c1 = days.filter(d => d.date <= '2026-09-14'), c2 = days.filter(d => d.date >= '2026-09-15' && d.date <= '2026-10-14'), c3 = days.filter(d => d.date >= '2026-10-15')
  const exp = l => l.reduce((a, d) => a + d.exp, 0), ifKwh = l => l.reduce((a, d) => a + d.exp + d.clip, 0), price = await A.json('getP().sell')
  ok(exp(c1) > 50 && exp(c2) > 50 && exp(c3) > 50, 'oracle sanity: every cycle exported')
  const est = exp(c3) * 40 / exp(c2)
  await A.run('(async()=>{curYear=2026;await renderYear()})()')
  const c = sellCardOf(A, 'yCards')
  eq([c.val, c.baht], [(ifKwh(c1) + 40 + est).toFixed(1), (ifKwh(c1) * price + 87.12 + est * 87.12 / 40).toFixed(2)], 'year = (export + clipping) before selling began + the bill + estimate after it')
  ok(c.lbl.includes('บิลจริง + ประมาณ + if'), 'label names all three kinds: ' + c.lbl)
  await A.run(`renderDay('2026-08-30')`)
  ok(!/บิลจริง|ประมาณ/.test(dayText(A, 'cSellLbl')), 'a day before selling began keeps the (if) label: ' + dayText(A, 'cSellLbl'))
})
// ── buy cards follow the meter: bill kWh where a bill exists, inverter + the learned gap where it does not (v2.2.27) ──
const buyCards = (A, id) => { const c = cardsOf(A, id), f = w => { const x = c.find(c => c.lbl.includes(w)); ok(x, `card "${w}" not found in #${id}`); return x }; return { on: f('On-peak'), off: f('Off-peak'), all: f('รวมซื้อ') } }
// the app's per-day figures the tests build their own expectation from: inverter kWh by period and the day type
const meterDays = A => A.json(`(async()=>{await refresh();return allDaysSummary.map(d=>({date:d.date,on:d.s._orig.onPeakImp,off:d.s._orig.offPeakImp,imp:d.s._orig.imp,mOn:d.s.meterOnKwh,mOff:d.s.meterOffKwh,kind:d.s.meterKind,cost:d.s.costTotal,cOn:d.s.costOn,cOff:d.s.costOff,
  offDay:isOffPeakDay(d.date),rawSame:d.s.imp===d.s._orig.imp&&d.s.onPeakImp===d.s._orig.onPeakImp&&d.s.offPeakImp===d.s._orig.offPeakImp}))})()`)
// meter view of a day before any scaling: inverter kWh + a constant load of W watts the inverter cannot see (13 on-peak hours on a working day)
const withGap = (d, W) => ({ on: d.offDay ? 0 : d.on + W / 1000 * 13, off: d.off + W / 1000 * (d.offDay ? 24 : 11) })
test('bill: On/Off-peak cards of a billed cycle show the kWh and baht of the bill, shared out over its days', async () => {
  const A = await boot('2026-09-20')
  await A.sync(dirOf(mixedCycle()))
  const bill = { y: 2026, m: 9, cost: 900, onPeakKwh: 60, offPeakKwh: 150, ft: 0.1 }   // 210 kWh billed, about 124 kWh seen by the inverter
  A.put('__b', [bill]); A.run('actualBills=__b')
  const days = await meterDays(A), W = await A.json(`CYCLE_CALIBRATION['2026-09'].hiddenW`)
  eq(days.length, 31, 'days'); ok(W > 0, 'the bill is above the inverter, so there is a gap to share out')
  const sum = (l, f) => l.reduce((a, d) => a + f(d), 0)
  near(sum(days, d => d.mOn), 60, 1e-9, 'on-peak kWh of the days add up to the bill'); near(sum(days, d => d.mOff), 150, 1e-9, 'off-peak kWh of the days add up to the bill')
  ok(days.every(d => d.kind === 'bill' && d.rawSame), 'every day is marked as billed and the inverter kWh are left as measured')
  ok(days.filter(d => d.offDay).length >= 8 && days.filter(d => d.offDay).every(d => d.mOn === 0), 'weekends have no on-peak kWh')
  // a day's share of the bill is in proportion to its own meter-side kWh (inverter + gap)
  const gOn = sum(days, d => withGap(d, W).on), gOff = sum(days, d => withGap(d, W).off), d5 = days[5]
  near(d5.mOn, 60 * withGap(d5, W).on / gOn, 1e-9, 'share of one working day, on-peak'); near(d5.mOff, 150 * withGap(d5, W).off / gOff, 1e-9, 'share of one working day, off-peak')
  // baht: bill kWh × tariff, the whole scaled by one factor so the cycle equals the bill
  const k = 900 / ((60 * (T.on + 0.1) + 150 * (T.off + 0.1) + T.srv) * T.vat), bahtOn = 60 * (T.on + 0.1) * T.vat * k
  await A.run(`(async()=>{curMonthKey=billPeriodKey('2026-09-01');await renderMonth()})()`)
  let c = buyCards(A, 'mCards')
  eq([c.on.val, c.off.val, c.all.val], ['60.0', '150.0', '210.0'], 'bill-cycle tab kWh')
  eq([c.on.baht, c.off.baht, c.all.baht], [bahtOn.toFixed(2), (900 - bahtOn).toFixed(2), '900.00'], 'bill-cycle tab baht')
  const wk = days.filter(d => d.date >= '2026-08-31' && d.date <= '2026-09-06')
  await A.run(`renderWeek('2026-08-31')`); c = buyCards(A, 'wCards')
  eq([c.on.val, c.off.val], [(60 * sum(wk, d => withGap(d, W).on) / gOn).toFixed(1), (150 * sum(wk, d => withGap(d, W).off) / gOff).toFixed(1)], 'week tab kWh = the share of those 7 days')
  await A.run(`renderDay(${JSON.stringify(d5.date)})`)
  eq([dayText(A, 'cOnImp'), dayText(A, 'cOffImp')], [d5.mOn.toFixed(1), d5.mOff.toFixed(1)], 'day tab kWh')
  ok(dayText(A, 'cOnCost').startsWith(d5.cOn.toFixed(2)) && Math.abs(d5.cOn - d5.mOn * (T.on + 0.1) * T.vat * k) < 1e-9, 'day tab on-peak baht = its kWh × tariff × the cycle factor')
})
// the gap of one billed cycle as a constant load: (bill kWh − inverter kWh) ÷ hours of the cycle
const gapW = (days, billKwh) => (billKwh - days.reduce((a, d) => a + d.imp, 0)) / (days.length * 24) * 1000
test('gap: a cycle without a bill shows inverter kWh plus the gap learned from bills of the same meter', async () => {
  const A = await boot('2026-11-20')
  await A.sync(dirOf(threeCycles()))
  const b1 = { y: 2026, m: 9, cost: 900, onPeakKwh: 60, offPeakKwh: 150, ft: 0.1 }, b2 = { y: 2026, m: 10, cost: 800, onPeakKwh: 50, offPeakKwh: 110, ft: 0.1 }
  const run = async (bills, meterChange) => {
    A.put('__b', bills); A.run(`actualBills=__b;applySystemInfo({meterChange:${JSON.stringify(meterChange)}})`)
    const days = await meterDays(A)
    return { c1: days.filter(d => d.date <= '2026-09-14'), c2: days.filter(d => d.date >= '2026-09-15' && d.date <= '2026-10-14'), c3: days.filter(d => d.date >= '2026-10-15') }
  }
  const uses = (list, W, msg) => {
    ok(list.every(d => d.kind === 'est' && d.rawSame), msg + ': days are marked as estimated, inverter kWh untouched')
    for (const d of list) { near(d.mOn, withGap(d, W).on, 1e-9, `${msg}: on-peak of ${d.date}`); near(d.mOff, withGap(d, W).off, 1e-9, `${msg}: off-peak of ${d.date}`) }
  }
  let r = await run([b1], '')
  const W1 = gapW(r.c1, 210)
  eq([r.c1.length, r.c2.length, r.c3.length], [31, 30, 31], 'days per cycle'); ok(W1 > 50, 'oracle sanity: the first bill is well above the inverter')
  uses(r.c2.concat(r.c3), W1, 'one bill')
  await A.run(`(async()=>{curMonthKey=billPeriodKey('2026-10-01');await renderMonth()})()`)
  const c = buyCards(A, 'mCards'), sumOf = (l, f) => l.reduce((a, d) => a + f(d), 0)
  eq([c.on.val, c.off.val], [sumOf(r.c2, d => withGap(d, W1).on).toFixed(1), sumOf(r.c2, d => withGap(d, W1).off).toFixed(1)], 'bill-cycle tab of the unbilled cycle')
  ok(/ประมาณ[^"]*inverter วัดได้/.test(A.ctx.document.getElementById('mCards').innerHTML), 'the card says the kWh are an estimate and what the inverter measured')
  r = await run([b1, b2], '')
  const W2 = gapW(r.c2, 160)
  ok(W2 > 20 && Math.abs(W2 - W1) > 20, 'oracle sanity: the two bills give different gaps')
  uses(r.c3, (W1 + W2) / 2, 'two bills of one meter (middle value)')
  r = await run([b1, b2], '2026-09-15')
  uses(r.c3, W2, 'meter replaced 15 Sep: only the bill of the new meter counts for the new meter')
  r = await run([b1], '2026-09-15')
  uses(r.c2.concat(r.c3), W1, 'new meter without a bill yet: the gap of the old meter is used meanwhile')
  r = await run([b1, b2], '2026-10-01')
  uses(r.c3, W1, 'meter replaced in the middle of cycle 2: that bill mixes two meters and is not used')
})
// ── how much was saved when every month uses a different amount of electricity (v2.2.28) ──
test('saving: per bill cycle, baht per kWh used and % saved are worked out on the usage of that same cycle', async () => {
  const A = await boot('2026-09-20')
  await A.sync(dirOf(cycleFiles()))
  A.put('__b', [
    { y: 2026, m: 2, cost: 2700, normalKwh: 600 },   // before the solar system (start date 10 Apr 2026): everything used was bought → 4.50 baht/kWh
    { y: 2026, m: 9, cost: 900, onPeakKwh: 30, offPeakKwh: 55, ft: 0.1, sellKwh: 60, sellAmt: 132, sellWht: 1.32 },   // received 130.68 for the sale
  ])
  const r = await A.json(`(async()=>{actualBills=__b;await refresh();await renderAnalysis()
    return {t:cycleSavings(),loads:allDaysSummary.map(d=>d.s.load),W:CYCLE_CALIBRATION['2026-09'].hiddenW,base:cycleBaseline(2026,9),html:document.getElementById('savingRows').innerHTML}})()`)
  eq(r.t.rows.length, 1, 'one row: the bill after the solar system'); const row = r.t.rows[0]
  // the test's own figures: what the house used = load seen by the inverter + the load only the meter sees, for the 31 days
  const used = r.loads.reduce((a, v) => a + v, 0) + r.W / 1000 * 24 * 31, net = 900 - 130.68
  ok(r.loads.length === 31 && used > 300 && r.base > net, 'oracle sanity: a full cycle, and solar made it cheaper')
  near(row.used, used, 1e-6, 'kWh used'); near(row.net, net, 1e-9, 'paid = bill − money received for the sale')
  near(row.saved, r.base - net, 1e-6, 'saved = cost without solar − paid'); near(row.pct, (r.base - net) / r.base * 100, 1e-6, '% saved')
  near(row.unit, net / used, 1e-9, 'baht per kWh used'); near(row.baseUnit, r.base / used, 1e-9, 'baht per kWh used without solar')
  near(r.t.pre.unit, 4.5, 1e-9, 'baht per kWh of the bills before solar'); eq(r.t.pre.bills, 1, 'bills before solar that carry kWh')
  for (const [what, txt] of [['kWh used', used.toFixed(0)], ['paid', net.toFixed(0)], ['baht per kWh', (net / used).toFixed(2)], ['% saved', ((r.base - net) / r.base * 100).toFixed(0) + '%'], ['before solar', '4.50']])
    ok(r.html.includes(txt), `the table shows ${what} (${txt})`)
  // a cycle during which the solar system was switched on is neither before nor after: it is left out
  eq(await A.json(`(async()=>{applySystemInfo({startDate:'2026-08-20'});await refresh();return cycleSavings().rows.length})()`), 0, 'the cycle that contains the start date is not counted as after solar')
})
test('files: the analysis tab no longer carries the optimizer and "if I could sell" simulations', () => {
  const { html } = H.readApp(APP)
  for (const id of ['simS2', 'simSellRoi']) ok(!html.includes(id), id + ' must be gone from the page and from the code')
  ok(html.includes('id="simBatt"'), 'the battery simulation stays')
})
test('sell card: a day split over two dates by a power cut keeps the clipping of both dates in the week and bill-cycle tabs', async () => {
  const A = await boot('2026-09-20')
  await A.sync(dirOf(sellDays().slice(0, 31)))
  const days = await A.json(`(async()=>{CFG.splitDays=[['2026-09-02','2026-09-03']];await refresh();return allDaysSummary.map(d=>({date:d.date,exp:d.s.exp,clip:d.s.clipKwh||0}))})()`)
  const wk = days.filter(d => d.date >= '2026-08-31' && d.date <= '2026-09-06'), ifKwh = l => l.reduce((a, d) => a + d.exp + d.clip, 0)
  ok(days.find(d => d.date === '2026-09-03').clip > 0.5, 'oracle sanity: the second date of the pair has clipping of its own')
  await A.run(`renderWeek('2026-08-31')`)
  eq(sellCardOf(A, 'wCards').val, ifKwh(wk).toFixed(1), 'week tab: export + clipping of all 7 dates')
  await A.run(`(async()=>{curMonthKey=billPeriodKey('2026-09-01');await renderMonth()})()`)
  eq(sellCardOf(A, 'mCards').val, ifKwh(days).toFixed(1), 'bill-cycle tab: export + clipping of all 31 dates')
  await A.run('(async()=>{curYear=2026;await renderYear()})()')
  eq(sellCardOf(A, 'yCards').val, ifKwh(days).toFixed(1), 'year tab agrees')
})
test('files: VAT 1.07 and 30.4 days per month are each written once in the app code', () => {
  const { main } = H.readApp(APP)
  const uses = /[-+*\/(,=?:]\s*(1\.07|30\.4)(?![\d.])|(?<![\d.])(1\.07|30\.4)\s*[-+*\/),;:]/
  const bad = main.split('\n').filter(l => !/^const (VAT|DAYS_PER_MONTH)=/.test(l) && uses.test(l))
  ok(!bad.length, `${bad.length} line(s) repeat the number instead of using VAT / DAYS_PER_MONTH:\n` + bad.slice(0, 5).map(l => '  ' + l.trim().slice(0, 110)).join('\n'))
  ok(/^const VAT=1\.07\b/m.test(main) && /^const DAYS_PER_MONTH=30\.4\b/m.test(main), 'const VAT=1.07 and const DAYS_PER_MONTH=30.4 must exist')
})

// ───────────────────────── คู่มือในแอป (แท็บ 📘 วิธีใช้, v2.2.31) ─────────────────────────
// harness ไม่ parse HTML จึงตรวจจากข้อความของไฟล์ — จุดประสงค์: คู่มือต้องไม่ชี้ปุ่มที่ไม่มี / สะกดชื่อปุ่มผิด / ค้นหาแล้วไม่เจอหัวข้อที่ถูก
const guideParts = () => {
  const { html } = H.readApp(APP)
  const a = html.indexOf('<div id="paneR"'), b = html.indexOf('<!-- DAILY -->')
  ok(a > 0 && b > a, 'cannot find the guide pane (#paneR … <!-- DAILY -->)')
  return { html, guide: html.slice(a, b), rest: html.slice(0, a) + html.slice(b) }
}
const stripTags = s => s.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
// ข้อความทุกท่อนที่ผู้ใช้เห็นบนหน้าอื่น (นอกคู่มือ) = ป้ายปุ่ม แท็บ หัวข้อ
const screenTexts = rest => new Set(rest.split(/<[^>]*>/).map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean))
// ข้อความของ element ที่มี id นั้น (จากแท็กเปิดถึงแท็กปิดตัวแรกของชื่อแท็กเดียวกัน)
const textOfId = (html, id) => {
  const m = html.match(new RegExp('<(\\w+)\\b[^>]*\\bid="' + id + '"[^>]*>'))
  if (!m) return null
  const from = m.index + m[0].length, end = html.indexOf('</' + m[1] + '>', from)
  return stripTags(html.slice(from, end))
}
const MODAL_BOX = { sys: 'sysModal', hist: 'histModal', deye: 'deyeModal', fm: 'fmModal' }
const idPos = (html, id) => { const i = html.indexOf('id="' + id + '"'); return i }
test('guide: every "👉 พาไปดู" button points to an element that exists (in the right tab / window), with the exact label', async () => {
  const { html, guide, rest } = guideParts()
  const keys = [...guide.matchAll(/showMe\('([\w-]+)'\)/g)].map(m => m[1])
  ok(keys.length >= 25, `the guide has only ${keys.length} "พาไปดู" buttons (expected ≥ 25)`)
  const A = H.loadApp(APP)
  const table = JSON.parse(await A.run('JSON.stringify(SHOW_ME)'))
  const bad = []
  for (const k of new Set(keys)) if (!table[k]) bad.push(`button showMe('${k}') has no entry in SHOW_ME`)
  for (const [k, e] of Object.entries(table)) {
    if (!keys.includes(k)) bad.push(`SHOW_ME['${k}'] is never used by the guide (remove it)`)
    const pos = idPos(rest, e.id)
    if (pos < 0) { bad.push(`SHOW_ME['${k}'] → id "${e.id}" is not on the page`); continue }
    if (e.modal) {
      const box = MODAL_BOX[e.modal], s = idPos(rest, box), tagEnd = rest.indexOf('>', s)   // class="modal-overlay" ของกล่องเอง อยู่ในแท็กเปิดเดียวกัน ต้องข้าม
      const nxt = [...rest.matchAll(/class="modal-overlay"/g)].map(m => m.index).find(i => i > tagEnd)
      if (s < 0 || pos < s || (nxt != null && pos > nxt)) bad.push(`SHOW_ME['${k}'] says modal "${e.modal}" but #${e.id} is not inside #${box}`)
    }
    const navA = idPos(rest, 'periodSelectRow'), navB = rest.indexOf('<!-- /sticky-header -->')
    if (e.tab && e.tab !== 'R' && !(pos > navA && pos < navB)) {   // ปุ่มหน้าย่อยของแท็บวิเคราะห์อยู่ในแถบบน ไม่ใช่ในตัวแท็บ
      const s = idPos(rest, 'pane' + e.tab)
      const nxt = [...rest.matchAll(/id="pane[A-Z]"|class="modal-overlay"/g)].map(m => m.index).filter(i => i > s + 5)
      if (s < 0 || pos < s || (nxt.length && pos > Math.min(...nxt))) bad.push(`SHOW_ME['${k}'] says tab ${e.tab} but #${e.id} is not inside #pane${e.tab}`)
    }
    for (const o of e.open || []) if (idPos(rest, o) < 0) bad.push(`SHOW_ME['${k}'] opens #${o} which is not on the page`)
    if (e.label != null) {
      const t = textOfId(rest, e.id)
      if (t !== e.label) bad.push(`SHOW_ME['${k}'] label "${e.label}" ≠ the real text of #${e.id} "${t}"`)
    }
  }
  ok(!bad.length, bad.join('\n'))
})
test('guide: every button / tab name written in the guide (<b class="bn">) is spelled exactly as on the screen', () => {
  const { guide, rest } = guideParts()
  const names = [...guide.matchAll(/<b class="bn">([^<]+)<\/b>/g)].map(m => m[1].replace(/\s+/g, ' ').trim())
  ok(names.length >= 60, `only ${names.length} button names are marked with class="bn" (expected ≥ 60)`)
  const seen = screenTexts(rest)
  const missing = [...new Set(names)].filter(n => !seen.has(n))
  ok(!missing.length, 'names in the guide that no button / tab on the screen has (typo, or the button was renamed):\n  ' + missing.join('\n  '))
})
test('guide: every openHowTo("...") in the app opens a section that exists', () => {
  const { html } = guideParts()
  const missing = [...new Set([...html.matchAll(/openHowTo\('([\w-]+)'\)/g)].map(m => m[1]))].filter(id => !new RegExp('<details class="howto" id="' + id + '"').test(html))
  ok(!missing.length, 'sections that do not exist: ' + missing.join(', '))
})
test('guide: searching a word finds the right section, an empty search shows everything', async () => {
  const { guide } = guideParts()
  const secs = [...guide.matchAll(/<details class="howto" id="([\w-]+)"([^>]*)>([\s\S]*?)<\/details>/g)]
    .map(m => ({ id: m[1], text: stripTags(m[3]) + ' ' + ((m[2].match(/data-k="([^"]*)"/) || [])[1] || '') }))
  ok(secs.length >= 18, `expected ≥ 18 sections, found ${secs.length}`)
  const A = H.loadApp(APP)
  A.ctx.__secs = secs
  const hit = async q => JSON.parse(await A.run(`JSON.stringify(__secs.filter(s=>guideMatches(s.text,${JSON.stringify(q)})).map(s=>s.id))`))
  eq((await hit('')).length, secs.length, 'empty search keeps every section')
  eq((await hit('   ')).length, secs.length, 'a blank search keeps every section')
  // คำที่ผู้ใช้เรียกผิด (เคยเรียกปุ่ม ☁️ ดึงข้อมูล ว่า "sync โฟลเดอร์") ต้องพาไปเจอตารางชื่อปุ่ม
  const cases = [['sync โฟลเดอร์', 'howto-functions', true], ['ลบ deye-data', 'howto-deleted', true], ['เผลอลบ', 'howto-deleted', true], ['*', 'howto-read', true],
    ['วันเปลี่ยนมิเตอร์', 'howto-read', true], ['เปลี่ยน browser', 'howto-restore', true], ['อนุญาตอ่านโฟลเดอร์', 'howto-faq', true],
    ['backup', 'howto-backup', true], ['backup', 'howto-password', false], ['รหัสผ่าน', 'howto-password', true], ['ZZZ-ไม่มีคำนี้', 'howto-sync', false]]
  for (const [q, id, want] of cases) ok((await hit(q)).includes(id) === want, `search "${q}" ${want ? 'must' : 'must not'} find #${id}`)
  ok((await hit('ZZZ-ไม่มีคำนี้')).length === 0, 'a nonsense word finds nothing')
  eq(await A.run(`typeof guideSearch('sync')`), 'undefined', 'guideSearch runs without a real DOM and returns nothing')
})
test('guide: required topics are all there (diagram, deleted-file cases, FAQ, how to read the numbers)', () => {
  const { guide } = guideParts()
  const sec = id => { const m = guide.match(new RegExp('<details class="howto" id="' + id + '"[^>]*>([\\s\\S]*?)</details>')); ok(m, 'missing section #' + id); return stripTags(m[1]) }
  const sys = sec('howto-system')
  for (const w of ['inverter', 'DeyeCloud', 'deye-sync.ps1', 'Task Scheduler', 'deye-data', 'browser', 'Gmail']) ok(sys.includes(w), `system diagram must mention ${w}`)
  const read = sec('howto-read')
  for (const w of ['*', 'วัดจริง', 'ตามบิล', 'ประมาณ', 'สมมติ', 'บิลจริง', 'ประหยัดได้เท่าไร', 'วันเปลี่ยนมิเตอร์', 'บาทต่อหน่วย']) ok(read.includes(w), `how-to-read section must explain ${w}`)
  const del = guide.match(/<details class="howto" id="howto-deleted"[^>]*>([\s\S]*?)<\/details>/)[1]
  const ids = [...del.matchAll(/data-case="([\w-]+)"/g)].map(m => m[1])
  eq(ids, ['app', 'script', 'config', 'data-all', 'data-some', 'browser', 'backup-dir'], 'deleted-file cases, in this order')
  for (const id of ids) {
    const t = stripTags(del.slice(del.indexOf('data-case="' + id + '"')).split('<div class="del-case"')[0])
    for (const w of ['เสียอะไร', 'กู้ได้ไหม', 'ทำอย่างไร']) ok(t.includes(w), `deleted-file case "${id}" must answer: ${w}`)
  }
  ok((guide.match(/<div class="qa"/g) || []).length >= 10, 'FAQ needs ≥ 10 questions')
  ok(/id="guideSearch"/.test(guide), 'search box #guideSearch')
})

;(async () => {
  let failed = 0
  for (const t of tests) {
    if (ONLY && !t.name.includes(ONLY)) continue
    try { await t.fn(); console.log('  ok    ' + t.name) }
    catch (e) { failed++; console.log('  FAIL  ' + t.name + '\n        ' + String(e.message).split('\n').join('\n        ')) }
  }
  console.log(failed ? `\n${failed} check(s) FAILED` : '\nALL CHECKS PASSED')
  process.exit(failed ? 1 : 0)
})()
