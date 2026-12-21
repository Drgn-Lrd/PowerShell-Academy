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
