<#
    pingcheck.ps1 - ping every server in servers.txt, log who answered,
    and exit with the number that didn't (for Task Scheduler's Last Run Result).
#>
$list = Join-Path -Path $PSScriptRoot -ChildPath 'servers.txt'
$log  = Join-Path -Path $PSScriptRoot -ChildPath 'pingcheck.log'

if (-not (Test-Path -Path $list)) {
    Write-Warning "Can't find $list"
    exit 99
}

# Skip blank lines and ; comments, the same as the batch file's for /f
$servers = Get-Content -Path $list | Where-Object { $_ -and $_ -notmatch '^\s*;' }

$results = foreach ($server in $servers) {
    [pscustomobject]@{
        Time     = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
        Server   = $server.Trim()
        Answered = Test-Connection -ComputerName $server.Trim() -Count 1 -Quiet
    }
}

$results | Format-Table -AutoSize
$results | ForEach-Object { "$($_.Time) $($_.Server) $(if ($_.Answered) { 'answered' } else { 'NO REPLY' })" } |
    Add-Content -Path $log

$failed = @($results | Where-Object { -not $_.Answered }).Count
"$failed of $($results.Count) servers didn't answer."
exit $failed
