<#
    SQL Day 6 example: restore a copy of a database to a point in time.

    Reads msdb for the newest full backup before -StopAt and every log backup
    after it, restores them in order to -NewName WITH MOVE and NORECOVERY,
    stops at -StopAt, recovers the copy, and reports how long it took.
    It never touches the live database.
#>
param(
    [string]$ServerInstance = 'LAB-SQL01',
    [string]$Database = 'LabApp',
    [string]$NewName = 'LabApp_Restore',
    [Parameter(Mandatory)]
    [datetime]$StopAt
)

$sql = @{ ServerInstance = $ServerInstance }
$stop = $StopAt.ToString('yyyy-MM-ddTHH:mm:ss')
$history = Invoke-Sqlcmd @sql -Query "SELECT b.type, b.backup_finish_date, m.physical_device_name
    FROM msdb.dbo.backupset AS b JOIN msdb.dbo.backupmediafamily AS m ON b.media_set_id = m.media_set_id
    WHERE b.database_name = '$Database' ORDER BY b.backup_finish_date"

$full = $history | Where-Object { $_.type -eq 'D' -and $_.backup_finish_date -lt $StopAt } | Select-Object -Last 1
if (-not $full) { throw "No full backup of $Database before $stop." }
$logs = $history | Where-Object { $_.type -eq 'L' -and $_.backup_finish_date -gt $full.backup_finish_date }

$time = Measure-Command {
    Invoke-Sqlcmd @sql -Query "RESTORE DATABASE [$NewName] FROM DISK = N'$($full.physical_device_name)'
        WITH MOVE N'$Database' TO N'D:\SQLData\$NewName.mdf', MOVE N'$($Database)_log' TO N'D:\SQLLogs\$($NewName)_log.ldf', NORECOVERY"
    $applied = 0
    foreach ($log in $logs) {
        Invoke-Sqlcmd @sql -Query "RESTORE LOG [$NewName] FROM DISK = N'$($log.physical_device_name)' WITH NORECOVERY, STOPAT = '$stop'"
        $applied++
        if ($log.backup_finish_date -ge $StopAt) { break }
    }
    Invoke-Sqlcmd @sql -Query "RESTORE DATABASE [$NewName] WITH RECOVERY"
}

[pscustomobject]@{
    Copy        = $NewName
    StoppedAt   = $stop
    FullBackup  = Split-Path -Path $full.physical_device_name -Leaf
    LogsApplied = $applied
    Seconds     = [math]::Round($time.TotalSeconds, 1)
}
