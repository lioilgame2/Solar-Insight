<#
  deye-sync.ps1  -  Solar Insight helper (v2.2.32)
  Pulls daily inverter data from DeyeCloud OpenAPI and saves one JSON file per day
  into the "deye-data" folder next to this script. Then click the cloud button in the app.
  Needs: deye-sync.config.json in the same folder (download it from the app: Deye Cloud settings).
  Run:   double-click deye-sync.cmd
  Daily: double-click deye-sync-schedule.cmd once  (runs every day 07:00, or right after the PC starts if it was off)
  Bills: optional - also downloads MEA e-bill PDFs from Gmail into deye-data\bills  (set up / change: double-click deye-sync-gmail.cmd)
         and e-mails the monthly summary the app prepares in deye-data\_outbox (to config 'summaryTo', default = the Gmail address)
  Status: every run writes deye-data\_status.json (ok / error message) - the app shows a warning when the last run failed.
          When the scheduled run fails 2 days in a row it e-mails a warning (needs the Gmail login; config "alertOnFail": false turns it off).
  Check:  deye-sync.cmd -Plan   lists the days the next run would download, without connecting to anything.
#>
param(
  [string]$Config = (Join-Path $PSScriptRoot 'deye-sync.config.json'),
  [switch]$Auto,       # scheduled run: no questions, log to deye-data\_sync.log
  [switch]$Install,    # create the daily Windows task
  [switch]$Uninstall,  # remove the daily Windows task
  [switch]$Gmail,      # set up / change the Gmail login for MEA e-bills, download bills, then stop
  [switch]$Plan        # only list the days the next run would download (no network), then stop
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
if ($cfg.apiBase) { $base = [string]$cfg.apiBase }   # only for tools\check.js (a fake DeyeCloud on this PC) - leave it out of a real config
$outName = 'deye-data'
if ($cfg.outDir) { $outName = [string]$cfg.outDir }
if ([IO.Path]::IsPathRooted($outName)) { $outDir = $outName } else { $outDir = Join-Path $PSScriptRoot $outName }
if (-not $Plan) { New-Item -ItemType Directory -Force -Path $outDir | Out-Null }
# tell the app which folder this is and when the script last ran (shown in the app's bill window) - not for -Plan, which must change nothing
if (-not $Plan) { try { [IO.File]::WriteAllText((Join-Path $outDir '_folder.txt'), ($outDir + "`r`n" + (Get-Date).ToString('yyyy-MM-dd HH:mm', $inv) + "`r`n"), (New-Object Text.UTF8Encoding($false))) } catch { } }
if ($Auto) {
  try { Start-Transcript -Path (Join-Path $outDir '_sync.log') -Append | Out-Null } catch { }
  Write-Host ('=== scheduled run ' + (Get-Date).ToString('yyyy-MM-dd HH:mm', $inv) + ' ===')
}
$noDataFile = Join-Path $outDir '_nodata.txt'      # days DeyeCloud has no data for (inverter offline) - not asked again
$pendFile = Join-Path $outDir '_nodata_pending.txt'
# failed runs in a row before this one (from the previous _status.json) - used to decide when to e-mail a warning
$script:prevFail = 0
try { $prevSt = Get-Content -Raw -Encoding UTF8 -Path (Join-Path $outDir '_status.json') -ErrorAction Stop | ConvertFrom-Json; if ($prevSt.failStreak) { $script:prevFail = [int]$prevSt.failStreak } } catch { }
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

# ---------------- MEA e-bills from Gmail (optional) ----------------
# Downloads the PDF of each MEA e-bill email into deye-data\bills. The app reads them when you click the cloud button.
# Gmail needs an App Password (myaccount.google.com/apppasswords). It is stored encrypted for this Windows user only.
function Save-Cfg { $cfg | ConvertTo-Json -Depth 5 | Set-Content -Encoding UTF8 -Path $Config }
function Get-Plain($Sec) {
  $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Sec)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}
function Set-GmailLogin {
  Write-Host ''
  Write-Host 'MEA e-bill from Gmail (optional): the script can download your electricity bill PDFs from Gmail.' -ForegroundColor Cyan
  Write-Host '  You need a Gmail App Password: myaccount.google.com/apppasswords  (2-Step Verification must be ON)'
  $u = Read-Host '  Gmail address [Enter = skip and do not ask again]'
  if (-not $u) {
    Set-CfgValue 'gmailUser' ''
    Save-Cfg
    Write-Host '  Skipped. To set it up later, double-click deye-sync-gmail.cmd'
    return $false
  }
  Set-CfgValue 'gmailUser' ($u.Trim())
  $sec = Read-Host '  App Password (16 letters, hidden while typing)' -AsSecureString
  Set-CfgValue 'gmailAppPasswordDpapi' (ConvertFrom-SecureString $sec)
  Save-Cfg
  Write-Host '  Saved (the App Password is encrypted - it only works for this Windows user on this PC).' -ForegroundColor Green
  return $true
}
function Fill-Imap {
  $script:imapLen = $script:imapS.Read($script:imapBuf, 0, $script:imapBuf.Length)
  $script:imapPos = 0
  if ($script:imapLen -le 0) { throw 'Gmail closed the connection' }
}
function Read-ImapLine {
  $ms = New-Object IO.MemoryStream
  while ($true) {
    if ($script:imapPos -ge $script:imapLen) { Fill-Imap }
    $i = [Array]::IndexOf($script:imapBuf, [byte]10, $script:imapPos, $script:imapLen - $script:imapPos)
    if ($i -ge 0) {
      $ms.Write($script:imapBuf, $script:imapPos, $i - $script:imapPos + 1)
      $script:imapPos = $i + 1
      break
    }
    $ms.Write($script:imapBuf, $script:imapPos, $script:imapLen - $script:imapPos)
    $script:imapPos = $script:imapLen
  }
  return $script:latin1.GetString($ms.ToArray()).TrimEnd("`r", "`n")
}
function Read-ImapBytes([int]$N) {
  $out = New-Object byte[] $N
  $got = 0
  while ($got -lt $N) {
    if ($script:imapPos -ge $script:imapLen) { Fill-Imap }
    $take = [Math]::Min($N - $got, $script:imapLen - $script:imapPos)
    [Array]::Copy($script:imapBuf, $script:imapPos, $out, $got, $take)
    $script:imapPos += $take
    $got += $take
  }
  return ,$out
}
function Invoke-Imap([string]$Cmd) {
  $script:imapTag++
  $tag = 'A' + $script:imapTag
  $b = [Text.Encoding]::ASCII.GetBytes($tag + ' ' + $Cmd + "`r`n")
  $script:imapS.Write($b, 0, $b.Length)
  $script:imapS.Flush()
  $lines = New-Object Collections.ArrayList
  $lits = New-Object Collections.ArrayList
  while ($true) {
    $l = Read-ImapLine
    if ($l.StartsWith($tag + ' ', [StringComparison]::Ordinal)) {
      if (-not $l.StartsWith($tag + ' OK', [StringComparison]::Ordinal)) { throw ('Gmail replied: ' + $l.Substring($tag.Length + 1)) }
      break
    }
    [void]$lines.Add($l)
    if ($l -match '\{(\d+)\}$') { [void]$lits.Add((Read-ImapBytes ([int]$Matches[1]))) }
  }
  return @{ lines = $lines; lits = $lits }
}
function Save-PdfParts([byte[]]$Raw, [string]$Dir, [string]$Uid) {
  $txt = $script:latin1.GetString($Raw)
  $names = New-Object Collections.ArrayList
  $starts = @{}
  foreach ($m in [regex]::Matches($txt, '(?i)application/pdf|\.pdf')) {
    $hs = $txt.LastIndexOf("`n--", $m.Index, [StringComparison]::Ordinal)          # start of this MIME part
    if ($hs -lt 0) { continue }
    $be = $txt.IndexOf("`r`n`r`n", $m.Index, [StringComparison]::Ordinal)
    $sep = 4
    $be2 = $txt.IndexOf("`n`n", $m.Index, [StringComparison]::Ordinal)
    if (($be -lt 0) -or (($be2 -ge 0) -and ($be2 -lt $be))) { $be = $be2; $sep = 2 }
    if ($be -lt 0) { continue }
    $head = $txt.Substring($hs + 1, $be - $hs - 1)
    if ($head -match "`n`r?`n") { continue }           # the match was inside a body, not in part headers
    $bs = $be + $sep
    if ($starts.ContainsKey($bs)) { continue }
    $starts[$bs] = $true
    if ($head -notmatch '(?i)content-transfer-encoding:\s*base64') { continue }
    $end = $txt.IndexOf("`n--", $bs, [StringComparison]::Ordinal)
    if ($end -lt 0) { $end = $txt.Length }
    try { $bytes = [Convert]::FromBase64String(($txt.Substring($bs, $end - $bs) -replace '[^A-Za-z0-9+/=]', '')) } catch { continue }
    if (($bytes.Length -lt 5) -or ($script:latin1.GetString($bytes, 0, 5) -ne '%PDF-')) { continue }
    $name = ''
    if ($head -match '(?i)filename\*?=(?:[\w-]*''[\w-]*'')?"?([^";\r\n]+)') { $name = $Matches[1].Trim() }
    if ($name -notmatch '^[\w .()-]+\.pdf$') { $name = 'mea_bill_' + $Uid + '.pdf' }
    $path = Join-Path $Dir $name
    if (Test-Path $path) { [void]$names.Add($name + ' (already there)') }
    else { [IO.File]::WriteAllBytes($path, $bytes); [void]$names.Add($name) }
  }
  return ,$names
}
function Get-MeaBills {
  $billDir = Join-Path $outDir 'bills'
  New-Item -ItemType Directory -Force -Path $billDir | Out-Null
  try { $plain = (Get-Plain (ConvertTo-SecureString ([string]$cfg.gmailAppPasswordDpapi))) -replace '\s', '' }
  catch { throw 'Cannot read the saved App Password (it was saved on another PC or Windows user). Double-click deye-sync-gmail.cmd' }
  $monthsBack = 13
  if ($cfg.billMonthsBack) { $monthsBack = [int]$cfg.billMonthsBack }
  $since = ([datetime]::ParseExact([string]$cfg.startDate, 'yyyy-MM-dd', $inv)).AddMonths(-$monthsBack)
  $query = 'from:ebill@mea.or.th has:attachment'
  if ($cfg.billQuery) { $query = [string]$cfg.billQuery }
  $query = $query + ' after:' + $since.ToString('yyyy/MM/dd', $inv)
  Write-Host ('Checking Gmail for MEA e-bills (' + [string]$cfg.gmailUser + ') ...')
  $script:latin1 = [Text.Encoding]::GetEncoding(28591)
  $q = { param($t) '"' + (([string]$t) -replace '\\', '\\' -replace '"', '\"') + '"' }
  $client = New-Object Net.Sockets.TcpClient
  try {
    $client.Connect('imap.gmail.com', 993)
    $ssl = New-Object Net.Security.SslStream($client.GetStream(), $false)
    $ssl.AuthenticateAsClient('imap.gmail.com', $null, [Security.Authentication.SslProtocols]::Tls12, $false)
    $ssl.ReadTimeout = 120000
    $script:imapS = $ssl
    $script:imapBuf = New-Object byte[] 65536
    $script:imapLen = 0
    $script:imapPos = 0
    $script:imapTag = 0
    [void](Read-ImapLine)   # greeting
    try { [void](Invoke-Imap ('LOGIN ' + (& $q $cfg.gmailUser) + ' ' + (& $q $plain))) }
    catch { throw ('Gmail login failed (' + $_.Exception.Message + '). Check the Gmail address / App Password, then double-click deye-sync-gmail.cmd') }
    $plain = $null
    # search "All Mail" so bills that were archived or labelled are found too
    $box = '"INBOX"'
    foreach ($l in (Invoke-Imap 'LIST "" "*"').lines) {
      if ($l -match '^\* LIST \(([^)]*)\) \S+ (.+)$') {
        $fl = $Matches[1]; $nm = $Matches[2]
        if ($fl -match '\\All') { $box = $nm }
      }
    }
    $uv = '0'
    foreach ($l in (Invoke-Imap ('EXAMINE ' + $box)).lines) { if ($l -match 'UIDVALIDITY (\d+)') { $uv = $Matches[1] } }
    $uids = New-Object Collections.ArrayList
    foreach ($l in (Invoke-Imap ('UID SEARCH X-GM-RAW ' + (& $q $query))).lines) {
      if ($l -match '^\* SEARCH(.*)$') { foreach ($x in ($Matches[1].Trim() -split '\s+')) { if ($x) { [void]$uids.Add($x) } } }
    }
    $doneFile = Join-Path $billDir '_fetched.txt'
    $done = @{}
    if (Test-Path $doneFile) { foreach ($l in (Get-Content -Path $doneFile)) { if ($l) { $done[$l.Trim()] = $true } } }
    $new = @($uids | Where-Object { -not $done.ContainsKey($uv + ':' + $_) })
    Write-Host ('  MEA e-bill emails since ' + $since.ToString('yyyy-MM-dd', $inv) + ': ' + $uids.Count + '  (new: ' + $new.Count + ')')
    $cnt = 0
    foreach ($uid in @($new | Select-Object -First 100)) {
      $r = Invoke-Imap ('UID FETCH ' + $uid + ' BODY.PEEK[]')
      if ($r.lits.Count -lt 1) { continue }
      $saved = Save-PdfParts $r.lits[0] $billDir $uid
      if ($saved.Count -gt 0) { Write-Host ('  bill saved: ' + ($saved -join ', ')); $cnt++ }
      else { Write-Host ('  email ' + $uid + ': no PDF attachment found') -ForegroundColor Yellow }
      Add-Content -Path $doneFile -Value ($uv + ':' + $uid)
    }
    try { [void](Invoke-Imap 'LOGOUT') } catch { }
    Write-Host ('  Bills done: ' + $cnt + ' new PDF(s) in ' + $billDir) -ForegroundColor Green
  } finally {
    $client.Close()
  }
}

function Send-Summaries {
  # monthly summaries prepared by the app (deye-data\_outbox\summary_YYYY-MM.html) -> e-mail via Gmail, then move to _outbox\sent
  $ob = Join-Path $outDir '_outbox'
  if (-not (Test-Path $ob)) { return }
  $files = @(Get-ChildItem -Path $ob -Filter 'summary_*.html' -File -ErrorAction SilentlyContinue)
  if ($files.Count -eq 0) { return }
  $sent = Join-Path $ob 'sent'
  New-Item -ItemType Directory -Force -Path $sent | Out-Null
  $pw = (Get-Plain (ConvertTo-SecureString ([string]$cfg.gmailAppPasswordDpapi))) -replace '\s', ''
  $to = [string]$cfg.summaryTo
  if (-not $to) { $to = [string]$cfg.gmailUser }
  $smtp = New-Object Net.Mail.SmtpClient('smtp.gmail.com', 587)
  $smtp.EnableSsl = $true
  $smtp.Credentials = New-Object Net.NetworkCredential([string]$cfg.gmailUser, $pw)
  try {
    foreach ($f in $files) {
      $html = [IO.File]::ReadAllText($f.FullName, [Text.Encoding]::UTF8)
      $subj = 'Solar Insight - monthly summary'
      if ($html -match '<title>([^<]+)</title>') { $subj = [Net.WebUtility]::HtmlDecode($Matches[1]) }
      $msg = New-Object Net.Mail.MailMessage([string]$cfg.gmailUser, $to)
      $msg.Subject = $subj
      $msg.SubjectEncoding = [Text.Encoding]::UTF8
      $msg.IsBodyHtml = $true
      # charts are separate PNG files (summary_YYYY-MM_<cid>.png) shown inline via cid:
      $av = [Net.Mail.AlternateView]::CreateAlternateViewFromString($html, [Text.Encoding]::UTF8, 'text/html')
      $pngs = New-Object Collections.ArrayList
      $cids = @{}
      foreach ($cm in [regex]::Matches($html, 'cid:([A-Za-z0-9_-]+)')) {
        $cid = $cm.Groups[1].Value
        if ($cids.ContainsKey($cid)) { continue }
        $cids[$cid] = $true
        $png = Join-Path $ob ($f.BaseName + '_' + $cid + '.png')
        if (Test-Path $png) {
          $lr = New-Object Net.Mail.LinkedResource($png, 'image/png')
          $lr.ContentId = $cid
          $av.LinkedResources.Add($lr)
          [void]$pngs.Add($png)
        }
      }
      $msg.AlternateViews.Add($av)
      $ok = $false
      try {
        $smtp.Send($msg)
        $ok = $true
        Write-Host ('  summary e-mailed to ' + $to + ': ' + $f.Name) -ForegroundColor Green
      } catch {
        Write-Host ('  could not e-mail ' + $f.Name + ': ' + $_.Exception.Message) -ForegroundColor Yellow
      } finally { $msg.Dispose() }
      if ($ok) {
        Move-Item -Force -Path $f.FullName -Destination (Join-Path $sent $f.Name)
        foreach ($p in $pngs) { Move-Item -Force -Path $p -Destination (Join-Path $sent (Split-Path $p -Leaf)) }
      }
    }
  } finally { $smtp.Dispose(); $pw = $null }
}

# result of this run for the app (deye-data\_status.json) - a scheduled run has no window, so failures were silent before
$script:warn = New-Object Collections.ArrayList
$script:runSaved = 0
function Send-FailAlert([string]$Msg, [int]$Streak) {
  # A scheduled run has no window, and DeyeCloud keeps detailed history only about 90 days: a failure nobody notices loses data for good.
  if ((-not $cfg.gmailUser) -or (-not $cfg.gmailAppPasswordDpapi) -or ($cfg.alertOnFail -eq $false)) { return }
  $pw = (Get-Plain (ConvertTo-SecureString ([string]$cfg.gmailAppPasswordDpapi))) -replace '\s', ''
  $to = [string]$cfg.summaryTo
  if (-not $to) { $to = [string]$cfg.gmailUser }
  $smtp = New-Object Net.Mail.SmtpClient('smtp.gmail.com', 587)
  $smtp.EnableSsl = $true
  $smtp.Credentials = New-Object Net.NetworkCredential([string]$cfg.gmailUser, $pw)
  $mail = New-Object Net.Mail.MailMessage([string]$cfg.gmailUser, $to)
  try {
    $mail.Subject = 'Solar Insight - daily data download is failing (' + $Streak + ' runs in a row)'
    $mail.Body = ('The daily download from DeyeCloud failed ' + $Streak + ' runs in a row.' + "`r`n" +
      'Last error: ' + $Msg + "`r`n`r`n" +
      'DeyeCloud keeps detailed history for about 90 days. Days older than that cannot be downloaded again.' + "`r`n" +
      'To fix: double-click deye-sync.cmd in the Solar-Insight folder and follow the message on screen.' + "`r`n" +
      'Log file: ' + (Join-Path $outDir '_sync.log') + "`r`n")
    $smtp.Send($mail)
    Write-Host ('  warning e-mailed to ' + $to)
  } finally { $mail.Dispose(); $smtp.Dispose(); $pw = $null }
}
function Write-RunStatus([bool]$Ok, [string]$Msg) {
  # failStreak counts failed SCHEDULED runs in a row. A run by hand does not add to it (the person saw the error); only a full successful run clears it.
  $streak = $script:prevFail
  if ($Ok -and (-not $Gmail)) { $streak = 0 }
  elseif ((-not $Ok) -and $Auto) { $streak = $script:prevFail + 1 }
  # e-mail on the 2nd failed scheduled run in a row (one bad morning is usually DeyeCloud itself), then once a week while it lasts
  if ($Auto -and (-not $Ok) -and ($streak -ge 2) -and ((($streak - 2) % 7) -eq 0)) {
    try { Send-FailAlert $Msg $streak } catch { Write-Host ('Warning e-mail: ' + $_.Exception.Message) -ForegroundColor Yellow; [void]$script:warn.Add('Warning e-mail: ' + $_.Exception.Message) }
  }
  try {
    $st = [ordered]@{ time = (Get-Date).ToString('yyyy-MM-dd HH:mm', $inv); ok = $Ok; auto = [bool]$Auto; saved = $script:runSaved; failStreak = $streak; message = $Msg; warnings = @($script:warn) }
    [IO.File]::WriteAllText((Join-Path $outDir '_status.json'), ($st | ConvertTo-Json -Depth 4), (New-Object Text.UTF8Encoding($false)))
  } catch { }
}
function Test-PartialFile([string]$Path, [string]$Day) {
  # every day file starts with {"type":"deye-history","date":"...","deviceSn":"...","tz":"...","savedAt":"2026-12-04T07:00:15",...
  # saved on (or before) its own date = downloaded while that day was still running, so the afternoon and evening are missing
  try {
    $fs = [IO.File]::OpenRead($Path)
    try { $buf = New-Object byte[] 400; $n = $fs.Read($buf, 0, 400) } finally { $fs.Close() }
    $head = [Text.Encoding]::UTF8.GetString($buf, 0, $n)
    if ($head -match '"savedAt":"(\d{4}-\d{2}-\d{2})') { return ($Matches[1] -le $Day) }
  } catch { }
  return $false
}
# Days to download: every missing day since startDate, the newest day again, and any recent day whose file is only part of the day.
# (Before v2.2.21 only the newest file was re-checked: if "yesterday" failed once while "today" worked, yesterday stayed half a day for ever.)
function Get-DaysToFetch {
  $have = @{}
  foreach ($f in @(Get-ChildItem -Path $outDir -Filter 'deye_*.json' -ErrorAction SilentlyContinue)) { $have[$f.BaseName.Substring(5)] = $f.FullName }
  $lastHave = ''
  if ($have.Count -gt 0) { $lastHave = @($have.Keys | Sort-Object)[-1] }
  $noData = @{}
  if (Test-Path $noDataFile) { foreach ($l in (Get-Content -Path $noDataFile)) { if ($l) { $noData[$l.Trim()] = $true } } }
  $start = [datetime]::ParseExact([string]$cfg.startDate, 'yyyy-MM-dd', $inv)
  $today = (Get-Date).Date
  $recent = $today.AddDays(-80).ToString('yyyy-MM-dd', $inv)   # older days are no longer on DeyeCloud (about 90 days) - asking again cannot help
  $days = New-Object System.Collections.Generic.List[string]
  for ($d = $start; $d -le $today; $d = $d.AddDays(1)) {
    $k = $d.ToString('yyyy-MM-dd', $inv)
    $want = ((-not $have.ContainsKey($k)) -and (-not $noData.ContainsKey($k))) -or ($lastHave -and ($k -ge $lastHave))
    if ((-not $want) -and $have.ContainsKey($k) -and ($k -ge $recent) -and (-not $noData.ContainsKey($k)) -and (Test-PartialFile $have[$k] $k)) { $want = $true }
    if ($want) { $days.Add($k) }
  }
  return ,$days
}
if ($Plan) {
  if (-not $cfg.startDate) { Write-Host 'The config has no "startDate" (yyyy-MM-dd) - download the config from the app again.' -ForegroundColor Red; exit 1 }
  $planDays = Get-DaysToFetch
  foreach ($d in $planDays) { Write-Host ('PLAN ' + $d) }
  Write-Host ('Days the next run would download: ' + $planDays.Count)
  exit 0
}
try {
$doBills = $false
if ($Gmail) { $doBills = Set-GmailLogin }
elseif (($null -eq $cfg.gmailUser) -and (-not $Auto)) { $doBills = Set-GmailLogin }
elseif ($cfg.gmailUser) { $doBills = $true }
if ($doBills) {
  try { Get-MeaBills }
  catch { Write-Host ('MEA e-bill: ' + $_.Exception.Message) -ForegroundColor Yellow; [void]$script:warn.Add('MEA e-bill: ' + $_.Exception.Message) }
  try { Send-Summaries }
  catch { Write-Host ('Monthly summary e-mail: ' + $_.Exception.Message) -ForegroundColor Yellow; [void]$script:warn.Add('Monthly summary e-mail: ' + $_.Exception.Message) }
}
if ($Gmail) { Write-RunStatus $true 'Gmail setup / bills only'; Write-Host ''; Write-Host 'Next: open Solar Insight and click the cloud button - new bills will show up for checking.'; exit 0 }
Write-Host ''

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
# measure points per request. DeyeCloud refuses longer lists ("list too long") - 5 is what it accepts in practice.
# (Before v2.2.21 every run started at 20 and halved twice; those two refused calls were the "TerminatingError" lines in the log of every healthy run.)
$script:chunk = 5
if ($cfg.chunk) { $script:chunk = [int][Math]::Max(1, [int]$cfg.chunk) }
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
    $i += $n
    if ($cnt -eq 0) { continue }   # this group has no data - still ask the other groups (was: break -> columns missing)
    $rows += $cnt
    [void]$raws.Add($txt)
    Start-Sleep -Milliseconds 150
  }
  return @{ raws = $raws; rows = $rows }
}

# a day goes into _nodata.txt only after 2 runs (on different dates) both got "no data" - one empty reply can be a DeyeCloud hiccup
$pend = @{}
if (Test-Path $pendFile) { foreach ($l in (Get-Content -Path $pendFile)) { $p = ([string]$l).Trim() -split '\s+'; if ($p.Count -ge 2) { $pend[$p[0]] = $p[1] } } }
$runDay = (Get-Date).ToString('yyyy-MM-dd', $inv)
$today = (Get-Date).Date
$days = Get-DaysToFetch
$oldNoData = $today.AddDays(-2).ToString('yyyy-MM-dd', $inv)
$keepFrom = $today.AddDays(-7).ToString('yyyy-MM-dd', $inv)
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
    if ($res -and ($day -lt $oldNoData)) {
      if ($pend.ContainsKey($day) -and ($pend[$day] -ne $runDay)) { Add-Content -Path $noDataFile -Value $day; $pend.Remove($day) }
      elseif (-not $pend.ContainsKey($day)) { $pend[$day] = $runDay }
    }
    continue
  }
  if ($pend.ContainsKey($day)) { $pend.Remove($day) }
  $wrap = '{"type":"deye-history","date":"' + $day + '","deviceSn":"' + $sn + '","tz":"' + $tz + '","savedAt":"' + (Get-Date).ToString('s', $inv) + '","parts":[' + (@($res.raws) -join ',') + ']}'
  $path = Join-Path $outDir ('deye_' + $day + '.json')
  # A re-download can come back with fewer measure-point groups than the file already holds (DeyeCloud answered one group empty).
  # For a recent day keep the existing file - it is tried again on the next run - rather than swap good columns for nothing.
  if (($day -ge $keepFrom) -and (Test-Path $path)) {
    $oldParts = 0
    try { $oldParts = ([regex]::Matches([IO.File]::ReadAllText($path), '"dataList":\[')).Count } catch { }
    if ($res.raws.Count -lt $oldParts) {
      Write-Host (' incomplete reply (' + $res.raws.Count + ' of ' + $oldParts + ' groups) - kept the existing file')
      [void]$script:warn.Add($day + ': DeyeCloud reply was incomplete - kept the existing file, it is tried again on the next run')
      continue
    }
  }
  [IO.File]::WriteAllText($path, $wrap, (New-Object Text.UTF8Encoding($false)))
  Write-Host (' saved (' + $res.raws.Count + ' part)')
  $saved++
  $script:runSaved = $saved
  Start-Sleep -Milliseconds 300
}
try { [IO.File]::WriteAllLines($pendFile, [string[]]@($pend.Keys | Sort-Object | ForEach-Object { $_ + ' ' + $pend[$_] })) } catch { }
Write-Host ''
Write-Host ('Done: ' + $saved + ' day(s) saved to ' + $outDir)
Write-Host 'Next: open Solar Insight and click the cloud button.'
if ($failed -gt 0) { [void]$script:warn.Add([string]$failed + ' day(s) failed to download - run again later') }
Write-RunStatus $true ('Done: ' + $saved + ' day(s) saved')
} catch {
  Write-Host ('ERROR: ' + $_.Exception.Message) -ForegroundColor Red
  Write-RunStatus $false $_.Exception.Message
  if (-not $Auto) { throw }
} finally {
  if ($Auto) { try { Stop-Transcript | Out-Null } catch { } }   # always close the log, also after an error
}
