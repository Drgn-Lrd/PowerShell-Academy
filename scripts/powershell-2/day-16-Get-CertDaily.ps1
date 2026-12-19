<#
    Day 16 example: the daily certificate check, written to run unattended.

    Never asks for anything. Writes a log line per server to C:\Lab\Logs\certdaily.log
    and a CSV report to C:\Lab\Reports. If any server failed or wasn't reached, it
    writes an Application event (if the LabCertReport source exists) and ends with
    exit code 1, so the scheduled task shows a failure.
#>
param(
    [string]$ServerFile = 'C:\Lab\servers.txt',
    [int]$WarnDays = 60,
    [string]$LogPath = 'C:\Lab\Logs\certdaily.log',
    [string]$ReportFolder = 'C:\Lab\Reports'
)

$ErrorActionPreference = 'Stop'      # any unexpected error stops the run, and is logged below

function Write-Log {
    param([string]$Message, [string]$Level = 'INFO')
    Add-Content -Path $LogPath -Value ('{0}  {1,-6}  {2}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Level, $Message)
}

$problems = 0
try {
    Write-Log "Run started as $env:USERNAME"
    $servers = Get-Content -Path $ServerFile | ForEach-Object { $_.Trim() } | Where-Object { $_ }

    $rows = foreach ($server in $servers) {
        try {
            $certs = Invoke-Command -ComputerName $server -ScriptBlock { Get-ChildItem -Path Cert:\LocalMachine\My } -ErrorAction Stop
            $soon  = @($certs | Where-Object { $_.NotAfter -lt (Get-Date).AddDays($WarnDays) })
            $state = if ($soon.Count) { 'Fail' } else { 'Pass' }
            if ($soon.Count) { $problems++ }
            Write-Log -Level $(if ($soon.Count) { 'WARN' } else { 'INFO' }) -Message "${server}: $state, $($soon.Count) certificate(s) inside $WarnDays days"
            [pscustomobject]@{ Server = $server; Result = $state; Soon = $soon.Count }
        }
        catch {
            $problems++
            Write-Log -Level FAILED -Message "${server}: not reached. Check the name and WinRM (Test-WSMan $server)."
            [pscustomobject]@{ Server = $server; Result = 'Not reached'; Soon = '' }
        }
    }

    $csv = Join-Path -Path $ReportFolder -ChildPath ('certdaily-{0}.csv' -f (Get-Date -Format 'yyyy-MM-dd'))
    $rows | Export-Csv -Path $csv -NoTypeInformation
    Write-Log "Report saved to $csv"
}
catch {
    $problems++
    Write-Log -Level FAILED -Message "Run stopped: $($_.Exception.Message)"
}

if ($problems) {
    Write-Log -Level FAILED -Message "$problems problem(s) found"
    try { Write-EventLog -LogName Application -Source LabCertReport -EventId 1001 -EntryType Error -Message "Cert report: $problems problem(s). See $LogPath" }
    catch { Write-Log -Level WARN -Message 'Could not write the event: register the LabCertReport source once with New-EventLog.' }
    exit 1
}
Write-Log 'Run finished with no problems'
exit 0
