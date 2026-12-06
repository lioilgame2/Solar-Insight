<#
  release.ps1 - one command to check and install a new version of Solar Insight.   Run: double-click release.cmd
  1. copies deye-sync.ps1 into app.html (the copy the app hands out)
  2. runs tools\check.js (file consistency + calculation tests) - stops on any failure
  3. compares the installed app with the new one on your real data (day summaries and every tab's cards, charts and e-mail)
     and lists every number that changes
  4. copies the files into your Solar-Insight folder (the previous app is kept in _archive for rollback)
  The folder to install into is read from release.local.json next to this repo's app.html (not committed):
     { "target": "D:\\path\\to\\Solar-Insight", "appName": "solar-insight.html" }
#>
param(
  [string]$Target,          # install folder (overrides release.local.json)
  [switch]$CheckOnly,       # steps 1-2 only
  [switch]$SkipCompare,     # skip step 3
  [switch]$Yes              # do not ask before installing when numbers differ
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$app = Join-Path $root 'app.html'
function Step([string]$t) { Write-Host ''; Write-Host ('=== ' + $t + ' ===') -ForegroundColor Cyan }
function Fail([string]$t) { Write-Host ('[STOP] ' + $t) -ForegroundColor Red; exit 1 }
function Get-AppVersion([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path)) { return '' }
  $head = [IO.File]::ReadAllLines($Path, [Text.Encoding]::UTF8) | Select-Object -First 20
  foreach ($l in $head) { if ($l -match 'New Version ([\d.]+)') { return $Matches[1] } }
  return ''
}
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Fail 'Node.js is not installed (https://nodejs.org) - it runs the checks.' }

Step '1/4 embed deye-sync.ps1 into app.html'
& node (Join-Path $PSScriptRoot 'embed-ps1.js')
if ($LASTEXITCODE -ne 0) { Fail 'could not embed the script' }

Step '2/4 checks'
& node (Join-Path $PSScriptRoot 'check.js')
if ($LASTEXITCODE -ne 0) { Fail 'checks failed - nothing was installed. Fix the FAIL lines above and run again.' }
$newVer = Get-AppVersion $app
if ($CheckOnly) { Write-Host ('Checks passed for v' + $newVer + ' (check only - nothing installed).') -ForegroundColor Green; exit 0 }

$appName = 'app.html'
$localCfg = Join-Path $root 'release.local.json'
if (Test-Path -LiteralPath $localCfg) {
  $lc = Get-Content -Raw -Encoding UTF8 -LiteralPath $localCfg | ConvertFrom-Json
  if ((-not $Target) -and $lc.target) { $Target = [string]$lc.target }
  if ($lc.appName) { $appName = [string]$lc.appName }
}
if (-not $Target) {
  Write-Host 'Checks passed. No install folder is set, so nothing was copied.' -ForegroundColor Yellow
  Write-Host ('Create ' + $localCfg + ' with:  { "target": "D:\\path\\to\\Solar-Insight", "appName": "solar-insight.html" }')
  exit 0
}
if (-not (Test-Path -LiteralPath $Target)) { Fail ('install folder not found: ' + $Target) }
$dstApp = Join-Path $Target $appName
$oldVer = Get-AppVersion $dstApp

Step '3/4 compare installed vs new on your real data'
if ($SkipCompare) { Write-Host 'skipped (-SkipCompare)' }
elseif (-not (Test-Path -LiteralPath $dstApp)) { Write-Host 'no installed app yet - nothing to compare' }
else {
  $cands = @(Get-ChildItem -LiteralPath $Target -Filter 'solar-insight-*backup*.ndjson.gz' -File -ErrorAction SilentlyContinue)
  $bdir = Join-Path $Target 'deye-data\_backup'
  if (Test-Path -LiteralPath $bdir) { $cands += @(Get-ChildItem -LiteralPath $bdir -Filter 'solar-insight-*backup*.ndjson.gz' -File -ErrorAction SilentlyContinue) }
  $bk = $cands | Sort-Object LastWriteTime | Select-Object -Last 1
  if (-not $bk) { Write-Host 'no backup file found in the install folder - comparison skipped (make one: app > System > Backup all)' -ForegroundColor Yellow }
  else {
    $tmp = Join-Path ([IO.Path]::GetTempPath()) ('solar-release-' + [Guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $tmp | Out-Null
    try {
      Write-Host ('using backup ' + $bk.Name + ' + the deye-data folder - every tab of both apps is redrawn, about 6 minutes')
      $data = Join-Path $Target 'deye-data'
      $snap = Join-Path $PSScriptRoot 'snapshot.js'
      $today = (Get-Date).ToString('yyyy-MM-dd', [Globalization.CultureInfo]::InvariantCulture)
      & node $snap take --app $dstApp --backup $bk.FullName --folder $data --today $today --out (Join-Path $tmp 'old.json')
      if ($LASTEXITCODE -ne 0) { Write-Host 'the installed app could not be measured (older than the test harness?) - comparison skipped' -ForegroundColor Yellow }
      else {
        & node $snap take --app $app --backup $bk.FullName --folder $data --today $today --out (Join-Path $tmp 'new.json')
        if ($LASTEXITCODE -ne 0) { Fail 'the new app failed on your real data - nothing was installed' }
        & node $snap diff (Join-Path $tmp 'old.json') (Join-Path $tmp 'new.json')
        if ($LASTEXITCODE -eq 2) {
          Write-Host 'Numbers above change with the new version. Each one should match a fix you expect.' -ForegroundColor Yellow
          if (-not $Yes) { $a = Read-Host 'Install anyway? (y/N)'; if ("$a" -notmatch '^[yY]') { Fail 'cancelled - nothing was installed (no answer counts as No; run with -Yes to install without asking)' } }
        } else { Write-Host 'No calculated number changes on your data.' -ForegroundColor Green }
      }
    } finally { Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue }
  }
}

Step ('4/4 install v' + $newVer + ' into ' + $Target)
# keep whatever is about to be replaced (app and script), named with its version and the time, so nothing is ever overwritten twice
$stamp = (Get-Date).ToString('yyyyMMdd-HHmmss', [Globalization.CultureInfo]::InvariantCulture)
$verTag = 'old'
if ($oldVer) { $verTag = 'v' + $oldVer }
foreach ($pair in @(@($app, $dstApp, 'app', '.html'), @((Join-Path $root 'deye-sync.ps1'), (Join-Path $Target 'deye-sync.ps1'), 'deye-sync', '.ps1'))) {
  if ((Test-Path -LiteralPath $pair[1]) -and ((Get-FileHash -LiteralPath $pair[0]).Hash -ne (Get-FileHash -LiteralPath $pair[1]).Hash)) {
    $arch = Join-Path $Target '_archive'
    New-Item -ItemType Directory -Force -Path $arch | Out-Null
    $keepName = $pair[2] + '_' + $verTag + '_' + $stamp + $pair[3]
    Copy-Item -LiteralPath $pair[1] -Destination (Join-Path $arch $keepName)
    Write-Host ('previous file kept for rollback: _archive\' + $keepName)
  }
}
Copy-Item -LiteralPath $app -Destination $dstApp -Force
foreach ($f in 'deye-sync.ps1', 'deye-sync.cmd', 'deye-sync-gmail.cmd', 'deye-sync-schedule.cmd') {
  Copy-Item -LiteralPath (Join-Path $root $f) -Destination (Join-Path $Target $f) -Force
}
$same = (Get-FileHash -LiteralPath $app).Hash -eq (Get-FileHash -LiteralPath $dstApp).Hash
if (-not $same) { Fail 'copied app differs from the source - check the install folder' }
Write-Host ''
Write-Host ('[DONE] v' + $newVer + ' installed (was v' + $oldVer + ').') -ForegroundColor Green
Write-Host ('  Open ' + $appName + ' and press Ctrl+F5 - the version at the top right must read v' + $newVer + '.')
Write-Host '  The scheduled task keeps pointing at deye-sync.ps1 in that folder - no need to set it up again.'
Write-Host '  To publish to GitHub: commit, then run push-to-github.cmd'
