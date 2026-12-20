<#
    SQL Day 10 example: has index and statistics maintenance kept up?

    Lists indexes of -MinPages or more with what the usual guidance says to
    do (leave, reorganize, rebuild), and statistics older than -StaleDays.
#>
param(
    [string]$ServerInstance = 'LAB-SQL01',
    [string]$Database = 'LabApp',
    [int]$MinPages = 1000,
    [int]$StaleDays = 8
)

$ix = Invoke-Sqlcmd -ServerInstance $ServerInstance -Database $Database -Query "SELECT OBJECT_NAME(s.object_id) AS TableName, i.name AS IndexName, s.avg_fragmentation_in_percent, s.page_count
    FROM sys.dm_db_index_physical_stats(DB_ID(), NULL, NULL, NULL, 'LIMITED') AS s JOIN sys.indexes AS i ON i.object_id = s.object_id AND i.index_id = s.index_id"
foreach ($i in $ix | Where-Object page_count -ge $MinPages) {
    $f = $i.avg_fragmentation_in_percent
    [pscustomobject]@{
        Check  = 'Index'
        Name   = "$($i.TableName).$($i.IndexName)"
        Value  = "$f% of $($i.page_count) pages"
        Result = if ($f -gt 30) { 'REBUILD' } elseif ($f -ge 5) { 'REORGANIZE' } else { 'OK' }
    }
}

$stats = Invoke-Sqlcmd -ServerInstance $ServerInstance -Database $Database -Query "SELECT OBJECT_NAME(s.object_id) AS TableName, s.name AS StatsName, STATS_DATE(s.object_id, s.stats_id) AS LastUpdated
    FROM sys.stats AS s"
foreach ($s in $stats) {
    $age = [math]::Round(((Get-Date) - $s.LastUpdated).TotalDays)
    [pscustomobject]@{
        Check  = 'Statistics'
        Name   = "$($s.TableName).$($s.StatsName)"
        Value  = "$age days old"
        Result = if ($age -gt $StaleDays) { 'STALE' } else { 'OK' }
    }
}
