<#
.SYNOPSIS
    Clears old IIS log files on a list of web servers.
.DESCRIPTION
    For each server in the list, deletes IIS log files older than the
    retention period from the default IIS log folder, over the admin share.
    Runs in preview mode unless -Apply is used.
#>
# >> STEP 1: Says it deletes old IIS logs. Preview by default. Good sign.

param(
    # File with exact server names, one per line.
    [string]$ServerList = 'C:\Lab\servers.txt',

    # Keep this many days of logs.
    [int]$RetentionDays = 30,

    # Without this switch, nothing is deleted.
    [switch]$Apply
)
# >> STEP 2: Inputs are a server list file, a number of days, and a switch.
#    Note the default list path. On a real server, check what's in that file!

$cutoff  = (Get-Date).AddDays(-$RetentionDays)
$servers = Get-Content -Path $ServerList | Where-Object { $_.Trim() -ne '' }

foreach ($server in $servers) {
    $server = $server.Trim()

    # The default IIS log location, reached through the C$ admin share.
    $logPath = "\\$server\C$\inetpub\logs\LogFiles"

    # Skip servers where the folder can't be reached, and say so.
    if (-not (Test-Path -Path $logPath)) {
        Write-Warning "$server : can't reach $logPath, skipped"
        continue
    }
    # >> STEP 4: Checks the path first, warns and skips. Good.

    # Find .log files older than the cutoff, in every site's subfolder.
    $old = Get-ChildItem -Path $logPath -Filter '*.log' -File -Recurse |
        Where-Object { $_.LastWriteTime -lt $cutoff }

    $sizeMB = [math]::Round(($old | Measure-Object -Property Length -Sum).Sum / 1MB, 1)
    Write-Output "$server : $($old.Count) files, $sizeMB MB older than $RetentionDays days"

    # Delete only when -Apply was given; otherwise preview with -WhatIf.
    $old | Remove-Item -WhatIf:(-not $Apply)
    # >> STEP 3: THE change. Remove-Item on old .log files under inetpub\logs.
    # >> STEP 4: -WhatIf is on unless -Apply is used. Good.
}
# >> STEP 5: Output is one summary line per server. No log file is written.
#    Suggest: add a log so there's a record of exactly what was deleted.
