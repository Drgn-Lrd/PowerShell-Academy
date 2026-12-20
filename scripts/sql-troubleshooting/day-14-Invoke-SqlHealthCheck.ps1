<#
    SQL Day 14 example: one health check for every SQL Server instance in the list.

    For each instance: can we connect, are its services running, are backups
    recent, did any Agent job fail in the last day, is any disk low, is the
    version the approved one, and are there serious errors in the error log.
    One line per check, and a PASS or FAIL summary per instance at the end.
#>
param(
    [string]$InstanceFile = 'C:\Lab\SQL\instances.csv',
    [string]$ApprovedFile = 'C:\Lab\SQL\approved-builds.csv',
    [int]$FullBackupHours = 26,
    [int]$MinFreePercent = 15
)

function Out-Check([string]$Instance, [string]$Check, [bool]$Pass, [string]$Detail) {
    [pscustomobject]@{ Instance = $Instance; Check = $Check; Result = $(if ($Pass) { 'PASS' } else { 'FAIL' }); Detail = $Detail }
}

$approved = Import-Csv -Path $ApprovedFile
$since = (Get-Date).AddDays(-1)
$results = foreach ($instance in Import-Csv -Path $InstanceFile) {
    $name = $instance.Name
    $sql = @{ ServerInstance = $instance.Connect; ErrorAction = 'Stop' }

    try { $v = Invoke-Sqlcmd @sql -Query "SELECT SERVERPROPERTY('ProductVersion') AS Version" }
    catch { Out-Check $name 'Connect' $false (($_.Exception.Message -split '\. ')[0]); continue }
    Out-Check $name 'Connect' $true $instance.Connect

    # Services: MSSQLSERVER and SQLSERVERAGENT, or MSSQL$<name> and SQLAgent$<name> for a named instance.
    $hostName = ($name -split '\\')[0]
    $services = if ($name -like '*\*') { $n = ($name -split '\\')[1]; "MSSQL`$$n", "SQLAgent`$$n" } else { 'MSSQLSERVER', 'SQLSERVERAGENT' }
    $stopped = @(Get-Service -ComputerName $hostName -Name $services | Where-Object -Property Status -ne 'Running')
    Out-Check $name 'Services' ($stopped.Count -eq 0) $(if ($stopped) { "stopped: $($stopped.Name -join ', ')" } else { $services -join ', ' })

    $backups = Invoke-Sqlcmd @sql -Query "SELECT d.name AS DatabaseName, MAX(CASE WHEN b.type = 'D' THEN b.backup_finish_date END) AS LastFull
        FROM sys.databases AS d LEFT JOIN msdb.dbo.backupset AS b ON b.database_name = d.name GROUP BY d.name"
    $old = @($backups | Where-Object { $_.DatabaseName -ne 'tempdb' -and (-not $_.LastFull -or $_.LastFull -lt (Get-Date).AddHours(-$FullBackupHours)) })
    Out-Check $name 'Backups' ($old.Count -eq 0) $(if ($old) { "no full backup in $FullBackupHours h: $($old.DatabaseName -join ', ')" } else { 'all recent' })

    $failed = @(Invoke-Sqlcmd @sql -Query "SELECT j.name AS JobName, h.run_status FROM msdb.dbo.sysjobhistory AS h JOIN msdb.dbo.sysjobs AS j ON j.job_id = h.job_id WHERE h.run_status = 0" |
        Where-Object { $_.RunTime -ge $since })
    Out-Check $name 'Jobs' ($failed.Count -eq 0) $(if ($failed) { "failed in the last day: $(($failed.JobName | Sort-Object -Unique) -join ', ')" } else { 'no failures in the last day' })

    $low = @(Invoke-Sqlcmd @sql -Query 'SELECT DISTINCT vs.volume_mount_point AS Drive, CAST(vs.available_bytes * 100.0 / vs.total_bytes AS decimal(5,1)) AS PctFree FROM sys.master_files AS f CROSS APPLY sys.dm_os_volume_stats(f.database_id, f.file_id) AS vs' |
        Where-Object -Property PctFree -lt $MinFreePercent)
    Out-Check $name 'Disk' ($low.Count -eq 0) $(if ($low) { "under $MinFreePercent% free: $($low.Drive -join ', ')" } else { "every drive $MinFreePercent% free or more" })

    $have = [version]$v.Version
    $rule = $approved | Where-Object -Property Major -eq $have.Major
    Out-Check $name 'Version' ($rule -and $have -ge [version]$rule.ApprovedBuild) "$have (approved: $($rule.ApprovedBuild))"

    $serious = @(Invoke-Sqlcmd @sql -Query "EXEC xp_readerrorlog 0, 1, N'Severity:'" |
        Where-Object { $_.LogDate -ge $since -and [int]($_.Text -replace '.*Severity: (\d+).*', '$1') -ge 17 })
    Out-Check $name 'Error log' ($serious.Count -eq 0) $(if ($serious) { "$($serious.Count) errors of severity 17+ in the last day: $(($serious.Text -replace '^Error: (\d+).*', '$1' | Sort-Object -Unique) -join ', ')" } else { 'none of severity 17+ in the last day' })
}

$results | Format-Table -Property Instance, Check, Result, Detail -AutoSize
$results | Group-Object -Property Instance | ForEach-Object {
    $fails = @($_.Group | Where-Object -Property Result -eq 'FAIL')
    '{0,-16} {1}' -f $_.Name, $(if ($fails) { "FAIL ($($fails.Count)): $($fails.Check -join ', ')" } else { 'PASS' })
}
