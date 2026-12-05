// Loads app.html's main script into a Node vm with a stub browser, so the real
// calculation and import code can be exercised without a browser.
// No real data lives in the repo: tests build synthetic days; real backups are passed by path.
'use strict'
const fs = require('fs'), vm = require('vm')

function readApp(htmlPath) {
  const html = fs.readFileSync(htmlPath, 'utf8')
  const blocks = [...html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m => ({ attrs: m[1] || '', src: m[2] }))
  const main = blocks.find(b => /async function bootApp\s*\(/.test(b.src))
  if (!main) throw new Error('main <script> (the one with bootApp) not found in ' + htmlPath)
  const ps1 = blocks.find(b => /id="deyeSyncPs1"/.test(b.attrs))
  return { html, blocks, main: main.src, embeddedPs1: ps1 ? ps1.src : null }
}

function mkEl(id) {
  return {
    id, innerHTML: '', textContent: '', value: '', checked: false, disabled: false, style: {}, dataset: {},
    offsetWidth: 0, offsetLeft: 0, width: 0, height: 0,
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false } },
    querySelector() { return null }, querySelectorAll() { return [] },
    appendChild() {}, remove() {}, addEventListener() {}, scrollTo() {}, scrollIntoView() {}, setAttribute() {}, focus() {}, click() {},
    getContext() { return { canvas: { id } } },
  }
}

// opts.today: 'YYYY-MM-DD' freezes the app's clock (Date.now / new Date()) so tests do not depend on the run date.
function loadApp(htmlPath, opts = {}) {
  const app = readApp(htmlPath)
  const els = new Map(), store = {}, alerts = [], confirms = [], downloads = []
  const document = {
    getElementById(id) { if (!els.has(id)) els.set(id, mkEl(id)); return els.get(id) },
    querySelector() { return mkEl('q') }, querySelectorAll() { return [] },
    createElement() { return mkEl('new') }, addEventListener() {},
    documentElement: { dataset: {} }, body: { appendChild() {} }, activeElement: null,
  }
  class Chart { constructor(c, cfg) { this.cfg = cfg } destroy() {} update() {} static register() {} }
  Chart.defaults = { font: {}, color: '', plugins: { legend: { labels: {} }, tooltip: {} }, scale: { grid: {}, ticks: {} } }
  const timer = (f, ms) => { const t = setTimeout(f, ms); if (t.unref) t.unref(); return t }
  const ctx = {
    document, Chart, console: opts.quiet === false ? console : { log() {}, warn() {}, error() {}, info() {} },
    setTimeout: timer, clearTimeout, setInterval() {}, requestAnimationFrame() {},
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v) }, removeItem: k => { delete store[k] } },
    navigator: {}, location: { search: '', hash: '', origin: 'file://' },
    alert: m => { alerts.push(String(m)) }, confirm: m => { confirms.push(String(m)); return ctx.__confirmAnswer !== false },
    fetch: () => Promise.reject(new Error('no network in test harness')),
    matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {},
    URL: { createObjectURL: () => 'blob:test', revokeObjectURL() {} },
    Blob, Response, TextEncoder, TextDecoder, TextDecoderStream, CompressionStream, DecompressionStream,
    __downloads: downloads,
  }
  ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx
  vm.createContext(ctx)
  if (opts.today) {
    vm.runInContext(`(()=>{const R=Date,fixed=new R(${JSON.stringify(opts.today + 'T12:00:00')}).getTime()
      class D extends R{constructor(...a){if(a.length)super(...a);else super(fixed)}static now(){return fixed}}
      globalThis.Date=D})()`, ctx)
  }
  const src = app.main.replace(/^bootApp\(\)\.then\(.*$/m, '')
  vm.runInContext(src, ctx, { filename: 'app.html.js' })
  // downloadBlob is captured instead of touching the DOM
  vm.runInContext(`downloadBlob=function(blob,name){__downloads.push({name,blob})}`, ctx)
  const run = code => vm.runInContext(code, ctx, { filename: 'test-snippet.js' })
  // pass plain data into the app realm (arrays created outside fail instanceof checks inside)
  const put = (name, value) => { ctx.__json = JSON.stringify(value); run(`globalThis.${name}=JSON.parse(__json)`) }
  return { app, ctx, run, put, els, store, alerts, confirms, downloads }
}

// ── fake File System Access API ──────────────────────────────────────────────
function fakeFile(name, data, lastModified = 1000) {
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8')
  return {
    kind: 'file', name, size: buf.length, lastModified, type: /\.pdf$/i.test(name) ? 'application/pdf' : '',
    text: async () => buf.toString('utf8'),
    arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
    stream: () => new Blob([buf]).stream(),
    _buf: buf,
  }
}
function fakeDir(name, children = {}) {
  const map = new Map(Object.entries(children))
  const dir = {
    kind: 'directory', name, _map: map, permission: 'granted',
    rw: 'prompt', onRequest: 'denied',   // write access: tests set rw='granted' (user clicked Allow) where they need it
    requests: [],                         // every permission prompt the app raised, in order
    async *entries() { for (const [n, e] of [...map]) yield [n, e.kind === 'directory' ? e : { kind: 'file', name: n, getFile: async () => e }] },
    async *keys() { for (const n of [...map.keys()]) yield n },
    queryPermission: async (o = {}) => o.mode === 'readwrite' ? dir.rw : (dir.rw === 'granted' ? 'granted' : dir.permission),
    requestPermission: async (o = {}) => {
      dir.requests.push(o.mode || 'read')
      if (o.mode !== 'readwrite') { if (dir.permission !== 'granted') dir.permission = 'granted'; return dir.permission }   // the user allows reading
      if (dir.rw !== 'granted') dir.rw = dir.onRequest
      return dir.rw
    },
    async getDirectoryHandle(n, o = {}) {
      if (!map.has(n)) { if (!o.create) throw Object.assign(new Error('NotFound'), { name: 'NotFoundError' }); map.set(n, fakeDir(n)) }
      return map.get(n)
    },
    async getFileHandle(n, o = {}) {
      if (!map.has(n)) { if (!o.create) throw Object.assign(new Error('NotFound'), { name: 'NotFoundError' }); map.set(n, fakeFile(n, '')) }
      return {
        kind: 'file', name: n, getFile: async () => map.get(n),
        async createWritable() {
          const chunks = []
          const add = async d => {
            if (d == null) return
            if (typeof d === 'string') chunks.push(Buffer.from(d, 'utf8'))
            else if (typeof d.arrayBuffer === 'function') chunks.push(Buffer.from(await d.arrayBuffer()))
            else chunks.push(Buffer.from(d.buffer ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : d))
          }
          return { write: add, close: async () => { map.set(n, fakeFile(n, Buffer.concat(chunks), Date.now())) }, abort: async () => {} }
        },
      }
    },
    async removeEntry(n) { map.delete(n) },
    put(n, e) { map.set(n, e); return dir },
  }
  return dir
}

// ── synthetic inverter days (shape copied from real DeyeCloud replies, values invented) ──
const TZ_OFFSET_H = 7   // Asia/Bangkok
const PART_KEYS = [
  ['DCVoltagePV2|V', 'DCCurrentPV1|A', 'SOC|%', 'UPSLoadPower|W', 'DCVoltagePV1|V'],
  ['DCCurrentPV2|A', 'DCPowerPV1|W', 'DCPowerPV2|W', 'ACVoltageRUA|V', 'TotalDCInputPower|W'],
  ['TotalConsumptionPower|W', 'GridCurrentL1L2|A', 'BatteryVoltage|V', 'GridVoltageL1L2|V', 'ACCurrentRUA|A'],
  ['BatteryPower|W', 'BatteryCurrent|A', 'DailyChargingEnergy|kWh'],
  ['DailyGridFeedIn|kWh', 'DailyActiveProduction|kWh', 'DailyDischargingEnergy|kWh', 'TotalGridPower|W', 'DailyEnergyPurchased|kWh'],
  ['DailyConsumption|kWh', 'Temperature- Battery|℃', 'AC Temperature|℃', 'DC Temperature|℃'],
]
const lin = (t, pts) => {   // piecewise-linear through [[minute,value],...]
  if (t <= pts[0][0]) return pts[0][1]
  for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const [a, va] = pts[i - 1], [b, vb] = pts[i]; return va + (vb - va) * (t - a) / (b - a) }
  return pts[pts.length - 1][1]
}
// Grid purchase counter (kWh) by minute of day: night 1.2, nothing until 19:00, on-peak evening 0.9, late night 0.4
const PURCHASE = [[0, 0], [360, 1.2], [1140, 1.2], [1320, 2.1], [1440, 2.5]]
function sampleAt(t, o = {}) {
  const k = o.scale || 1
  const sun = t > 390 && t < 1050 ? Math.sin(Math.PI * (t - 390) / 660) : 0
  const solarW = Math.round(4000 * sun)
  const soc = Math.round(lin(t, [[0, 60], [360, 30], [780, 100], [1080, 100], [1440, 40]]))
  const battW = t > 390 && t < 780 ? -1500 : (t >= 1080 || t < 360 ? 700 : 0)
  return {
    DCVoltagePV2: 180, DCCurrentPV1: 5, SOC: soc, UPSLoadPower: 0, DCVoltagePV1: 220,
    DCCurrentPV2: 4, DCPowerPV1: Math.round(solarW * 0.55), DCPowerPV2: Math.round(solarW * 0.45), ACVoltageRUA: 232, TotalDCInputPower: solarW,
    TotalConsumptionPower: t >= 1080 && t < 1320 ? 2100 : 600, GridCurrentL1L2: 1, BatteryVoltage: 52, GridVoltageL1L2: 232, ACCurrentRUA: 3,
    BatteryPower: battW, BatteryCurrent: +(battW / 52).toFixed(2), DailyChargingEnergy: +lin(t, [[390, 0], [780, 7]]).toFixed(2),
    DailyGridFeedIn: +(lin(t, [[780, 0], [1050, 3]]) * (o.feedIn == null ? 1 : o.feedIn)).toFixed(2), DailyActiveProduction: +lin(t, [[390, 0], [1050, 24]]).toFixed(2),
    DailyDischargingEnergy: +lin(t, [[0, 0], [360, 3], [1080, 3], [1440, 6]]).toFixed(2), TotalGridPower: 100,
    DailyEnergyPurchased: +(lin(t, PURCHASE) * k).toFixed(3),
    DailyConsumption: +lin(t, [[0, 0], [1440, 20]]).toFixed(2), 'Temperature- Battery': 33, 'AC Temperature': 44, 'DC Temperature': 43,
  }
}
// One day as the sync script saves it. opts: untilMin (partial day), dropParts:[i], scale (purchase multiplier), feedIn (export multiplier, 0 = nothing exported), stepMin
function apiDay(date, opts = {}) {
  const [y, m, d] = date.split('-').map(Number)
  const base = Date.UTC(y, m - 1, d, -TZ_OFFSET_H, 0, 20) / 1000
  const step = opts.stepMin || 3, until = opts.untilMin == null ? 1440 : opts.untilMin
  const minutes = []
  for (let t = 0; t < until; t += step) minutes.push(t)
  const parts = PART_KEYS.map((keys, i) => (opts.dropParts || []).includes(i) ? null : {
    code: '1000000', msg: 'success', success: true, deviceSn: 'TEST000001', deviceType: 'INVERTER', granularity: 1,
    dataList: minutes.map(t => { const s = sampleAt(t, opts); return { time: String(base + t * 60), itemList: keys.map(ku => { const [key, unit] = ku.split('|'); return { unit, value: String(s[key]), key } }) } }),
  }).filter(Boolean)
  return { type: 'deye-history', date, deviceSn: 'TEST000001', tz: 'Asia/Bangkok', savedAt: opts.savedAt || date + 'T07:00:00', parts }
}
const apiDayFile = (date, opts = {}, mtime = 1000) => fakeFile(`deye_${date}.json`, JSON.stringify(apiDay(date, opts)), mtime)
// What the purchase counter reads at the last sample at or before `minute` (the test's own oracle, independent of the app)
function purchaseAt(minute, opts = {}) {
  const step = opts.stepMin || 3, until = opts.untilMin == null ? 1440 : opts.untilMin
  let t = Math.min(Math.floor(minute / step) * step, Math.floor((until - 1) / step) * step)
  return +(lin(t, PURCHASE) * (opts.scale || 1)).toFixed(3)
}
// A day in the inverter-portal XLSX column layout (different SOC column name from the API layout)
function xlsxRows(date, opts = {}) {
  const rows = [], step = opts.stepMin || 5
  for (let t = 0; t < 1440; t += step) {
    const s = sampleAt(t, opts), hh = String(Math.floor(t / 60)).padStart(2, '0'), mm = String(t % 60).padStart(2, '0')
    const soc = opts.socFn ? opts.socFn(t) : s.SOC
    rows.push({
      'Time': `${date.replace(/-/g, '/')} ${hh}:${mm}:10`, 'BMS SOC(%)': String(soc), 'SoC(%)': String(soc),
      'Total DC Input Power(W)': String(s.TotalDCInputPower), 'Daily Production (Active)(kWh)': String(s.DailyActiveProduction),
      'Total Grid Power(W)': '100', 'Daily Grid Feed-in(kWh)': String(s.DailyGridFeedIn), 'Daily Energy Purchased(kWh)': String(s.DailyEnergyPurchased),
      'Total Consumption Power(W)': String(s.TotalConsumptionPower), 'Daily Consumption(kWh)': String(s.DailyConsumption),
      'Battery Power(W)': String(s.BatteryPower), 'Daily Charging Energy(kWh)': String(s.DailyChargingEnergy), 'Daily Discharging Energy(kWh)': String(s.DailyDischargingEnergy),
      'DC Power PV1(W)': String(s.DCPowerPV1), 'DC Power PV2(W)': String(s.DCPowerPV2), 'DC Temperature(℃)': '43', 'AC Temperature(℃)': '44', 'BMS Temperature(℃)': '33',
    })
  }
  return rows
}

module.exports = { readApp, loadApp, fakeFile, fakeDir, apiDay, apiDayFile, purchaseAt, xlsxRows, lin, PURCHASE }
