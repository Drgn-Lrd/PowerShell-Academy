<#
    Day 15 example: run the certificate check on every server at once,
    and give a pass or fail for every exact server name on the list.

    Pass: no certificate expired or inside -WarnDays.
    Fail: at least one is. Not reached: the server didn't answer.
#>
[CmdletBinding()]
param(
    [string]$ServerFile = 'C:\Lab\servers.txt',
    [ValidateRange(1, 365)][int]$WarnDays = 60,
    [ValidateRange(1, 64)][int]$ThrottleLimit = 16
)

$servers = Get-Content -Path $ServerFile | ForEach-Object { $_.Trim() } | Where-Object { $_ }

# The check that runs ON each server. $using: hands it our local $WarnDays.
$check = {
    $now = Get-Date
    foreach ($cert in Get-ChildItem -Path Cert:\LocalMachine\My) {
        [pscustomobject]@{
            Subject  = $cert.Subject
            DaysLeft = ($cert.NotAfter - $now).Days
            Problem  = ($cert.NotAfter - $now).Days -le $using:WarnDays
        }
    }
}

$all = Invoke-Command -ComputerName $servers -ScriptBlock $check -ThrottleLimit $ThrottleLimit `
    -ErrorAction SilentlyContinue -ErrorVariable failed

# One row per server on the list, in the list's order.
$report = foreach ($server in $servers) {
    $mine = $all | Where-Object PSComputerName -eq $server
    if (-not $mine -and ($failed.TargetObject -contains $server -or $server -notin $all.PSComputerName)) {
        [pscustomobject]@{ Server = $server; Result = 'Not reached'; Certs = 0; Problems = '' }
        continue
    }
    $bad = $mine | Where-Object Problem
    [pscustomobject]@{
        Server   = $server
        Result   = if ($bad) { 'Fail' } else { 'Pass' }
        Certs    = @($mine).Count
        Problems = ($bad | ForEach-Object { "$($_.Subject) ($($_.DaysLeft) days)" }) -join '; '
    }
}

$report | Format-Table -AutoSize
$report | Group-Object -Property Result | Select-Object -Property Name, Count
