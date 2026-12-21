# Day 20: Capstone: scheduled certificate expiry report

**Goal:** put the month together in one tool other people can run safely: a scheduled certificate expiry report for a list of exact server names, with a log and an HTML report.

**Time:** the full lunch hour. Take two if you need them.

## The job

Your team lead asks: *"Every morning, I want a report of every certificate on our web and SQL servers that expires in the next 60 days, and a list of any server the report couldn't check. It has to run on its own, and I want to be able to see what it did."*

## Requirements

Your script must:

1. Take parameters with validation: `-ServerFile` (must exist), `-WarnDays` (1 to 365, default 60), `-ReportFolder` and `-LogPath`.
2. Have full comment-based help: `.SYNOPSIS`, `.DESCRIPTION`, a `.PARAMETER` for each parameter, and at least two `.EXAMPLE` blocks.
3. Read exact server names from the file, ignoring blank lines and stray spaces.
4. Run the certificate check on every server **at once** with `Invoke-Command`, with a sensible `-ThrottleLimit`.
5. Give every server on the list a result: **OK**, **Attention** (a certificate expired or inside `-WarnDays`) or **Not reached**.
6. Write a log line for the start, for each server, and for the end, in the Day 7 layout.
7. Write an HTML report to the report folder, named with the date, with a summary line at the top and the certificates needing attention flagged.
8. Never ask for anything, change nothing on any server, and end with exit code `1` if any server needs attention or wasn't reached, `0` otherwise.
9. Use splatting for any command with more than three parameters, and `#region` blocks to organize the script.

Then schedule it (Day 16) to run daily at 6:00 AM as a group managed service account.

Try it yourself first. The reference solution is below if you get stuck, and to compare with afterwards.

!!! info "Automate it"
    Picture the manual version: sign in to each server, open the certificate console, sort by expiry, write down anything close, and remember which servers you couldn't reach. Every morning. This script does it in seconds, on every server at once, and its log proves it ran.

## Reference solution

```powershell
<#
.SYNOPSIS
    Reports certificates that expire soon on a list of servers, as an HTML page and a log.

.DESCRIPTION
    Checks Cert:\LocalMachine\My on every server in -ServerFile at once. Every server
    gets a result: OK, Attention (a certificate expired or inside -WarnDays) or Not
    reached. Writes a dated HTML report and a log, and changes nothing on any server.
    Ends with exit code 1 if any server needs attention or wasn't reached, so a
    scheduled task shows the failure.

.PARAMETER ServerFile
    A text file with one exact server name per line. Blank lines and spaces are ignored.

.PARAMETER WarnDays
    How many days ahead counts as Attention. 1 to 365. The default is 60.

.PARAMETER ReportFolder
    The folder for the HTML report. The file is named certreport-yyyy-MM-dd.html.

.PARAMETER LogPath
    The log file. Lines are added to the end, so one file holds every run.

.EXAMPLE
    .\day-20-Invoke-CertExpiryReport.ps1
    Checks every server in C:\Lab\servers.txt with a 60-day warning.

.EXAMPLE
    .\day-20-Invoke-CertExpiryReport.ps1 -WarnDays 30 -ReportFolder C:\Lab\Reports\Weekly
    Uses a 30-day warning and saves the report in another folder.

.NOTES
    Month 2 capstone. Schedule it with the lines at the end of the lesson.
#>
[CmdletBinding()]
param(
    [ValidateScript({ Test-Path -Path $_ -PathType Leaf })]
    [string]$ServerFile = 'C:\Lab\servers.txt',

    [ValidateRange(1, 365)]
    [int]$WarnDays = 60,

    [ValidateScript({ Test-Path -Path $_ -PathType Container })]
    [string]$ReportFolder = 'C:\Lab\Reports',

    [string]$LogPath = 'C:\Lab\Logs\certreport.log'
)

#region Functions
function Write-Log {
    param([string]$Message, [ValidateSet('INFO', 'WARN', 'FAILED')][string]$Level = 'INFO')
    $line = '{0}  {1,-6}  {2}  {3}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Level, $env:USERNAME, $Message
    Add-Content -Path $LogPath -Value $line
}
#endregion

#region Collect
Write-Log -Message "Run started on $env:COMPUTERNAME with a $WarnDays-day warning"
$servers = Get-Content -Path $ServerFile | ForEach-Object { $_.Trim() } | Where-Object { $_ }

# Runs on each server. $using:WarnDays brings our value along.
$check = {
    $now = Get-Date
    foreach ($cert in Get-ChildItem -Path Cert:\LocalMachine\My) {
        $daysLeft = ($cert.NotAfter - $now).Days
        [pscustomobject]@{
            Subject  = $cert.Subject
            Expires  = $cert.NotAfter
            DaysLeft = $daysLeft
            State    = if ($daysLeft -lt 0) { 'Expired' } elseif ($daysLeft -le $using:WarnDays) { 'Warning' } else { 'OK' }
        }
    }
}
$remote = @{
    ComputerName  = $servers
    ScriptBlock   = $check
    ThrottleLimit = 16
    ErrorAction   = 'SilentlyContinue'
    ErrorVariable = 'unreachable'
}
$certs = Invoke-Command @remote
#endregion

#region Judge every server on the list
$summary = foreach ($server in $servers) {
    $mine = @($certs | Where-Object PSComputerName -eq $server)
    if (-not $mine) {
        Write-Log -Level FAILED -Message "${server}: not reached. Check the name, then Test-WSMan $server"
        [pscustomobject]@{ Server = $server; Result = 'Not reached'; Certificates = 0; Attention = 0 }
        continue
    }
    $bad = @($mine | Where-Object State -ne 'OK')
    $result = if ($bad) { 'Attention' } else { 'OK' }
    Write-Log -Level $(if ($bad) { 'WARN' } else { 'INFO' }) -Message "${server}: $result, $($bad.Count) of $($mine.Count) certificate(s) need attention"
    [pscustomobject]@{ Server = $server; Result = $result; Certificates = $mine.Count; Attention = $bad.Count }
}
$attention = $certs | Where-Object State -ne 'OK' | Sort-Object -Property DaysLeft
#endregion

#region Report
$okCount  = @($summary | Where-Object Result -eq 'OK').Count
$headline = "Checked $($servers.Count) servers: $okCount OK, " +
            "$(@($summary | Where-Object Result -eq 'Attention').Count) need attention, " +
            "$(@($summary | Where-Object Result -eq 'Not reached').Count) not reached."
$style = '<style>body{font-family:Segoe UI,sans-serif} table{border-collapse:collapse} td,th{border:1px solid #999;padding:4px 8px}</style>'

# Each table as an HTML fragment, then one page around them.
$serverTable = $summary | ConvertTo-Html -Fragment -Property Server, Result, Certificates, Attention
$certTable   = $attention | ConvertTo-Html -Fragment -Property PSComputerName, Subject, Expires, DaysLeft, State
$body = "<h1>Certificate expiry report</h1><p>$headline</p>" +
        "<h2>Servers</h2>$serverTable" +
        "<h2>Certificates needing attention</h2>$certTable" +
        "<p>Generated $(Get-Date -Format 'yyyy-MM-dd HH:mm') on $env:COMPUTERNAME. Warning window: $WarnDays days.</p>"
$page = @{
    Title = "Certificate report $(Get-Date -Format 'yyyy-MM-dd')"
    Head  = "<title>Certificate report</title>$style"
    Body  = $body
}
$reportPath = Join-Path -Path $ReportFolder -ChildPath ('certreport-{0}.html' -f (Get-Date -Format 'yyyy-MM-dd'))
ConvertTo-Html @page | Set-Content -Path $reportPath
Write-Log -Message "Report saved to $reportPath. $headline"
#endregion

$headline
if ($summary | Where-Object Result -ne 'OK') { exit 1 }
exit 0
```

To schedule it (Day 16), on your lab VM, as an admin:

```{.powershell .no-try}
$task = @{
    TaskName    = 'Certificate expiry report'
    TaskPath    = '\Lab\'
    Action      = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument '-NoProfile -NonInteractive -File "C:\Lab\Scripts\day-20-Invoke-CertExpiryReport.ps1"'
    Trigger     = New-ScheduledTaskTrigger -Daily -At 6:00AM
    Principal   = New-ScheduledTaskPrincipal -UserId 'LAB\gmsa-certrpt$' -LogonType Password
    Description = 'Daily certificate expiry report (Month 2 capstone)'
}
Register-ScheduledTask @task
```

## Lab

1. Write your own version first, using the requirements. Use the reference only when stuck.
2. Run it with `LAB-FAKE99` in the server list. Check it's in the log, in the HTML report, and that the exit code (`$LASTEXITCODE`) is `1`.
3. Read the HTML file with `Get-Content`. Is every server on the list in the servers table?
4. Run `Get-Help` on your script with `-Full`. Does every parameter have help, and do both examples run?
5. Register it as a scheduled task in the practice console, start it, and check `LastTaskResult` and the log.
6. Stretch: add a `-ExcludeSelfSigned` switch that leaves self-signed certificates out of the attention list.
7. Stretch: make the certificate check a function in your LabCert module (Day 17), and have the report call it on each server.

## Sample report

```text
Checked 4 servers: 1 OK, 2 need attention, 1 not reached.

Servers
LAB-WEB01   Attention    3 certificates, 2 need attention
LAB-WEB02   Attention    1 certificate,  1 needs attention
LAB-SQL01   OK           1 certificate
LAB-FAKE99  Not reached

Certificates needing attention
LAB-WEB01  CN=old-app.lab.local     -30 days  Expired
LAB-WEB01  CN=lab-test.lab.local     28 days  Warning
LAB-WEB02  CN=lab-web02.lab.local    50 days  Warning
```

## Check yourself

1. Why does every server on the list get a row, even the ones that didn't answer?

    ??? question "Answer"
        Otherwise a server that wasn't checked looks the same as a healthy one: it just isn't there. "Not reached" makes the gap visible, and the exit code makes it a failure.

2. Why does the script end with `exit 1` when something needs attention?

    ??? question "Answer"
        A scheduled task shows the exit code as its last result, so monitoring can alert on it without anyone reading the report.

3. Name three things in the script that make it safe to run unattended.

    ??? question "Answer"
        Any three of: it never asks for input, it changes nothing, it logs every server, failures can't stop the run (each server is judged separately), it validates its parameters, and it sets an exit code.

4. What would you check before giving this script to a colleague to schedule on their servers?

    ??? question "Answer"
        That the help explains every parameter with examples, that it's been run with `-WhatIf` style care (here it changes nothing), that the server list and paths are parameters rather than hard-coded, and that the account it runs as has only the rights it needs.

**Well done.** You can now write PowerShell tools that other people can run safely: they take parameters, handle errors, log what they did and run on their own. Month 3 is about designing bigger automation, proving it works, and keeping it secure.
