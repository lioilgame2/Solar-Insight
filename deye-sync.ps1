<#
  deye-sync.ps1  -  Solar Insight helper (v2.2.6)
  Pulls daily inverter data from DeyeCloud OpenAPI and saves one JSON file per day
  into the "deye-data" folder next to this script. Then click the cloud button in the app.
  Needs: deye-sync.config.json in the same folder (download it from the app: Deye Cloud settings).
  Run:   double-click deye-sync.cmd
  Daily: double-click deye-sync-schedule.cmd once  (runs every day 07:00, or right after the PC starts if it was off)
#>
param(
  [string]$Config = (Join-Path $PSScriptRoot 'deye-sync.config.json'),
  [switch]$Auto,       # scheduled run: no questions, log to deye-data\_sync.log
  [switch]$Install,    # create the daily Windows task
  [switch]$Uninstall   # remove the daily Windows task
)
$ErrorActionPreference = 'Stop'
$inv = [Globalization.CultureInfo]::InvariantCulture   # Gregorian dates even on Thai (Buddhist calendar) Windows
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$taskName = 'Solar Insight - Deye sync'
if ($Uninstall) {
  Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue
  Write-Host 'Removed the daily task.' -ForegroundColor Green
  exit 0
}
if (-not (Test-Path $Config)) { throw ('Config not found: ' + $Config + '  - download it from the app first (Deye settings: script config)') }
if ($Install) {
  try {
    $arg = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $PSCommandPath + '" -Auto'
    $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $arg -WorkingDirectory $PSScriptRoot
    $trigger = New-ScheduledTaskTrigger -Daily -At ([datetime]::Today.AddHours(7))
    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 1)
    Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Description 'Daily download of Deye inverter data for Solar Insight' -Force | Out-Null
    Write-Host 'Done! The script will run every day at 07:00.' -ForegroundColor Green
    Write-Host '  If the PC is off at 07:00, it runs shortly after you turn it on and sign in.'
    Write-Host ('  Task name: ' + $taskName)
    Write-Host '  Log file : deye-data\_sync.log'
    Write-Host '  To stop  : run  deye-sync-schedule.cmd /remove   (or delete the task in Task Scheduler)'
  } catch {
    Write-Host ('Could not create the task: ' + $_.Exception.Message) -ForegroundColor Red
    Write-Host 'Your PC may block this (company policy). Create it by hand in Task Scheduler instead.' -ForegroundColor Yellow
  }
  exit 0
}
$cfg = Get-Content -Raw -Encoding UTF8 -Path $Config | ConvertFrom-Json
$bases = @{ eu = 'https://eu1-developer.deyecloud.com'; us = 'https://us1-developer.deyecloud.com'; india = 'https://india-developer.deyecloud.com' }
$base = $bases[[string]$cfg.dc]
if (-not $base) { $base = $bases['eu'] }
$outName = 'deye-data'
if ($cfg.outDir) { $outName = [string]$cfg.outDir }
if ([IO.Path]::IsPathRooted($outName)) { $outDir = $outName } else { $outDir = Join-Path $PSScriptRoot $outName }
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
if ($Auto) {
  try { Start-Transcript -Path (Join-Path $outDir '_sync.log') -Append | Out-Null } catch { }
  Write-Host ('=== scheduled run ' + (Get-Date).ToString('yyyy-MM-dd HH:mm', $inv) + ' ===')
}
# how many days one run may download (enough for > 1 year). Old configs had "maxDays": 60 - ignored now.
$maxDays = 400
if ($cfg.maxDaysPerRun) { $maxDays = [int]$cfg.maxDaysPerRun }

function Invoke-DeyeRaw([string]$Path, $Body, [string]$Token, [switch]$Quiet) {
  $headers = @{}
  if ($Token) { $headers['Authorization'] = 'bearer ' + $Token }
  $json = $Body | ConvertTo-Json -Depth 10 -Compress
  $bytes = [Text.Encoding]::UTF8.GetBytes($json)
  $text = $null
  try {
    $resp = Invoke-WebRequest -UseBasicParsing -Method Post -Uri ($base + $Path) -Headers $headers -ContentType 'application/json' -Body $bytes
    $text = [string]$resp.Content
  } catch {
    # HTTP 4xx/5xx: read the response body so the real reason is shown
    if ($_.ErrorDetails -and $_.ErrorDetails.Message) { $text = [string]$_.ErrorDetails.Message }
    elseif ($_.Exception.Response) {
      try { $sr = New-Object IO.StreamReader($_.Exception.Response.GetResponseStream()); $text = $sr.ReadToEnd() } catch { }
    }
    if (-not $text) { throw ('Cannot reach DeyeCloud (' + $Path + '): ' + $_.Exception.Message) }
  }
  $obj = $null
  try { $obj = $text | ConvertFrom-Json } catch { }
  $script:lastReply = $text
  $script:lastObj = $obj
  if ((-not $obj) -or ($obj.success -eq $false) -or (($Path -like '/v1.0/account/token*') -and (-not $obj.accessToken))) {
    if (-not $Quiet) {
      Write-Host ''
      Write-Host ('DeyeCloud replied (' + $Path.Split('?')[0] + '):') -ForegroundColor Yellow
      Write-Host $text -ForegroundColor Yellow
    }
    if ((-not $Quiet) -and ($Path -like '/v1.0/account/token*')) {
      Write-Host ''
      Write-Host 'Login failed. Tips: use the same login + password as the DeyeCloud mobile app.' -ForegroundColor Yellow
      Write-Host '  If you normally sign in with Google/Apple, set a password in DeyeCloud first (Forgot password).' -ForegroundColor Yellow
    }
    throw ('Deye API error at ' + $Path.Split('?')[0])
  }
  return $text
}
function Invoke-Deye([string]$Path, $Body, [string]$Token) {
  return (Invoke-DeyeRaw $Path $Body $Token | ConvertFrom-Json)
}

function Get-Sha256Hex([string]$Text) {
  $sha = [Security.Cryptography.SHA256]::Create()
  return (($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($Text)) | ForEach-Object { $_.ToString('x2') }) -join '')
}
function Set-CfgValue([string]$Name, $Value) { $cfg | Add-Member -NotePropertyName $Name -NotePropertyValue $Value -Force }

$tok = $null
$changed = $false
for ($try = 1; ($try -le 4) -and (-not $tok); $try++) {
  if (($try -gt 1) -or (-not $cfg.passwordSha256)) {
    if ($Auto) { break }   # scheduled run cannot ask - run deye-sync.cmd by hand to fix the login
    Write-Host ''
    Write-Host 'Type your DeyeCloud login again (same as the DeyeCloud mobile app).' -ForegroundColor Cyan
    $newLogin = Read-Host ('  Email or username [Enter = keep ' + [string]$cfg.login + ']')
    if ($newLogin) {
      $newLogin = $newLogin.Trim()
      Set-CfgValue 'login' $newLogin
      if ($newLogin -like '*@*') { Set-CfgValue 'loginType' 'email' } else { Set-CfgValue 'loginType' 'username' }
    }
    $sec = Read-Host '  Password (hidden while typing)' -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
    try { $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
    if ($plain) { Set-CfgValue 'passwordSha256' (Get-Sha256Hex $plain) }
    $plain = $null
    $changed = $true
  }
  Write-Host ('Connecting to DeyeCloud (' + [string]$cfg.dc + ') as ' + [string]$cfg.loginType + ': ' + [string]$cfg.login + ' ...')
  $tb = @{ appSecret = [string]$cfg.appSecret; password = [string]$cfg.passwordSha256 }
  if ($cfg.loginType -eq 'username') { $tb['username'] = [string]$cfg.login } else { $tb['email'] = [string]$cfg.login }
  try { $tok = (Invoke-Deye ('/v1.0/account/token?appId=' + [string]$cfg.appId) $tb '').accessToken }
  catch { Write-Host $_.Exception.Message -ForegroundColor Red }
}
if (-not $tok) { throw 'Login failed - check login / password, and AppId / AppSecret from developer.deyecloud.com' }
Write-Host 'Login OK' -ForegroundColor Green
if ($changed) {
  $cfg | ConvertTo-Json -Depth 5 | Set-Content -Encoding UTF8 -Path $Config
  Write-Host 'Saved the working login to deye-sync.config.json (password stored as SHA-256 only)' -ForegroundColor Green
}

$sn = [string]$cfg.deviceSn
$tz = 'Asia/Bangkok'
if (-not $sn) {
  $st = Invoke-Deye '/v1.0/station/listWithDevice' @{ page = 1; size = 20; deviceType = 'INVERTER' } $tok
  foreach ($s in @($st.stationList)) {
    foreach ($d in @($s.deviceListItems)) {
      if ((-not $sn) -and ([string]$d.deviceType).ToUpper() -eq 'INVERTER') {
        $sn = [string]$d.deviceSn
        if ($s.regionTimezone) { $tz = [string]$s.regionTimezone }
      }
    }
  }
  if (-not $sn) { throw 'No inverter found in this DeyeCloud account' }
}
Write-Host ('Inverter SN: ' + $sn)
$mp = @((Invoke-Deye '/v1.0/device/measurePoints' @{ deviceSn = $sn; deviceType = 'INVERTER' } $tok).measurePoints)
# Deye limits how many measure points one request may ask for ("list too long"):
# keep only what Solar Insight uses, then ask in small groups and let the app merge them.
$want = 'soc|temp|daily|batterypower|batteryvoltage|batterycurrent|totaldc|solarpower|gridpower|consumptionpower|loadpower|pv1|pv2|acvoltage|accurrent|gridvoltage|gridcurrent'
$skip = '^gen|generat|totalgen|micro|limit|pv3|pv4|cumulative|totalcharg|totaldischarg|totalproduction|totalenergy|totalfeed|totalpurchas|totalbuy|totalsell|version|runtime|status|type|frequency'
$mpUse = @($mp | Where-Object { $k = ([string]$_ -replace '[^A-Za-z0-9]', '').ToLower(); ($k -match $want) -and ($k -notmatch $skip) })
if ($mpUse.Count -lt 5) { $mpUse = @($mp) }
Write-Host ('Measure points: using ' + $mpUse.Count + ' of ' + $mp.Count)
$script:chunk = 20
$script:endMode = ''

function Get-DayParts([string]$Day, [string]$EndAt) {
  $raws = New-Object System.Collections.ArrayList
  $rows = 0
  $i = 0
  while ($i -lt $mpUse.Count) {
    $n = [Math]::Min($script:chunk, $mpUse.Count - $i)
    $part = @($mpUse[$i..($i + $n - 1)])
    try {
      $txt = Invoke-DeyeRaw '/v1.0/device/history' @{ deviceSn = $sn; granularity = 1; startAt = $Day; endAt = $EndAt; measurePoints = $part } $tok -Quiet
    } catch {
      if (($script:lastReply -match 'too long') -and ($script:chunk -gt 1)) {
        $script:chunk = [int][Math]::Max(1, [Math]::Floor($script:chunk / 2))
        continue
      }
      throw
    }
    $cnt = @($script:lastObj.dataList | Where-Object { $null -ne $_ }).Count
    if ($cnt -eq 0) { break }
    $rows += $cnt
    [void]$raws.Add($txt)
    $i += $n
    Start-Sleep -Milliseconds 150
  }
  return @{ raws = $raws; rows = $rows }
}

# Fill EVERY missing day since startDate (not only after the newest file), and re-check the newest day.
$have = @{}
foreach ($f in @(Get-ChildItem -Path $outDir -Filter 'deye_*.json' -ErrorAction SilentlyContinue)) { $have[$f.BaseName.Substring(5)] = $true }
$lastHave = ''
if ($have.Count -gt 0) { $lastHave = @($have.Keys | Sort-Object)[-1] }
$noDataFile = Join-Path $outDir '_nodata.txt'      # days DeyeCloud has no data for (inverter offline) - not asked again
$noData = @{}
if (Test-Path $noDataFile) { foreach ($l in (Get-Content -Path $noDataFile)) { if ($l) { $noData[$l.Trim()] = $true } } }
$start = [datetime]::ParseExact([string]$cfg.startDate, 'yyyy-MM-dd', $inv)
$today = (Get-Date).Date
$days = New-Object System.Collections.Generic.List[string]
for ($d = $start; $d -le $today; $d = $d.AddDays(1)) {
  $k = $d.ToString('yyyy-MM-dd', $inv)
  if (((-not $have.ContainsKey($k)) -and (-not $noData.ContainsKey($k))) -or ($lastHave -and ($k -ge $lastHave))) { $days.Add($k) }
}
$oldNoData = $today.AddDays(-2).ToString('yyyy-MM-dd', $inv)
Write-Host ('Days to download: ' + $days.Count + '  (about ' + [Math]::Ceiling($days.Count * 4 / 60) + ' min - you can leave it running)')
if ($days.Count -gt $maxDays) { $days = $days.GetRange($days.Count - $maxDays, $maxDays) }

$saved = 0
$failed = 0
$consec = 0
foreach ($day in $days) {
  Write-Host ('  ' + $day + ' ...') -NoNewline
  # granularity=1 needs endAt too: try endAt = same day, then next day (remember which one works)
  $next = ([datetime]::ParseExact($day, 'yyyy-MM-dd', $inv)).AddDays(1).ToString('yyyy-MM-dd', $inv)
  $ends = @($day, $next)
  if ($script:endMode -eq 'next') { $ends = @($next) }
  $res = $null
  foreach ($endAt in $ends) {
    try {
      $res = Get-DayParts $day $endAt
      if ($res.rows -gt 0) { if ($endAt -eq $next) { $script:endMode = 'next' }; break }
    } catch {
      if ($endAt -eq $next) {
        $res = $null; $failed++
        Write-Host ''
        Write-Host ('DeyeCloud replied: ' + $script:lastReply) -ForegroundColor Yellow
      }
    }
  }
  if (($failed -ge 3) -and ($saved -eq 0)) { throw 'DeyeCloud history keeps failing - send the yellow message above to the developer' }
  if (-not $res) { $consec++ } else { $consec = 0 }
  if ($consec -ge 5) {
    Write-Host ''
    Write-Host ('Stopped after 5 failed days in a row (DeyeCloud may be limiting requests). Saved ' + $saved + ' day(s).') -ForegroundColor Yellow
    Write-Host 'Wait a while and run deye-sync.cmd again - it continues from the missing days.' -ForegroundColor Yellow
    break
  }
  if ((-not $res) -or ($res.rows -eq 0)) {
    Write-Host ' no data'
    if ($res -and ($day -lt $oldNoData)) { Add-Content -Path $noDataFile -Value $day }
    continue
  }
  $wrap = '{"type":"deye-history","date":"' + $day + '","deviceSn":"' + $sn + '","tz":"' + $tz + '","savedAt":"' + (Get-Date).ToString('s', $inv) + '","parts":[' + (@($res.raws) -join ',') + ']}'
  $path = Join-Path $outDir ('deye_' + $day + '.json')
  [IO.File]::WriteAllText($path, $wrap, (New-Object Text.UTF8Encoding($false)))
  Write-Host (' saved (' + $res.raws.Count + ' part)')
  $saved++
  Start-Sleep -Milliseconds 300
}
Write-Host ''
Write-Host ('Done: ' + $saved + ' day(s) saved to ' + $outDir)
Write-Host 'Next: open Solar Insight and click the cloud button.'
if ($Auto) { try { Stop-Transcript | Out-Null } catch { } }
