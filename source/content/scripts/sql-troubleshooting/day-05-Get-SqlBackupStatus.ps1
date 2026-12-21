<#
    SQL Day 5 example: is every database backed up the way its recovery needs?

    For each database: its recovery model, its newest full and log backups,
    and whether they're within the rules: a full within -FullHours, and for
    FULL recovery, a log backup within -LogMinutes. Prints one line per
    database with OK or what's wrong.
#>
param(
    [string]$ServerInstance = 'LAB-SQL01',
    [int]$FullHours = 26,
    [int]$LogMinutes = 60
)

$models = Invoke-Sqlcmd -ServerInstance $ServerInstance -Query 'SELECT name, recovery_model_desc FROM sys.databases'
$backups = Invoke-Sqlcmd -ServerInstance $ServerInstance -Query "SELECT d.name AS DatabaseName,
    MAX(CASE WHEN b.type = 'D' THEN b.backup_finish_date END) AS LastFull,
    MAX(CASE WHEN b.type = 'L' THEN b.backup_finish_date END) AS LastLog
    FROM sys.databases AS d LEFT JOIN msdb.dbo.backupset AS b ON b.database_name = d.name GROUP BY d.name"

foreach ($db in $models | Where-Object name -ne 'tempdb') {
    $b = $backups | Where-Object DatabaseName -eq $db.name
    $problems = @()
    if (-not $b.LastFull) { $problems += 'no full backup ever' }
    elseif (((Get-Date) - $b.LastFull).TotalHours -gt $FullHours) { $problems += "full is $([math]::Round(((Get-Date) - $b.LastFull).TotalHours)) h old" }
    if ($db.recovery_model_desc -eq 'FULL') {
        if (-not $b.LastLog) { $problems += 'FULL recovery but no log backup' }
        elseif (((Get-Date) - $b.LastLog).TotalMinutes -gt $LogMinutes) { $problems += "log is $([math]::Round(((Get-Date) - $b.LastLog).TotalMinutes)) min old" }
    }
    [pscustomobject]@{
        Database = $db.name
        Recovery = $db.recovery_model_desc
        Result   = if ($problems) { $problems -join '; ' } else { 'OK' }
    }
}
