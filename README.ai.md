# README.ai.md - Deye Solar Insight Technical Reference

This file is an English-only technical handoff for AI assistants and developers working on `app.html` and the `deye-sync` helper scripts.

It should stay consistent with:

- `README.md`: public user guide and project overview
- `app.html`: the actual single-file application, in-app guide (`📘 วิธีใช้` tab) and welcome modal
- `deye-sync.ps1`: must be identical to the template embedded in `app.html` (`<script type="text/plain" id="deyeSyncPs1">`)

## 1. Project Snapshot

| Item | Current State |
|---|---|
| Project | Deye Solar Insight |
| Version | 2.2.x (`console.log("New Version …")` at the top of `app.html`) |
| Main file | `app.html` |
| Helper scripts | `deye-sync.ps1`, `deye-sync.cmd`, `deye-sync-schedule.cmd`, `deye-sync-gmail.cmd` (Windows PowerShell 5.1+) |
| App type | Offline-first browser dashboard |
| Stack | HTML / CSS / Vanilla JavaScript / Chart.js / SheetJS / IndexedDB · on demand: pdf.js, Tesseract.js |
| UI language | Thai |
| Documentation language | `README.md` is Thai first with English below; `README.ai.md` is English only |
| Inputs | Deye XLSX exports · DeyeCloud OpenAPI JSON (via helper script + folder sync, or direct when CORS allows) · full backup file |
| Compatibility scope | Built and tested mainly for Deye hybrid inverters; other brands are not guaranteed |
| Storage | Browser IndexedDB database `SolarInsight`, with localStorage fallback for settings |
| Best device | Desktop/laptop, Edge or Chrome (File System Access API) |
| PV string comparison | Up to 2 strings |
| Meter mode | Best for TOU meters; pre-TOU periods use flat-rate billing |

Do not hardcode current file size, line count, or gzip size in documentation. `app.html` changes often.

## 2. Architecture

The project intentionally stays as a single static HTML app.

```text
app.html
├── head
│   ├── CSS variables and layout styles (incl. .howto* guide styles)
│   ├── SheetJS 0.20.3 (cdn.sheetjs.com) with SRI — no fallback (0.18.5 has known CVEs)
│   └── Chart.js 4.4.0 CDN with SRI
├── body
│   ├── navigation tabs (D, W, M, Y, T, A, R = 📘 วิธีใช้)
│   ├── daily / weekly / monthly / yearly / all-time panes
│   ├── analysis pane (incl. 📖 calculation glossary)
│   ├── guide pane: numbered how-to <details class="howto"> + general info + glossary
│   ├── system settings modal (tariffs incl. tiers, tax rate, ROI rates, backups)
│   ├── bill history modal (draft editing, 📄 import, 📎 stored files)
│   ├── bill review modal (parsed values from PDF/OCR)
│   ├── Sync settings modal (status box, 4-step first-time setup, advanced)
│   ├── file manager modal
│   ├── first-run welcome modal
│   └── <script type="text/plain" id="deyeSyncPs1"> — PowerShell helper template
└── script
    ├── configuration constants, numOr/selfOf helpers
    ├── IndexedDB and settings helpers
    ├── XLSX parsing, saveDayRows merge, importXlsxFiles
    ├── daily summary calculation (calcSum)
    ├── real bill calibration and K-Factor projection
    ├── P90 clipping estimate (applyClipEstimates) and tiered baseline (noSolarBaselineMap)
    ├── render functions, Chart.js helpers/plugins, calendar heatmaps
    ├── ROI and simulation logic
    ├── DeyeCloud client, folder sync, helper-script downloads
    ├── bill import (pdf.js / Tesseract) and bill file storage
    ├── settings backup (JSON) and full backup (NDJSON + gzip, streamed)
    ├── how-to navigation (openHowTo, toggleAllHowTo, closeAllModals)
    └── guide "show me" + search (v2.2.31: SHOW_ME, showMe, guideMatches, guideSearch)
```

Avoid splitting into multiple modules unless the user explicitly asks for that direction.

## 3. User-Facing Documentation Contract

The user-facing documentation surfaces must agree:

| Surface | Role |
|---|---|
| `README.md` | Public user guide, Thai first and English below |
| In-app `📘 วิธีใช้` tab | Four parts: system diagram + limits · first-time/daily use · button table + how to read the numbers · troubleshooting (incl. seven "deleted a file" cases, FAQ) + general info + glossary. Interactive since v2.2.31 (below) |
| Analysis `📖 หลักการคำนวณ` box | Formulas with worked examples |
| First-run welcome modal | Very short start guidance |

### Guide maintenance (v2.2.31) — `#paneR`

The guide is plain HTML inside `<div id="paneR">`; every searchable block carries `data-gsec` (a `<details class="howto" id="howto-…">`, a `.guide-card`, a group heading). Rules that `tools/check.js` enforces:

- **"👉 พาไปดู" buttons** are `onclick="showMe('key')"`. `key` must exist in the data-only table `SHOW_ME` (`id` of the real element, `label` = its exact on-screen text or `null`, optional `tab`, `analysis`, `modal` = `sys|hist|deye|fm`, `open` = `<details>` ids to expand first). The check verifies: the id is on the page, it sits inside the stated tab pane / modal, the label equals the element's text, and no `SHOW_ME` entry is unused. A button that gets removed or renamed therefore fails the gate instead of silently misleading the reader. Add an `id` to a real button when the guide needs it — never change what the button does.
- **Button / tab / field names** written in the guide are wrapped in `<b class="bn">…</b>` and must equal a text segment found somewhere outside the guide (button label, tab, field label, heading) — a typo or a rename fails the check. Names built at run time (the sell-card labels `💰 ขายไฟ (บิลจริง)` etc.) are written as plain text and checked by hand against `sellCardLabel()`.
- **Search** (`guideSearch`, `guideMatches`): case-insensitive, all words must appear in the section text **or** its hidden `data-k` list. `data-k` holds the names people use for things ("sync", "ซิงก์", "ลบ"…); add words there when users call a thing by another name. The scroll goes to the section where the words occur most (`data-k` weighs 5×).
- The sections `howto-system`, `howto-limits`, `howto-functions`, `howto-read`, `howto-deleted` (cases `app, script, config, data-all, data-some, browser, backup-dir` in this order, each answering เสียอะไร / กู้ได้ไหม / ทำอย่างไร) and `howto-faq` (≥ 10 `.qa`) are required by tests.
- `showMe` closes open modals, switches tab / opens the modal, waits 120 ms, scrolls the target to the centre, draws a fixed ring + tag that follow the element for `SHOW_ME_MS` (4 s) and, when started from the guide, adds `#guideBackBtn` (restores the scroll position of the guide). A target that is hidden (e.g. daily cards before any data) shows a toast instead. No screenshots are used anywhere in the guide.

Required shared claims:

- Built and tested mainly with Deye; other brands may work only if columns and units are similar.
- Best for TOU users; pre-TOU periods use flat-rate billing.
- Data is stored in the current browser; it is not sent to a project server.
- Clearing browser storage or switching browser/machine does not carry data over → `Backup ทั้งหมด`.
- `Backup ทั้งหมด` includes inverter rows; `Export backup` contains settings, tariffs, bills and bill files only. DeyeCloud credentials are never in backups.
- DeyeCloud detailed history is available for ≈ 90 days; keep `deye-data/` and use XLSX for older days.
- Automatic sync uses the Windows helper script + folder pick (Edge/Chrome) because browsers block direct calls (CORS).
- Bill import from PDF/photo needs internet and must be reviewed before saving.
- Desktop/laptop first; PV string comparison up to 2 strings; simulation results are directional estimates.

## 4. Data Flow

```text
XLSX file                     helper-script JSON (deye-data/*.json)          DeyeCloud API (direct, if CORS allows)
  ↓ parseXLSX (rows sorted)     ↓ folderSync → importDeyeJsonFile              ↓ deyeSync → deyeFetchDay (chunked)
  ↓ importXlsxFiles             ↓ mergeDeyeParts(parts) → deyeHistoryToRows    ↓ mergeDeyeParts → deyeHistoryToRows
  └──────────────┬──────────────┴──────── importDeyeRows (detectColsFromRows) ─┘
                 ↓
         saveDayRows(date, rows, cols, source)   // merge with existing day by timestamp, sort, calcSum, dbPut
                 ↓
              refresh()   // invalidateDataCache → dbAll → allDaysSummary → render CURRENT tab only
                 ↓
               dbAll()
                 ├─ computeCycleCalibrations(validBills, getP())
                 ├─ applyCalibration(summary, date)       // per day
                 └─ applyClipEstimates(days, P)           // P90 clipping → s.clipKwh / s.sellKwh / s.sellCost
```

- `dbAll()` caches its processed result (`_dbAllCache`); per-day summaries are cached in `_sumCache` via `getSum(x)`. `invalidateDataCache()` runs at the start of `refresh()` and on `dbPut/dbDel/dbClear`, and bumps `_dataGen`.
- Concurrent `dbAll()` calls share one in-flight build (`_dbAllPending`, keyed by `_dataGen`); a build started before an invalidation is not cached. Each render function takes `renderTicket(tab)` and returns after its first awaits if a newer render of the same tab started (prevents a slow `renderDay(A)` overwriting `renderDay(B)`).
- `dbAll()` also fills `INCOMPLETE_DAYS` (days whose first row is after 01:00 or last row before 23:00) and runs `carryNextDayBatteryEmpty` once over all days, so every tab sees the same battery-empty times.
- Render functions must use `getSum(x)`; display-only transforms must copy first (see `mergeSplitDays` in weekly/monthly renders). Per-day row loops use `colsOf(d)` (the day's own column map) instead of the global `C`; day lists carry `cols`.
- `refresh()` renders only `currentTab`; other tabs render when opened (`switchTab → renderVisibleTab`).
- Period totals (v2.2.25): `aggregateDays([{date,s}])` is the only place that adds day summaries into a week / bill cycle / calendar month / year / all-time total. It returns `days` (count), every key of `AGG_SUM_KEYS` (`solar load imp exp onPeakImp offPeakImp costOn costOff costTotal sellKwh sellCost pv1 pv2 clipKwh onPkMornKwh onPkEveKwh onPkBattKwh`), `self` (energy-weighted, `selfOf`), `acT.bands` (minutes per AC temperature band) and the mean battery-empty time of the period (`socEmptyT`, `socEmptyV`, `socMin`, `socMinT`, `emptyDates`; partial days excluded) under the same names a day summary uses, so `batteryEmptyTime` / `batteryEmptyDec` read it unchanged. A day flagged `_mergedDup` by `mergeSplitDays` is counted in `days` but not added. Callers: `renderWeek`, `renderMonth` (per cycle and per week inside it), `renderYear` (per calendar month and whole year), `renderAllTime`, `summarizePeriod`, `periodClipKwh`, `projectBillingCycle`, `renderWeekAnalysis` / `renderYearAnalysis`, `renderTrendSnapshot`, `estimateSellProjection`, `calcROI`, `renderOnPeakInsight`, `buildMonthlySummary`. A new summed field is added to `AGG_SUM_KEYS` only — never write another `reduce` over day summaries in a renderer.
- `saveDayRows` merges only when the stored day has the same column mapping (`time`, `solar`, `soc`); otherwise the larger row set wins.

## 5. Core Configuration

### `CFG`

Representative defaults (overridden by `systemInfo`):

```javascript
const CFG = {
  sys: { panels: 10, wp: 645, peakSunH: 4.5, battKwh: 10.24, battAmp: 48, battModel: 'PYLON LiFePO4',
         invKw: 5, battEmptyPct: 21, battRechargePct: 25, battCycles: 6000,
         pvModel: 'LONGi LR7-72HYD-645M', pvEff: 23.9 },
  startDate: '2026-04-10',
  touStart: '2026-05-05',
  billDay: 15,
  costNote: { solar: 209000, tou: 3350, taxDeduction: 60000 /* + taxRate, taxRefund at runtime */ },
  strings: { aLabel: 'String A', aSpec: '5 West', bLabel: 'String B', bSpec: '3 South + 2 West' },
  partialDays: ['2026-04-10', '2026-05-16', '2026-05-17'],
  splitDays: [['2026-05-16', '2026-05-17']],   // shown merged in weekly/monthly renders (mergeSplitDays)
};
// CFG.costNote.taxRefund = taxDeduction × taxRate / 100
// CFG.systemCost = round(solar + tou − taxRefund)
```

System settings metadata also includes `appName`, `inflationRate` (discount rate, default 2.89), `taxRate` (default 20), `escalationRate` (default 0), `degradationRate` (default 0.4), `showSimulation` (default false), `billTarget` (600), `customHolidays`, `stringA`, `stringB`, `partialDays`, `note`.

All numeric inputs use `numOr(value, default)` so `0` is a valid value (the old `value || default` pattern must not come back).

Partial days: always test with `isPartialDay(date)` = `CFG.partialDays` (user-entered) OR `INCOMPLETE_DAYS` (detected from row times). The 2026-05-16/17 outage is merged for display via `CFG.splitDays` + `mergeSplitDays(ss, dateAt)` (the second day gets `_mergedDup` so totals count it once).

### Electricity Rates

`getP()` reads UI values (persisted in settings key `tariff`, restored on boot):

```javascript
{ on: 5.7982, off: 2.6369, flat: 4.4217, t1: 3.2484, t2: 4.2218, ft: 0.0972, srv: 24.62, sell: 2.20 }
```

`t1`/`t2` are the MEA residential 1.1.2 tier rates (1–150 / 151–400 kWh); `flat` is the >400 tier. Pre-TOU daily energy is priced at `flatRateFor(kwhPerDay, P)` = tiered cost of (kWh/day × 30.4) ÷ that kWh (v2.2.20; before it used the top tier for every unit).

Tariff constants (v2.2.25) are defined once, next to `touActive`: `VAT` (1.07), `DAYS_PER_MONTH` (30.4), `ON_PEAK_START` / `ON_PEAK_END` (`'09:00'` / `'22:00'`; `ON_PEAK_H0`, `ON_PEAK_H1`, `ON_PEAK_HOURS` = 9, 22, 13 are derived) and `isOffPeakDay(dateStr)` (Saturday, Sunday or `isOffPeakHoliday`). `tools/check.js` fails when `1.07` or `30.4` appears in arithmetic anywhere else in the main script. Each comparison keeps its own operator (`<`, `<=`, `>`): the 09:00 and 22:00 rows are treated differently by `onPeakImp`, `selfP` and the battery-empty test on purpose. The 09:00–15:00 window in `getDayProblems` is a solar-hours window, not the tariff, and stays a literal.

Ft: `getP().ft` is the effective Ft (latest bill when Ft-auto is on). Per-day costs use `ftForDate(date, P)` — the Ft of the bill whose cycle covers the date, else the latest earlier bill, else the earliest bill (v2.2.20).

### Thresholds and Holidays

```javascript
getSocEmptyThreshold()    // default 21
getSocRechargeThreshold() // default 25
getMonthlyBillTarget()    // systemInfo.billTarget, default 600
TOU_HOLIDAYS_BY_YEAR      // { 2026: [...19 dates per MEA/ERC announcement] }  = verified
TOU_HOLIDAYS_PROVISIONAL  // { 2027: [...] } derived from the TOU rule + the published holiday calendar, NOT from an MEA notice
isOffPeakHoliday(dateStr) · holidayYearVerified(year) · updateHolidayWarning(dates) · normHolidayList(v)
```

`isOffPeakHoliday` uses the verified list, else the provisional one, plus `customHolidays`. A provisional year still shows the warning banner (`holidayYearVerified` is false). When MEA publishes a year: add it to `TOU_HOLIDAYS_BY_YEAR` and delete it from `TOU_HOLIDAYS_PROVISIONAL`. `tools/check.js` fails when the current year (and, from October, the next year) has neither list. `normHolidayList` accepts comma/space/newline separators and converts B.E. years (> 2400) to C.E.

Rules that must not regress: off-peak all day = Saturday/Sunday + ERC/MEA holidays; substitution holidays, Royal Ploughing Day and special cabinet holidays are NOT off-peak; the list must be re-verified every year.

Date strings must be parsed with `toDate()` (local time). Do not use `new Date('YYYY-MM-DD')` (UTC) — it shifts dates for non-UTC+7 viewers.

## 6. Storage

### IndexedDB

| Store | Key | Value |
|---|---|---|
| `days` | `date` | `{ date, rows, summary, cols, source: 'xlsx'│'deye-api'│'deye-folder'│'backup', updatedAt }` |
| `settings` | `key` | `{ key, value }` |

### Settings Keys

| Key | Shape |
|---|---|
| `systemInfo` | System settings from the system modal |
| `tariff` | Raw tariff form values (`tariffFormValues()`) — not `getP()`, so a manual Ft survives turning Ft-auto off |
| `histBills` | Pre-solar baseline bills `[{ m, kwh, cost }]` |
| `actualBills` | Real bills `[{ y, m, cost, normalKwh, onPeakKwh, offPeakKwh, ft, sellKwh?, sellAmt?, sellWht? }]` (`m` = cycle-end month; `cost` = purchase from the grid incl. VAT; `sell*` only from buy/sell bills: kWh sold, baht before withholding tax, tax withheld) |
| `billFileIndex` | `['YYYY-MM', …]` months that have a stored bill file |
| `billFile:YYYY-MM` | `{ name, type, size, dataUrl, importedAt, method, parsed }` — only PDF / PNG / JPEG / WebP / GIF data URLs are restored or opened (`SAFE_BILL_TYPE`, `safeBillBlob`) |
| `deyeCfg` | `{ dc, appId, appSecret, loginType, login, pwHash, deviceSn, stationTz, measurePoints, token, tokenExp, firstDate, autoSync, mode, lastSync, chunk, endMode, emptyDays }` |
| `deyeLastSample` | Sample rows/raw item when column detection fails (for debugging) |
| `syncFolder` | `FileSystemDirectoryHandle` of the picked `deye-data` folder |
| `syncFolderSeen` | `{ relativePath: 'size:lastModified' }` already-imported files (bill PDFs: marked when saved or skipped one by one — `markBillSeen`) |
| `ui:welcomeDismissed`, `ui:welcomeHide` | Welcome modal flags |
| `syncFolderInfo`, `syncFolderLast` | `{ path, lastRun }` from the script's `_folder.txt`; `{ at, cnt, files }` of the last `folderSync` — both feed the status box of the settings modal |
| `autoBackup` | `{ at, file, days, size }` last automatic backup written to `deye-data/_backup` |
| `manualBackup` | `{ at, days }` last "Backup ทั้งหมด" download |
| `summaryQueued` | `{ 'YYYY-MM': isoTime }` bill months whose monthly e-mail was already queued automatically (`autoQueueSummaryOnce`) |
| `ftAuto`, `pvSite`, `pvSiteFile`, `irrCache` | Ft-auto flag, PR site settings (form / `_site.json`), cached irradiance |

`pwHash` is `sha256(password)` lowercase hex (DeyeCloud requirement); the plain password is never stored. The hash itself is accepted by `/account/token`, so it is password-equivalent — `deyeCfg` (appSecret, pwHash, token) sits in IndexedDB in plain form and the script config holds the same values: keep both private.

Writes: `dbPut/dbDel/dbClear/settingsPut` resolve on `transaction.oncomplete` (`txWrite`) and reject on error/abort. Failures increment `dbWriteFails` and show a red warning in `#db-status` (`noteDbWriteFail`); `saveDayRows` returns `notSaved` and backup restore reports the count.

### Backup

| Function | Format | Contents |
|---|---|---|
| `exportSettingsBackup()` | JSON v2 (`DeyeSolarInsightSettingsBackup`) | systemInfo, tariff, histBills, actualBills, billFiles, `extra` = { ftAuto, pvSite, summaryQueued } (v2.2.21) |
| `exportFullBackup()` | NDJSON v3, gzip-streamed (`.ndjson.gz`) | line 1: header `{type:'DeyeSolarInsightFullBackup', version:3, dayCount, …settings}`; each next line: `{"day":{date, cols, source, keys, data}}` (table form, one row array per sample) |
| `importSettingsBackup(files)` | reads both formats line by line (`backupLines`) | parses and validates every NDJSON line first (truncated/corrupt file → error, nothing changed), then applies settings, restores bill files, merges days via `saveDayRows` |

`buildFullBackup(onProgress)` returns `{ blob, ext, stamp, days }` and is the only place the file is produced; `exportFullBackup` downloads it, `autoBackupToFolder(handle)` writes it to `deye-data/_backup/solar-insight-auto-backup-YYYY-MM-DD.ndjson.gz` when the last automatic backup is ≥ 7 days old (`AUTO_BACKUP_EVERY_DAYS`), then deletes all but the 3 newest files matching `AUTO_BACKUP_RE` (user-made backups are never touched). It needs `readwrite` permission on the folder handle: `askBackupPermission` requests it at the start of a user-initiated `folderSync` (once per page load, only when a backup is due); without it the sync still works and `autoBackupToFolder` returns `{written:false, why:'no-permission'}`. `updateBackupStatus` shows the age of the newest backup in the header (red when none or > 30 days). The app also calls `navigator.storage.persist()` at start.

Restore (`importSettingsBackup`): bills are merged by month — months present in the file take the file's values, other months already in the app are kept (before v2.2.21 the whole list was replaced, so restoring an old backup lost newer bills). `extra` is optional (older backups have none).

Never build the full backup as one string — browsers throw `Invalid string length` with a few months of data. Never include `deyeCfg` in backups.

## 7. Daily Summary: `calcSum(rows, date)`

Main outputs: `solar, load, imp, exp, onPeakImp, offPeakImp, costOn, costOff, costTotal, socMin, socMinT, socEmptyT, socPreDayEmptyT, socDayChargeT, socNoRecharge, socUpSum, chg, dis, pv1, pv2`, temperature stats/bands, voltage/current stats.

- TOU is active when `date >= CFG.touStart`; before that, whole-day flat rate.
- Weekends and verified holidays are off-peak all day.
- Service fee is prorated as `P.srv / 30.4` in raw cost; VAT 1.07. Ft per day = `ftForDate(date)`; pre-TOU rate = `flatRateFor`.
- `selfP` (on-peak self-sufficiency) uses rows 09:00–22:00 inclusive, matching `onPeakImp`.
- `sellKwh/sellCost` from `calcSum` are overwritten by `applyClipEstimates` (single P90 method used by every tab).
- `socUpSum` = sum of SOC increases during the day, used for the battery capacity estimate (`chg ÷ socUpSum/100`).
- Rows are sorted by time on import; `calcSum` assumes chronological rows. `parseXLSX` rewrites every time cell to zero-padded `YYYY-MM-DD HH:MM:SS` because the whole app reads the time at string positions 11–16. `saveDayRows` drops duplicate timestamps inside one file (last row wins).

## 8. Battery Empty Time

- Same-day empty time is recorded only after daytime recharge above the recharge threshold (default 25%).
- Early-morning empty before recharge is stored as `socPreDayEmptyT`; `carryNextDayBatteryEmpty(days)` carries it back to the previous day only when it is before 09:00.
- **No-recharge day** (cloudy): if the battery never recharged above the threshold but SOC ≤ empty threshold between 09:00–22:00, `socEmptyT` = that time and `socNoRecharge = true` (heatmap shows a red ✕, status "แบตไม่ได้ชาร์จทั้งวัน").
- `batteryEmptySortVal(s)` returns a sortable hour value (after-midnight = 24+, no-recharge days keep their real hour). Use it (or `batteryEmptyDec(summary)`) instead of re-parsing times.
- Empty before 22:00 during TOU is a warning (still on-peak); 22:00 or later is OK cost-wise.

## 9. Bill Calibration

Functions: `computeCycleCalibrations(validBills, P)`, `applyCalibration(summary, dateStr)`, global `CYCLE_CALIBRATION`. `getCycleKeyForDate(date, billDay)` maps a day to its cycle-end month (bill day 15: 2026-05-14 → 2026-05, 2026-05-15 → 2026-06).

```text
coverage        = inverter days in cycle / days in cycle
EstimatedBill   = Σ RawCost(day, billFt)            (days with data)
BillRatio       = ActualBill × coverage / EstimatedBill
CalibratedCost  = RawCost(day, billFt) × BillRatio  → isBilledOverride = true
K_normal        = BillNormal_kWh × coverage / InverterImport_kWh   (pre-TOU days only)
K_on / K_off    = BillOn/Off_kWh × coverage / InverterOn/Off_kWh   (TOU days only)
```

**v2.2.19 — additive "meter-only load" model (replaces K for costs/projection):**

```text
hiddenW(cycle)  = (Σ bill kWh × coverage − Σ inverter import) / Σ hours of covered days × 1000
RawCost(day)    = ((on + W·13h)·(P.on+ft) + (off + W·11h)·(P.off+ft)) ·1.07   TOU weekday
                  (off + W·24h)·(P.off+ft)  TOU off-day · (imp + W·24h)·(P.flat+ft)  pre-TOU   (+ service fee)
activeW         = max(0, median of the latest 3 cycles with coverage ≥ 0.9) → projection of unbilled cycles
hiddenW used in costs is clamped ≥ 0 (raw per-cycle w is kept in cycW for the ⚖️ card)
noSolarBaseline = (load + max(0,W)·24h) × tiered rate …
partial day in a billed cycle: costTotal = fullDayAvg = ActualBill × coverage / full days  (v2.2.20)
                → Σ days of a fully covered billed cycle = ActualBill
```

- Evidence (this house, MEA bills Aug/Sep 2569 vs DeyeCloud data): K_on 3.15 / 2.13 and K_off 1.14 / 1.20 swing, but hiddenW = 54.8 W and 55.0 W. BillRatio with the additive model ≈ 0.99–1.05.
- `computeCycleCalibrations` returns `hiddenW`, `gap` per cycle and `activeW`, `wHist`, `cycW`; K-factors are still computed and shown for reference and used only when no bill has a kWh breakdown.
- Card ⚖️ "Inverter vs มิเตอร์จริง" (`renderMeterGap`) lists bill vs inverter kWh and W per cycle.
- 15 Oct 2569: new bidirectional meter (export enabled, not yet selling). While exporting, a meter-only load is fed by the exported power, so meter export ≈ inverter export − W.

- Only bills with a kWh breakdown AND `coverage ≥ 0.9` enter `kHistory`; cost-only bills still drive the override.
- `activeK` = average of the latest 3 K sets when their range ≤ 0.10, else the latest. Projected days get `isProjectedOverride = true`.
- `billSolarStatus(bill)` → `post` (cycle starts on/after `startDate`), `partial` (overlaps), `pre`. Only `post` bills are "after solar" in the before/after chart; only `pre` bills are baselines.
- Inverter kWh in the summary (`imp`, `onPeakImp`, `offPeakImp`) are never altered. Since v2.2.27 the buy cards show the meter-side kWh below; charts, self-sufficiency and analysis rows still use the inverter values.

**v2.2.27 — meter-side kWh (`meterOnKwh`, `meterOffKwh`, `meterKwh`, `meterKind` set by `applyCalibration`):**

```text
meterParts(orig, date)     = per tariff period: inverter kWh and hours   TOU weekday on 13 h / off 11 h · TOU off-day off 24 h · pre-TOU norm 24 h
day part (before scaling)  = inverter kWh + W × hours                    W = hiddenW of the cycle
billed cycle, bill has kWh : f = bill kWh × coverage ÷ Σ day parts       meter kWh of day = day part × f        meterKind 'bill'
                             (bill On+Off: f per period · bill Normal only: one f for all parts · Σ parts = 0 → bill shared by hours)
                             incomplete day = cycle average per full day (like its cost) → Σ days of a fully covered cycle = bill
  TOU bill (On+Off, no pre-TOU day): cost of day = (meterOn×(P.on+ft) + meterOff×(P.off+ft) + srv/day) × VAT × ratio,
                             ratio = bill × coverage ÷ ((billOn×(P.on+ft) + billOff×(P.off+ft)) × coverage + srv share) × VAT
  other billed cycles      : cost path unchanged (v2.2.19 formula above)
unbilled cycle             : meter kWh = day part with W = gapWOf(eraW, cycle)                                     meterKind 'est'
no adjustment              : meter kWh = inverter kWh, meterKind ''
```

- Old / new meter: `CFG.meterChange` (systemInfo `meterChange`, '' = never). `meterEraOfCycle(key)` → 0 old, 1 new, null for the cycle that contains the change (not used to learn). `eraW[era] = {w, keys}` = median W of the latest 3 qualifying bills of that meter; `gapWOf(eraW, cycle)` uses the cycle's own meter and falls back to the other one while it has no bill. `CYCLE_CALIBRATION.activeW` / `wUsedKeys` describe the current cycle (display only). Without `meterChange` everything is era 0 and equals the previous behaviour.
- `aggregateDays` adds `meterOnKwh`, `meterOffKwh`, `meterKwh` (falling back to inverter kWh for a summary that was not calibrated) and `meterBillDays` / `meterEstDays`; `meterMark(agg, rawKwh)` renders the red `*` with the inverter value in its tooltip, `meterDayNote` the Day-tab sub line.

## 10. ROI and Simulation

### ROI (`calcROI`)

Real sale income (v2.2.24): `saving/day = max(0, noSolarBaseline − actualCost) + realSellRate().perDay`. `billSellNet(b) = sellAmt − sellWht` (money received). `realSellRate()` sums `billSellNet` over the buy/sell bills from the first one with a real sale to the latest (later zero-sale cycles count, earlier registered-but-not-selling cycles do not) and divides by the days of those bill cycles. Bills without `sell*` fields give 0, so the formula is unchanged for everyone else. The first selling cycle usually starts mid-cycle, so the rate starts low and improves with more bills. `buildMonthlySummary` adds the cycle's `billSellNet` to `saving` and to the cumulative payback. The per-day `sellKwh/sellCost` in summaries remain inverter-based estimates; the card on screen replaces them where a bill exists (next paragraph).

Sell card (v2.2.26, estimate added in v2.2.27): `sellBills()` is the one list of bills that count as a real sale (shared with `realSellRate`). `sellByDay()` returns `Map(date → {kwh, baht, kind:'bill'|'est', bill?, ratio?})`: each such bill is split over the days of its cycle that exist in the app, `share = bill × day.s.exp ÷ Σ exp of the cycle` (kWh from `sellKwh`, baht from `billSellNet`; equal split if the inverter exported nothing; shares of a cycle add up to the bill). Days of cycles after the first sale cycle that have no sale bill are estimated (`kind:'est'`): `kWh = day.s.exp × ratio`, `ratio = Σ sellKwh ÷ Σ inverter exp` and `baht = kWh × Σ billSellNet ÷ Σ sellKwh` over the latest 3 sale bills with a real sale and ≥ 90 % of their cycle in the app. `sellCard(dayObjs, agg)` returns what the card shows for any list of days: the map's value where it has one, the `(if)` estimate `(exp + clipKwh) × P.sell` for the rest (days before selling began), plus `n = {bill, est, if}` day counts that drive the label. With no real-sale bill it returns exactly the old numbers and `sellCardHtml` emits the old markup. `sellCardHtml(card, subLine)` builds the card for Week / Bill cycle / Year / All-time; the Day tab uses `sellByDay().get(date)` and rewrites the static label `#cSellLbl` only when its text has to change. ROI simulation (`estimateSellProjection`) is not affected.

```text
days            = full (non-partial) days, latest ≤ 365
baseline(day)   = noSolarBaselineMap: per bill cycle, monthLoad = avgLoad × cycleDays,
                  energy = tiered(monthLoad) [≤150 × t1, 151–400 × t2, >400 × flat],
                  (load × (energy/monthLoad + ft) + srv / cycleDays) × 1.07
Saving/day      = max(0, avg baseline − avg costTotal)
Investment      = solar + tou − taxDeduction × taxRate
Nominal months  = Investment / (Saving/day × 30.4)
Discounted      = discountedPaybackMonths(Investment, monthlySaving, r, g, d):
                  first m where Σ saving × (1+g)^m × (1−d)^m / (1+r)^m ≥ Investment
                  r = discount (inflationRate), g = escalationRate, d = degradationRate (monthly-converted)
```

Replacement costs (inverter/battery) are not modelled.

### Saving table (v2.2.28, `cycleSavings` / `renderSavingTable` → `#savingRows`)

```text
rows            = post-solar bills (billSolarStatus 'post') with ≥ 50 % of the cycle's days in the app
used kWh        = mean over full days of (load + hiddenW × 24 h) × days of the cycle
net paid        = bill cost − billSellNet(bill)
no-solar cost   = cycleBaseline(y, m)                 saved = no-solar − net   % = saved ÷ no-solar
baht/kWh        = net ÷ used                          no-solar baht/kWh = no-solar ÷ used
pre-solar       = Σ cost ÷ Σ kWh of 'pre' bills that carry kWh, else of the 12-month base table (histBills)
```

Purpose: bills of different months cannot be compared directly because usage differs; both figures are worked out on the cycle's own usage. The pre-solar baht/kWh comes from real bills and is the check on the assumed no-solar cost. The history chart next to it still compares the same calendar month before/after and says it is not adjusted for usage.

Layout (v2.2.30): the overview is three groups under `.an-sec` headings — saving (saving table + before/after chart, both `.an-wide` = full row), payback and remaining cost (ROI with the battery simulation `#simBox` at its end, on-peak after battery empty, meter gap), system health (production, battery cycles, trend, PR full row). A card with a wide table or chart must be `.an-wide`; a grid cell is only ≥ 290 px.

Source tags (`.src-tag`): every analysis card title says whether its numbers are measured (inverter), from the bill, an estimate or an assumption.

### Simulations (directional)

Removed in v2.2.28: the optimizer simulation (fixed 50 % recovery, nothing measured behind it) and the "if I could sell" payback (`estimateSellProjection`; real sale income is in the ROI since v2.2.24).

```text
Battery 16:   ExtraUsable = (16 − battKwh) × (1 − empty%) ; Storeable = min(export + clipKwh, ExtraUsable) × 0.9
              TOU working day → offsets on-peak import first, then off-peak ; else off-peak/flat
```

### P90 Clipping (`applyClipEstimates`, `dayClipKwh`)

P90 per hour is built once per refresh from all full days (`buildP90Profile`). A sample counts as clipped when solar > 200 W and (SOC ≥ 95% and not charging, or charging at the max-charge limit). `clip = min(P90 − solar, 1.5 kW) × Δt`, capped at 5 kWh/day. `renderHourlyAnalysis` caches its P90 in `_p90Cache` keyed by `_dataGen` + day count + first/last date.

### Battery Cycle / Health

```text
EFC/day = (charge + discharge) / (2 × battKwh nominal)   (v2.2.20: nominal capacity, like the maker's cycle rating; partial days included — their throughput is real)
capacity estimate/day = chg / (socUpSum / 100)   (days with socUpSum ≥ 30) ; median of latest 30 vs first 30
```

Self-sufficiency for any period = `(ΣLoad − ΣImport) / ΣLoad` (`selfOf`). WoW/MoM/YoY compare **average cost per day**.

## 11. DeyeCloud Integration

| Item | Detail |
|---|---|
| Base URLs | `eu1-developer.deyecloud.com` (EU/Asia-Pacific), `us1-…`, `india-…` |
| Token | `POST /v1.0/account/token?appId=` with `appSecret`, `email`/`username`, `password` = sha256 lowercase; valid ~60 days |
| Device | `POST /v1.0/station/listWithDevice` (deviceType INVERTER) → `deviceSn`, `regionTimezone` |
| Measure points | `POST /v1.0/device/measurePoints` → filtered by `MP_WANT` / `MP_SKIP` (~27–32 of ~65–95 points) |
| History | `POST /v1.0/device/history` `{deviceSn, granularity:1, startAt, endAt, measurePoints}` |

Observed API behaviour (keep these workarounds):

- Direct browser calls from `file://` are blocked by CORS → folder mode with the helper script is the practical default.
- `endAt` is **required** even for `granularity: 1`; the app/script try `endAt = startAt` then `endAt = next day` and remember the working mode (`endMode`).
- `"list too long"` when requesting many measure points → request in chunks; chunk size starts at 20 and halves on that error (observed working size: 5). Parts are merged by `collectionTime` (`mergeDeyeParts`).
- Detailed history is available for ≈ 90 days only; older days return an empty `dataList`.
- Login errors come back as HTTP 200 with `success:false` and a JSON string in `msg` (e.g. `Incorrect password`).
- Items carry `key`, `name`, `unit`, `value`; `deyeHistoryToRows` builds XLSX-like column names (`name(unit)` and split-camel `key`) so `detectC` works unchanged. Timestamps are converted to the station time zone.

### Helper script (`deye-sync.ps1`)

- Reads `deye-sync.config.json` next to it: `{ dc, appId, appSecret, loginType, login, passwordSha256, deviceSn, startDate, outDir: 'deye-data', maxDaysPerRun: 400 }`.
- Interactive login retry: on failure it asks for email/username + password (hidden), hashes it and saves the working login back to the config.
- `Get-DaysToFetch`: every missing day since `startDate`, the newest existing day, and (v2.2.21) any day in the last 80 days whose file was saved on or before its own date (`Test-PartialFile` reads `savedAt` from the first 400 bytes) — a morning run only holds part of that day, and before this a failed re-download left it half a day for ever. `-Plan` prints that list (`PLAN <date>` lines) and exits without any network call.
- Measure points are requested 5 per call (`$script:chunk`, config `chunk` overrides; still halved on `list too long`). Before v2.2.21 every run started at 20 and halved twice — those two refused calls were the `TerminatingError` lines in the transcript of every healthy run. The `endAt` order (same day, then next day) is unchanged.
- Re-download protection: for a day in the last 7 days whose file already exists, a reply with fewer measure-point groups than the file holds is not saved (warning in `_status.json`, retried next run).
- `apiBase` in the config replaces the DeyeCloud base URL — used only by `tools/check.js`, which runs the real script against a fake DeyeCloud on 127.0.0.1. A day older than 2 days with no data goes to `deye-data/_nodata_pending.txt` (`date firstRunDate`); only when a run on a later date also gets no data is it moved to `_nodata.txt` and skipped from then on (one empty reply can be a DeyeCloud hiccup).
- Measure points are requested in groups; an empty group no longer stops the remaining groups (`continue`, same in the app's `deyeFetchParts`).
- Failure alert (v2.2.21): `failStreak` in `_status.json` counts failed runs in a row. On the 2nd failed scheduled run, and every 7th after that, `Send-FailAlert` e-mails `summaryTo`/`gmailUser` over Gmail SMTP (config `"alertOnFail": false` disables it). The app additionally warns in `folderSync` when `_status.json` is ≥ 3 days old (task deleted, folder moved).
- Every run writes `deye-data/_status.json` = `{time, ok, auto, saved, failStreak, message, warnings[]}` (Gmail/summary failures are warnings). The main body is wrapped in try/catch/finally so a scheduled run always closes the transcript; `folderSync` reads the file and alerts when the last run failed or warned.
- Output: `deye-data/deye_YYYY-MM-DD.json` = `{type:'deye-history', date, deviceSn, tz, savedAt, parts:[<raw API responses>]}`.
- Switches: `-Auto` (scheduled run: no prompts, transcript to `deye-data/_sync.log`), `-Install` (Task Scheduler task "Solar Insight - Deye sync", daily 07:00, `StartWhenAvailable`), `-Uninstall`, `-Gmail` (set up / change Gmail for MEA e-bills, fetch bills, then exit). `deye-sync-schedule.cmd` calls `-Install` (or `-Uninstall` with `/remove`); `deye-sync-gmail.cmd` calls `-Gmail`.
- **MEA e-bills from Gmail (v2.2.9, optional)** — runs before the Deye login, wrapped in try/catch so a bill failure never blocks the inverter sync (and vice versa):
  - Config keys: `gmailUser` (`null`/absent = ask once on the next interactive run; `''` = disabled), `gmailAppPasswordDpapi` (`ConvertFrom-SecureString` = Windows DPAPI, bound to this user + PC), optional `billQuery` (default `from:ebill@mea.or.th has:attachment`) and `billMonthsBack` (default 13; search uses `after:` = `startDate` − N months).
  - Hand-written IMAP over `SslStream` (TLS 1.2, `imap.gmail.com:993`, byte-level reader for `{n}` literals): `LOGIN` → `LIST` (pick the `\All` mailbox, else INBOX) → `EXAMINE` (read-only) → `UID SEARCH X-GM-RAW` → `UID FETCH n BODY.PEEK[]` (does not mark as read), max 100 mails per run.
  - MIME: the raw message is decoded as Latin-1; every part whose headers mention `application/pdf` / `.pdf` with `base64` encoding is decoded and kept only if it starts with `%PDF-`. Saved as the attachment filename (`SIGN_<invoice>.pdf` for MEA) or `mea_bill_<uid>.pdf`; existing files are not overwritten.
  - Processed mails: `deye-data/bills/_fetched.txt` (`UIDVALIDITY:UID` per line).
- Uses `InvariantCulture` for dates (Thai Windows uses the Buddhist calendar).
- Edit `deye-sync.ps1` only, then run `node tools/embed-ps1.js` (or `release.cmd`), which copies it into the embedded template `#deyeSyncPs1` in `app.html`. `tools/check.js` fails when the two differ. Keep the script plain ASCII (Windows PowerShell 5.1).

### Sync settings modal (v2.2.22)

`openDeyeModal` → `renderDeyeStatus` → `deyeSetupState()` = `{ ready, folder, account, direct, scriptLastRun, scriptStaleDays, lastImport }`. The status box at the top is the whole UI for a set-up user ("ready — nothing to do" + sync button); the 4-step first-time setup (`<details id="dySetup">`) opens by itself only when no folder is connected. Rules:

- Every field has `onchange="autoSaveDeyeForm()"` (read form → `saveDeyeCfg`). There is no Save button; the password box is cleared after hashing and an empty box keeps the stored hash.
- `loadDeyeConfigFile(files)` fills `deyeCfg` from the script's `deye-sync.config.json` (BOM tolerated; Gmail keys are never copied into the browser). This is the recovery path for `deyeCfg`, which is deliberately not in backups.
- `defaultDeyeMode()` is `folder` unless the app is served over http(s) from a non-local host: from `file://` the browser blocks direct DeyeCloud calls, so "direct" must not be offered as the recommended way.
- `pickSyncFolder` → `resolveDataFolder(h)`: if the user picks the app folder, its `deye-data` sub-folder is used. `pickFolderAndSync` (the button) runs `folderSync` right after picking.
- Element ids `dyDc dyAppId dyAppSecret dyLoginType dyLogin dyPassword dySn dyFirstDate dyMode dyAuto` must all exist in the DOM at all times: `readDeyeForm` reads every one and a missing checkbox would be saved as `false`.

### Folder sync (`folderSync`)

Uses `showDirectoryPicker` (Edge/Chrome). The handle is stored in IndexedDB; permission may need re-granting per browser session (`requestPermission` on a user click). Reads `.json` and `.xlsx` in the folder and one sub-level, skips `config`/`backup` names, tracks imported files in `syncFolderSeen`. PDFs inside a `bills/` sub-folder (up to two levels) go to `queueFolderBills`: each is parsed with `readBillFile`; if `actualBills` already has the same month with the same total (±0.01) the PDF is only attached (`billFile:YYYY-MM`, silent), otherwise it is queued for the review modal, oldest month first. A queued bill is marked seen only when it is saved or skipped individually (`markBillSeen`); closing the page or "skip all" leaves it to be offered again on the next sync. Not marked when pdf.js could not load (offline). Duplicates in one batch (same month + total) are asked once. `folderSync({handle})` accepts a handle directly (used by tests).

## 12. Bill Import

**MEA buy/sell layout (v2.2.23)** — bills for customers registered to sell solar power (`parseBillText` → `kind:'bill-netting'`, checked before the receipt test because the page footer contains the word "ใบเสร็จรับเงิน" in a department name and the title is "ใบแจ้งเลขที่", not "ใบแจ้งค่าไฟฟ้า"):

- recognised by `รายการซื้อไฟฟ้าจาก กฟน` + `หน่วยเข้า`; month from `ประจำเดือน MM/YY`
- purchased kWh = the line before `( หน่วยเข้า )`: `<prev> <now> - On : 27 / Off : 199` (or a single number for a non-TOU rate); sold kWh = the line before `( หน่วยออก )`
- `cost` = first amount after `รวมค่าไฟฟ้าเดือนปัจจุบัน`. Never `ยอดรวมค่าซื้อไฟฟ้าจาก กฟน.` (adds unpaid previous bills) and never the netting row (purchase − sale): calibration compares `cost` with grid import, so it must be the purchase side only
- two columns are merged on one text line (purchase left, sale right), so amounts are taken by position after their label, not "last number on the line"
- the withholding-tax certificate (`*_WHT.pdf`, "50 ทวิ" + "ภ.ง.ด.") is `receipt-other`. A document already identified by its text (`p.kind` set) is not sent to OCR
- sanitized copies of both variants (no sale / sale + arrears) are the fixtures in `tools/check.js`; when MEA changes the layout again, capture the text with `pdfLines`, replace every name, number and amount, and add it there before touching the parser

- `📄 จากไฟล์ PDF / รูป` → `importBillFiles` (receipts are skipped with a status message) → `readBillFile`: PDF text via pdf.js 3.11.174 (lines rebuilt by y-position); if fewer than 2 fields are found, page 1 is rendered and OCR'd with Tesseract.js 5.1.1 (`tha+eng`). Images go straight to OCR. Libraries load on demand from jsDelivr.
- `normBillText` also repairs MEA PDF text: `ำา`/`ํา` → `ำ` and duplicated Thai combining marks (pdf.js output of MEA bills).
- MEA also e-mails **receipts** (`ใบเสร็จรับเงิน / Receipt / Tax Invoice`, files `SIGN_00169…pdf`) after card payment. `parseBillText` returns `kind:'receipt'` (row `dd/mm/yyyy invoiceNo units charge VAT amount [penaltyDays penalty] Ft`) or `kind:'receipt-other'` (e.g. the TOU meter-change fee). `queueFolderBills` and `importBillFiles` always skip both kinds (`isReceipt`) — receipts lack the On/Off split and are duplicates of the invoice. Verified on 18 invoices + 18 receipts (03/2568–08/2569): every receipt matched its invoice.
- Same month + same total already saved → the **invoice is authoritative** (v2.2.13): kWh fields the parser actually read replace the stored ones (v2.2.20: an unread field is never deleted; the other meter type's fields are removed only when this invoice's own type was read completely — TOU: both On and Off, normal: units), `ft` updated, and the stored file is replaced if it was a receipt or another file — silently. Fixes bills that were saved from receipts earlier.
- The script writes `deye-data/_folder.txt` (line 1 = full folder path, line 2 = last run `yyyy-MM-dd HH:mm`); `folderSync` stores it as `syncFolderInfo` and the bill window shows it, with a warning when the last run is > 2.5 days old (helps spot a folder handle that still points to an old location). Bill seen-keys carry a version suffix (`BILL_SEEN_VER`) so all folder bills are re-read once after a parser change.
- MEA e-Invoice layout (verified on real 03/2568–08/2569 bills; TOU bills list `จำนวน On Peak N หน่วย` / `Off Peak N หน่วย`, holidays are included in Off Peak): month from `บิลประจำเดือน MM/YY`; data row `<invoice 11 digits> <dd/mm/yy> <last> <prev> <kWh> <type> [multiplier] <Ft>` gives kWh and Ft; Normal units also from `ค่าพลังงานไฟฟ้า … จำนวน N หน่วย`; total from `รวมค่าไฟฟ้าเดือนปัจจุบัน`. Units for On/Off/Holiday prefer a number followed by `หน่วย`/kWh after the keyword.
- `parseBillText` normalises Thai digits, then finds: cycle-end month/year (Thai month names, BE/CE years), On/Off-peak/Holiday units (Off-peak includes Holiday), Normal units, Ft (|value| < 3 with decimals), total amount (prefers "current month electricity" totals).
- **Bill window (v2.2.12)**: `openHistModal` shows `actualBills` as a read-only list (year rows, Normal or `On · Off` kWh, Ft, total, status badge, 📎/✏️/🗑️), a summary (`renderBillSummary`: counts, rows with missing data via `billMissing`, months without a bill up to the last read cycle) and a collapsible estimated baseline (`histBills`, `renderBaseBills` / `saveBaseBills`). There is **no draft mode** any more: `confirmBillReview`, `deleteBill`, `clearHistBills`, `saveBaseBills` write to settings immediately and call `rerenderAll()`.
- One editor modal (`#billReviewModal`) for three modes in `billReviewCur.mode`: `review` (queue from Gmail folder / files, progress `ใบที่ i / n`, skip / skip-all), `edit` (`openBillEditor(key)`; changing the month moves the bill and its stored file) and `new`. Meter type radio (`setBillType`) shows either Normal or On/Off fields and clears the other on save; default from parsed values, else `billCycleStartStr(y,m) >= CFG.touStart`. Empty required fields get `.br-miss`. Saving onto an existing month replaces it (confirm in edit/new mode, warning text in review mode).
- The original file is stored as a data URL under `billFile:YYYY-MM`.

### Insights (v2.2.16)

- `calcSum` adds `onPkMornKwh` / `onPkEveKwh` / `onPkBattKwh` (+ `onPkEveT`, `onPkMornEndT`) on TOU weekdays: grid-import deltas between 09:00–22:00 classified by the SOC of the previous row (≤ empty threshold + 1 = "empty") and whether the battery was already recharged that day (same rule as `socDayChargeT`). Morning = empty since the night, evening = empty after recharge.
- `renderOnPeakInsight` (Analysis → Overview): last 30 days scaled to 30.4 days; suggested night hold SOC = empty% + avg morning kWh ÷ battery kWh ÷ 0.95 (rounded up to 5%); extra battery = P80 of evening kWh ÷ usable fraction.
- PR is **DC-side** (`C.solar` = total DC input power, before inverter losses ≈ 3–4%): thresholds good ≥ 0.78 / warn ≥ 0.68, label "PR (DC) … ปกติ 78–88%". Azimuth + rotation is wrapped to −180..180 (`wrapAz`); days Open-Meteo cannot complete are retried at most hourly (`_irrTried`).
- `renderPRInsight`: hourly `global_tilted_irradiance` from Open-Meteo (`archive-api` for older days, `api` with `past_days=14` for recent), cached in settings `irrCache` keyed by `lat,lon,tilt,az` (`pvSite`, default = central Bangkok — never commit a home location). Values at hh:00 are means of the previous hour → stored at hour hh−1. Daily PR = Σ actual Wh ÷ Σ (GTI × kWp) over hours with GTI ≥ 100 W/m², ≥ 48 min of data and not curtailed (same clip rule as `calcSum`); needs ≥ 2 hours and ≥ 0.8 kWh expected. Shows PR 7d / 30d / first period, 7d vs previous 30d change (≤ −5% → cleaning hint), string-2/string-1 energy ratio, and a Chart.js line of daily PR + 7-day mean.
- PR faces (v2.2.17): `parseStringSpec` reads `CFG.strings.aSpec/bSpec` (e.g. `5 West`, `3 South + 2 West`; Thai direction words too) → panels per azimuth per string; one Open-Meteo request per azimuth (+ `pvSite.rot` house rotation, single `tilt`). Irradiance cache `irrCache.days[date][az] = [24]`. Expected Wh/h = Σ panels × Wp/1000 × GTI(face); per-string PR uses `C.pv1`/`C.pv2` against that string's own faces.
- Monthly e-mail dashboard (v2.2.18): one-page table-based HTML (inline styles, 640 px) with KPI tiles, two Chart.js charts rendered off-screen to PNG (`chartPng`, white background) and saved as `_outbox/summary_YYYY-MM_<cid>.png`, referenced as `cid:bills` / `cid:daily`; the script attaches them as `LinkedResource`s of an HTML `AlternateView` and moves HTML + PNGs to `_outbox/sent`. Energy-source bar and payback bar are pure HTML tables. Right-click ✉️ previews with the images inlined as data URLs.
- `deye-data/_site.json` (`{lat,lon,tilt,rot}`, private — `deye-data/` is git-ignored) is read by `folderSync` into settings `pvSiteFile` and used as the PR site default; values saved in the PR card override it.
- Monthly e-mail (v2.2.17): `buildMonthlySummary(y,m)` (bill, no-solar baseline for the cycle via `noSolarBaselineMap` scaled to the full cycle, previous month / same month last year, energy totals, on-peak-after-empty, PR, cumulative saving vs `roiCost`) → `queueMonthlySummary` writes `_outbox/summary_YYYY-MM.html` through the stored folder handle (`requestPermission({mode:'readwrite'})`). Auto only from `confirmBillReview` (new/review mode) when `shouldAutoSummary` = latest bill, not pre-solar, cycle ended < 60 days ago; manual via ✉️ per row (right-click = preview). Script `Send-Summaries`: `System.Net.Mail.SmtpClient` smtp.gmail.com:587 SSL with the DPAPI App Password, subject from `<title>`, to `summaryTo` (default `gmailUser`), then moves the file to `_outbox/sent`.
- Ft: `getP().ft` = `effectiveFt(manual)` → latest bill's `ft` when `ftAuto` (settings, default true); the `cfgFt` input is disabled and labelled with the bill month. Historical days use `ftForDate` (see §5).

### Light / dark mode (v2.2.11)

- `<html data-theme="light|dark">` is set by a tiny inline script in `<head>` before first paint: `localStorage.solarTheme`, else `prefers-color-scheme`. Toggle: `toggleTheme()` (button `#themeBtn`) → saves, updates `Chart.defaults`, then `refresh()`.
- Light palette = `[data-theme="light"]` overrides of the CSS variables plus a few rules for hard-coded dark backgrounds. Inline `style="color:#…"` accents used in generated HTML are darkened with attribute selectors (`[style^="color:#fbbf24"]`, `[style*=";color:#fbbf24"]`, …).
- Charts: a global Chart.js plugin `themeAdapt` (`beforeInit`) rewrites light-on-dark tick/legend text colours and white grid lines in `options.scales` / legend / title when the theme is light (`_themeWalk`). Canvas-drawn bar labels call `currentTheme()`.
- New chart code: prefer `var(--…)` in HTML and theme-neutral colours, or check `currentTheme()`.

## 13. Heatmaps, Charts and Render Flow

- Monthly tab: self-sufficiency, battery-empty, problem-day and daily-cost calendar heatmaps. Yearly tab: the first three (uses `d.date`; summaries have no `date` field).
- `socTimeColor`: before 21:00 red, 21:00–21:59 orange, 22:00–23:59 green, after midnight / not empty dark green; no-recharge days sort as early (red) and show ✕.
- The Year view groups by calendar month (labelled); the Month view and bills use billing cycles.
- `mkChart` destroys an existing chart before creating; bar value labels are automatic for non-timeY bars.
- `switchTab(t)` sets `currentTab` and calls `renderVisibleTab(t)`; `openHowTo(id)` closes modals, switches to `R` and opens the `<details>` section.

## 14. Known Risks and Technical Debt

| Risk | Notes |
|---|---|
| Single large HTML file | Easy to run, harder to maintain. Period totals were unified in v2.2.25 (`aggregateDays`, §4); the chart/legend code of the Week / Month / Year / All-time renderers is still four near-copies |
| Split-day clipping (fixed v2.2.30) | `mergeSplitDays` now also merges `clipKwh`, so the Week and Month "ขายไฟ(if)" cards count the clipping of both dates of a `CFG.splitDays` pair like the Year and All-time tabs |
| DeyeCloud API changes | Workarounds in §11 are empirical; quotas/rate limits may be introduced by Deye |
| ≈ 90-day API history | Users must keep `deye-data/` and full backups |
| Helper script is Windows-only | macOS/Linux users use XLSX import |
| CDN dependency | Chart.js, SheetJS (and pdf.js/Tesseract for bill import) need network unless cached; all pinned with SRI (`integrity`, `SCRIPT_SRI` for on-demand loads) — updating a version means updating its hash. pdf.js 3.11.174 runs with `isEvalSupported:false` (CVE-2024-4367); moving to pdf.js ≥ 4.2.67 (ES module) is still open |
| Bill parser heuristics | MEA/PEA layouts vary; always reviewed by the user |
| Holiday list needs annual update | `TOU_HOLIDAYS_BY_YEAR` must be refreshed from the ERC/MEA announcement each year; 2027 is provisional (see §5). The release check fails from October if next year has no list at all |
| Global column map `C` | `calcSum` and several renderers still read the global `C` (set by `getSum`/`renderDay`). Anything that looks at rows of an arbitrary day must use `colsOf(day)` — `getDayProblems` was fixed in v2.2.21; the Analysis simulation and `renderStringComparison` still rely on column names being equal in both formats |
| Rates have no effective dates | Editing a tariff rate re-prices all history. VAT, days per month, the on-peak window and the off-day test are single constants since v2.2.25 (§5), but they too apply to every date |
| Simulation constants are rough | Battery round-trip 90%, 16 kWh target (the optimizer simulation was removed in v2.2.28) |
| Browser storage is local | Clearing browser data deletes saved dashboard data |

## 15. Safe Editing Rules

1. Do not change the IndexedDB schema unless migration is handled.
2. Do not alter `calcSum()` without tracing downstream cards/charts.
3. Do not change calibration without checking the real-bill override, the hiddenW projection (and the K fallback), including `coverage`.
4. Raw inverter kWh must remain raw; adjusted currency values stay marked with `*`.
5. Use `numOr` for numeric settings, `toDate` for date strings, `getSum` for summaries, `aggregateDays` for any total over several days, `selfOf` for period self-sufficiency, `batteryEmptySortVal` for empty-time ordering, and `VAT` / `DAYS_PER_MONTH` / `ON_PEAK_*` / `isOffPeakDay` instead of the numbers.
6. Keep `saveDayRows` as the only write path for imported days (merge + sort + calcSum).
7. Keep the embedded `#deyeSyncPs1` template and `deye-sync.ps1` identical — edit the `.ps1`, run `node tools/embed-ps1.js`.
8. Never commit `deye-sync.config.json`, `deye-data/` or backup files (`.gitignore` covers them).
9. Keep `app.html` single-file unless the user explicitly asks for a multi-file app.
10. Keep README, README.ai, the in-app guide/glossary and the welcome modal aligned.
11. Before claiming a fix is complete, run `node tools/check.js` (see §17) — and for anything that touches cost or import code, the before/after comparison on real data (`release.cmd` does both).
12. A bug fix starts with a failing test in `tools/check.js` that reproduces it on synthetic data; expected numbers are worked out in the test, never by calling the app's own formula.

Syntax check only (also part of `tools/check.js`):

```powershell
@'
const fs=require('fs');const vm=require('vm');
const html=fs.readFileSync('app.html','utf8');
const scripts=[...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*text\/plain)[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
scripts.forEach((src,i)=>new vm.Script(src,{filename:'inline-'+(i+1)+'.js'}));
console.log('SCRIPT_OK scripts='+scripts.length);
'@ | node
```

## 16. Diagnostic Checklist

When a user reports wrong numbers:

```text
[ ] Are startDate, touStart and billDay correct?
[ ] Is the day marked partial?
[ ] Does actualBills have a real cost / kWh breakdown for the cycle, and what is its coverage?
[ ] Is the value raw kWh or adjusted currency (*)?
[ ] Is the date a weekend/holiday off-peak day?
[ ] Is the tax rate set (system cost depends on it)?
[ ] Were two sources (XLSX + API) merged for the same day with different column names?
[ ] Is the browser opened from the same origin/path as before?
```

When automatic sync does not update:

```text
[ ] deye-data/_status.json — ok / message / warnings of the last run
[ ] deye-data/_sync.log — last run time and messages
[ ] Run deye-sync.cmd manually — login OK? "list too long"? "no data" (older than ~90 days / offline)?
[ ] Was the folder moved? Re-pick the folder in ⚙ and re-run deye-sync-schedule.cmd
[ ] Browser folder permission granted for this session (click ☁️)?
[ ] deyeCfg.mode = 'folder' and autoSync on?
```

When documentation changes:

```text
[ ] README.md public scope still matches app.html.
[ ] README.ai.md technical scope still matches app.html and deye-sync.ps1.
[ ] In-app guide, glossary and welcome modal still match README.md.
[ ] No personal paths, credentials, mojibake, internal phase names, or outdated repo URLs leaked.
```

## 17. Tools (`tools/`, Node ≥ 20, no dependencies)

| File | What it does |
|---|---|
| `release.cmd` → `tools/release.ps1` | One command for a release: embed the script → `check.js` → compare installed vs new app on the user's real data → copy into the install folder (previous app kept in `_archive`). `release.cmd /check` runs the checks only. The install folder comes from `release.local.json` (git-ignored): `{ "target": "…\\Solar-Insight", "appName": "solar-insight.html" }` |
| `tools/check.js` | Release gate. Part 1: inline scripts parse, embedded script = `deye-sync.ps1`, script is ASCII, one version number (`APP_VERSION`, the `console.log` line, the script header), holiday table present. Part 2: behaviour tests on synthetic days. `--only <text>` runs matching tests |
| `tools/lib/harness.js` | Loads the main `<script>` of `app.html` into a Node `vm` with a stub DOM, in-memory storage (IndexedDB absent → the app's own memory mode + `localStorage` fallback), a fake File System Access API (`fakeDir`/`fakeFile`) and a frozen clock (`today`). `apiDay`/`xlsxRows` build synthetic days in both column layouts |
| `tools/snapshot.js` | `take`: restores a real full backup through `importSettingsBackup`, reads a real `deye-data` folder through `folderSync`, writes every day's summary, and (v2.2.25) a `screens` section: it renders the Week tab for every week, the Month tab for every bill cycle, the Year tab for every year, All-time, Analysis, the monthly e-mail of every bill and the Day tab for every day, recording each element's text plus the arguments of `mkChart` / `mkPie` / `renderCalendarHeatmap` / `renderCostHeatmap` (texts over 6000 characters and Day-tab charts are stored as a SHA-1). `diff`: lists every number or text that differs between two snapshots (numbers within 1e-9 count as equal; for long texts it prints the surroundings of the first differing character). Real data is passed by path and never stored in the repo |
| `tools/embed-ps1.js` | Copies `deye-sync.ps1` into `#deyeSyncPs1` |

Harness limits: no real DOM layout, Chart.js, pdf.js or browser permission prompts — UI and bill-PDF changes still need a look in Edge/Chrome.

### Monthly e-mail (v2.2.33)

- `roiCompute(cv,discount,escal,degr)` is the single ROI calculation: `calcROI()` (Analysis tab card) and `buildMonthlySummary()` (e-mail) both call it, so the two always agree. `tools/check.js` compares the e-mail text with the card text.
- `cycleHealth(days)` reuses `getDayProblems` (same checker as the daily tab). `HEALTH_NOT_FAULT` lists what is not counted as a system fault (night battery use = usage habit; partial day = data gap, reported on its own line). Temperatures come from `s.batT/dcT/acT.max` with `THR` thresholds.
- The e-mail carries facts only, no advice lines (user's request).
