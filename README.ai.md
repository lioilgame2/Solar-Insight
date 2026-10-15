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
| Helper scripts | `deye-sync.ps1`, `deye-sync.cmd`, `deye-sync-schedule.cmd` (Windows PowerShell 5.1+) |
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
│   ├── SheetJS 0.20.3 (cdn.sheetjs.com) with fallback to 0.18.5 (jsDelivr)
│   └── Chart.js CDN
├── body
│   ├── navigation tabs (D, W, M, Y, T, A, R = 📘 วิธีใช้)
│   ├── daily / weekly / monthly / yearly / all-time panes
│   ├── analysis pane (incl. 📖 calculation glossary)
│   ├── guide pane: numbered how-to <details class="howto"> + general info + glossary
│   ├── system settings modal (tariffs incl. tiers, tax rate, ROI rates, backups)
│   ├── bill history modal (draft editing, 📄 import, 📎 stored files)
│   ├── bill review modal (parsed values from PDF/OCR)
│   ├── Deye Cloud modal (credentials, mode, folder, script downloads)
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
    └── how-to navigation (openHowTo, toggleAllHowTo)
```

Avoid splitting into multiple modules unless the user explicitly asks for that direction.

## 3. User-Facing Documentation Contract

The user-facing documentation surfaces must agree:

| Surface | Role |
|---|---|
| `README.md` | Public user guide, Thai first and English below |
| In-app `📘 วิธีใช้` tab | Numbered how-to (🔢 = must follow order) + general info + glossary |
| Analysis `📖 หลักการคำนวณ` box | Formulas with worked examples |
| First-run welcome modal | Very short start guidance |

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

- `dbAll()` caches its processed result (`_dbAllCache`); per-day summaries are cached in `_sumCache` via `getSum(x)`. `invalidateDataCache()` runs at the start of `refresh()` and on `dbPut/dbDel/dbClear`.
- Render functions must use `getSum(x)`; display-only transforms must copy first (see the partial-day merge in weekly/monthly renders).
- `refresh()` renders only `currentTab`; other tabs render when opened (`switchTab → renderVisibleTab`).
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
};
// CFG.costNote.taxRefund = taxDeduction × taxRate / 100
// CFG.systemCost = round(solar + tou − taxRefund)
```

System settings metadata also includes `appName`, `inflationRate` (discount rate, default 2.89), `taxRate` (default 20), `escalationRate` (default 0), `degradationRate` (default 0.4), `showSimulation` (default false), `billTarget` (600), `customHolidays`, `stringA`, `stringB`, `partialDays`, `note`.

All numeric inputs use `numOr(value, default)` so `0` is a valid value (the old `value || default` pattern must not come back).

The 2026-05-16/17 partial-day merge in weekly/monthly renders is intentionally hard-coded (historical outage) — keep it.

### Electricity Rates

`getP()` reads UI values (persisted in settings key `tariff`, restored on boot):

```javascript
{ on: 5.7982, off: 2.6369, flat: 4.4217, t1: 3.2484, t2: 4.2218, ft: 0.0972, srv: 24.62, sell: 2.20 }
```

`t1`/`t2` are the MEA residential 1.1.2 tier rates (1–150 / 151–400 kWh); `flat` is the >400 tier and the pre-TOU flat rate.

### Thresholds and Holidays

```javascript
getSocEmptyThreshold()    // default 21
getSocRechargeThreshold() // default 25
getMonthlyBillTarget()    // systemInfo.billTarget, default 600
TOU_HOLIDAYS_BY_YEAR      // { 2026: [...19 dates per MEA/ERC announcement] }
isOffPeakHoliday(dateStr) · holidayYearVerified(year) · updateHolidayWarning(dates)
```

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
| `tariff` | Last `getP()` values |
| `histBills` | Pre-solar baseline bills `[{ m, kwh, cost }]` |
| `actualBills` | Real bills `[{ y, m, cost, normalKwh, onPeakKwh, offPeakKwh, ft }]` (`m` = cycle-end month) |
| `billFileIndex` | `['YYYY-MM', …]` months that have a stored bill file |
| `billFile:YYYY-MM` | `{ name, type, size, dataUrl, importedAt, method, parsed }` |
| `deyeCfg` | `{ dc, appId, appSecret, loginType, login, pwHash, deviceSn, stationTz, measurePoints, token, tokenExp, firstDate, autoSync, mode, lastSync, chunk, endMode, emptyDays }` |
| `deyeLastSample` | Sample rows/raw item when column detection fails (for debugging) |
| `syncFolder` | `FileSystemDirectoryHandle` of the picked `deye-data` folder |
| `syncFolderSeen` | `{ relativePath: 'size:lastModified' }` already-imported files |
| `ui:welcomeDismissed`, `ui:welcomeHide` | Welcome modal flags |

`pwHash` is `sha256(password)` lowercase hex (DeyeCloud requirement); the plain password is never stored.

### Backup

| Function | Format | Contents |
|---|---|---|
| `exportSettingsBackup()` | JSON v2 (`DeyeSolarInsightSettingsBackup`) | systemInfo, tariff, histBills, actualBills, billFiles |
| `exportFullBackup()` | NDJSON v3, gzip-streamed (`.ndjson.gz`) | line 1: header `{type:'DeyeSolarInsightFullBackup', version:3, dayCount, …settings}`; each next line: `{"day":{date, cols, source, keys, data}}` (table form, one row array per sample) |
| `importSettingsBackup(files)` | reads both formats line by line (`backupLines`) | applies settings, restores bill files, merges days via `saveDayRows` |

Never build the full backup as one string — browsers throw `Invalid string length` with a few months of data. Never include `deyeCfg` in backups.

## 7. Daily Summary: `calcSum(rows, date)`

Main outputs: `solar, load, imp, exp, onPeakImp, offPeakImp, costOn, costOff, costTotal, socMin, socMinT, socEmptyT, socPreDayEmptyT, socDayChargeT, socNoRecharge, socUpSum, chg, dis, pv1, pv2`, temperature stats/bands, voltage/current stats.

- TOU is active when `date >= CFG.touStart`; before that, whole-day flat rate.
- Weekends and verified holidays are off-peak all day.
- Service fee is prorated as `P.srv / 30.4` in raw cost; VAT 1.07.
- `sellKwh/sellCost` from `calcSum` are overwritten by `applyClipEstimates` (single P90 method used by every tab).
- `socUpSum` = sum of SOC increases during the day, used for the battery capacity estimate (`chg ÷ socUpSum/100`).
- Rows are sorted by time on import; `calcSum` assumes chronological rows.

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

- Only bills with a kWh breakdown AND `coverage ≥ 0.9` enter `kHistory`; cost-only bills still drive the override.
- `activeK` = average of the latest 3 K sets when their range ≤ 0.10, else the latest. Projected days get `isProjectedOverride = true`.
- `billSolarStatus(bill)` → `post` (cycle starts on/after `startDate`), `partial` (overlaps), `pre`. Only `post` bills are "after solar" in the before/after chart; only `pre` bills are baselines.
- kWh display remains raw inverter kWh. Only currency values are adjusted and marked `*`.

## 10. ROI and Simulation

### ROI (`calcROI`)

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

### Simulations (directional)

```text
Sell to MEA:  SellValue/year = avg((export + clipKwh) × sell) × 365 ; Payback = Investment / (Saving/year + SellValue/year)
Optimizer:    RecoverableWh = max(0, min(max(PV1,PV2) × 2, inverterW) − SolarW) × Δt ; × 50%
              GridImportWh  = Δ(Daily Energy Purchased counter) split 09:00–22:00 vs other
Battery 16:   ExtraUsable = (16 − battKwh) × (1 − empty%) ; Storeable = min(export + clipKwh, ExtraUsable) × 0.9
              TOU working day → offsets on-peak import first, then off-peak ; else off-peak/flat
```

### P90 Clipping (`applyClipEstimates`, `dayClipKwh`)

P90 per hour is built once per refresh from all full days (`buildP90Profile`). A sample counts as clipped when solar > 200 W and (SOC ≥ 95% and not charging, or charging at the max-charge limit). `clip = min(P90 − solar, 1.5 kW) × Δt`, capped at 5 kWh/day. `renderHourlyAnalysis` caches its P90 per data set (`_p90Cache`).

### Battery Cycle / Health

```text
usableKwh = battKwh × (1 − empty%) ; EFC/day = (charge + discharge) / (2 × usableKwh)   (partial days excluded)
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
- Downloads every missing day since `startDate` plus the newest existing day; days with no data (older than 2 days) are listed in `deye-data/_nodata.txt` and skipped next time.
- Output: `deye-data/deye_YYYY-MM-DD.json` = `{type:'deye-history', date, deviceSn, tz, savedAt, parts:[<raw API responses>]}`.
- Switches: `-Auto` (scheduled run: no prompts, transcript to `deye-data/_sync.log`), `-Install` (Task Scheduler task "Solar Insight - Deye sync", daily 07:00, `StartWhenAvailable`), `-Uninstall`. `deye-sync-schedule.cmd` calls `-Install` (or `-Uninstall` with `/remove`).
- Uses `InvariantCulture` for dates (Thai Windows uses the Buddhist calendar).
- After any change, update BOTH `deye-sync.ps1` in the repo and the embedded template `#deyeSyncPs1` in `app.html`.

### Folder sync (`folderSync`)

Uses `showDirectoryPicker` (Edge/Chrome). The handle is stored in IndexedDB; permission may need re-granting per browser session (`requestPermission` on a user click). Reads `.json` and `.xlsx` in the folder and one sub-level, skips `config`/`backup` names, tracks imported files in `syncFolderSeen`.

## 12. Bill Import

- `📄 Import บิล` → `importBillFiles` → `readBillFile`: PDF text via pdf.js 3.11.174 (lines rebuilt by y-position); if fewer than 2 fields are found, page 1 is rendered and OCR'd with Tesseract.js 5.1.1 (`tha+eng`). Images go straight to OCR. Libraries load on demand from jsDelivr.
- `parseBillText` normalises Thai digits, then finds: cycle-end month/year (Thai month names, BE/CE years), On/Off-peak/Holiday units (Off-peak includes Holiday), Normal units, Ft (|value| < 3 with decimals), total amount (prefers "current month electricity" totals).
- The review modal must be confirmed by the user; results go into `billDraft` (a copy of `actualBills`) and are saved only by `บันทึก & คำนวณใหม่`. The original file is stored as a data URL under `billFile:YYYY-MM`.
- `saveHistBills` blocks duplicate months; add/remove keep typed values (`syncBillsFromForm`).

## 13. Heatmaps, Charts and Render Flow

- Monthly tab: self-sufficiency, battery-empty, problem-day and daily-cost calendar heatmaps. Yearly tab: the first three (uses `d.date`; summaries have no `date` field).
- `socTimeColor`: before 21:00 red, 21:00–21:59 orange, 22:00–23:59 green, after midnight / not empty dark green; no-recharge days sort as early (red) and show ✕.
- The Year view groups by calendar month (labelled); the Month view and bills use billing cycles.
- `mkChart` destroys an existing chart before creating; bar value labels are automatic for non-timeY bars.
- `switchTab(t)` sets `currentTab` and calls `renderVisibleTab(t)`; `openHowTo(id)` closes modals, switches to `R` and opens the `<details>` section.

## 14. Known Risks and Technical Debt

| Risk | Notes |
|---|---|
| Single large HTML file | Easy to run, harder to maintain; render functions still duplicate aggregation code |
| DeyeCloud API changes | Workarounds in §11 are empirical; quotas/rate limits may be introduced by Deye |
| ≈ 90-day API history | Users must keep `deye-data/` and full backups |
| Helper script is Windows-only | macOS/Linux users use XLSX import |
| CDN dependency | Chart.js, SheetJS (and pdf.js/Tesseract for bill import) need network unless cached; SheetJS falls back to 0.18.5 |
| Bill parser heuristics | MEA/PEA layouts vary; always reviewed by the user |
| Holiday list needs annual update | `TOU_HOLIDAYS_BY_YEAR` must be refreshed from the ERC/MEA announcement each year |
| Simulation constants are rough | Optimizer 50%, battery round-trip 90%, 16 kWh target |
| Browser storage is local | Clearing browser data deletes saved dashboard data |

## 15. Safe Editing Rules

1. Do not change the IndexedDB schema unless migration is handled.
2. Do not alter `calcSum()` without tracing downstream cards/charts.
3. Do not change calibration without checking both real-bill override and K-Factor projection, including `coverage`.
4. Raw inverter kWh must remain raw; adjusted currency values stay marked with `*`.
5. Use `numOr` for numeric settings, `toDate` for date strings, `getSum` for summaries, `selfOf` for period self-sufficiency, `batteryEmptySortVal` for empty-time ordering.
6. Keep `saveDayRows` as the only write path for imported days (merge + sort + calcSum).
7. Keep the embedded `#deyeSyncPs1` template and `deye-sync.ps1` identical.
8. Never commit `deye-sync.config.json`, `deye-data/` or backup files (`.gitignore` covers them).
9. Keep `app.html` single-file unless the user explicitly asks for a multi-file app.
10. Keep README, README.ai, the in-app guide/glossary and the welcome modal aligned.
11. Before claiming a fix is complete, run the inline script syntax check.

Recommended syntax check (inline scripts only; the `text/plain` PowerShell template is skipped):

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
