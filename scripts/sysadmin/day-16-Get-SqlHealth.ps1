<#
    Sysadmin Day 16 example: SQL health check with limits.

    Checks each database's last full backup against a limit in hours,
    lists failed SQL Agent jobs, and reports PASS or FAIL per item.
    Read-only: it only queries msdb and system views.
#>
param(
    [string]$ServerInstance = 'LAB-SQL01',

    # A full backup older than this is a FAIL.
    [int]$MaxHoursSinceFull = 26
)

$backupQuery = @'
SELECT d.name AS DatabaseName,
       MAX(CASE WHEN b.type = 'D' THEN b.backup_finish_date END) AS LastFull,
       DATEDIFF(hour, MAX(CASE WHEN b.type = 'D' THEN b.backup_finish_date END), GETDATE()) AS HoursSinceFull
FROM sys.databases AS d
LEFT JOIN msdb.dbo.backupset AS b ON b.database_name = d.name
WHERE d.name <> 'tempdb'
GROUP BY d.name
'@
$jobQuery = @'
SELECT j.name AS JobName, msdb.dbo.agent_datetime(h.run_date, h.run_time) AS RunTime, h.message AS Message
FROM msdb.dbo.sysjobhistory AS h
JOIN msdb.dbo.sysjobs AS j ON j.job_id = h.job_id
WHERE h.run_status = 0 AND h.step_id = 0 AND h.run_date >= CONVERT(int, FORMAT(DATEADD(day, -2, GETDATE()), 'yyyyMMdd'))
'@

foreach ($db in Invoke-Sqlcmd -ServerInstance $ServerInstance -Database msdb -Query $backupQuery) {
    $ok = $null -ne $db.LastFull -and $db.HoursSinceFull -le $MaxHoursSinceFull
    [pscustomobject]@{
        Server = $ServerInstance
        Check  = "Backup: $($db.DatabaseName)"
        Result = if ($ok) { 'PASS' } else { 'FAIL' }
        Detail = if ($db.LastFull) { "last full $($db.HoursSinceFull) hours ago" } else { 'never backed up' }
    }
}

foreach ($job in Invoke-Sqlcmd -ServerInstance $ServerInstance -Database msdb -Query $jobQuery) {
    [pscustomobject]@{
        Server = $ServerInstance
        Check  = "Job: $($job.JobName)"
        Result = 'FAIL'
        Detail = "failed at $($job.RunTime)"
    }
}
