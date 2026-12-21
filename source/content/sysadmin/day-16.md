# Day 16: SQL health checks and backups

**Goal:** check the things that hurt when nobody looks (backup age, failed jobs, disk space, the error log), and prove a backup works by restoring it under a test name.

**Time:** about 20 minutes reading, 30 minutes lab.

## Read

### The four checks

1. **When was each database last backed up?** `msdb` records every backup in `msdb.dbo.backupset`. A full backup older than its schedule (usually a day) is a finding. A FULL recovery model database also needs recent **log** backups.
2. **Did any SQL Agent jobs fail?** Backups, imports and maintenance usually run as jobs. A failed job is often the first sign of a problem, and nobody sees it unless someone looks: `msdb.dbo.sysjobhistory`, or **SQL Server Agent > Jobs > View History** in SSMS.
3. **Is there disk space?** Data and log files grow; when the drive fills, the database stops accepting changes. Day 15's volume query.
4. **What does the error log say?** Failed logins, backup failures, corruption warnings. `EXEC sp_readerrorlog 0, 1, N'text'` searches the current log; in SSMS it's **Management > SQL Server Logs**.

### Last backup per database

```{.powershell .no-try}
SELECT d.name AS DatabaseName,
       MAX(CASE WHEN b.type = 'D' THEN b.backup_finish_date END) AS LastFull,
       MAX(CASE WHEN b.type = 'L' THEN b.backup_finish_date END) AS LastLog,
       DATEDIFF(hour, MAX(CASE WHEN b.type = 'D' THEN b.backup_finish_date END), GETDATE()) AS HoursSinceFull
FROM sys.databases AS d
LEFT JOIN msdb.dbo.backupset AS b ON b.database_name = d.name
WHERE d.name <> 'tempdb'
GROUP BY d.name
```

`tempdb` is rebuilt at every start and is never backed up, so leave it out.

### A backup only counts once a restore works

A backup file can exist and still be useless: incomplete, corrupt, missing the log chain, or encrypted with a certificate nobody kept. The only proof is a restore. The safe way to practice:

1. **`RESTORE VERIFYONLY`** checks the backup file is readable and complete. Quick, but it doesn't prove the data is good.
2. **Restore it under a test name**, with `WITH MOVE` so its files don't collide with the live database's files. Never restore a test copy over the live database.
3. **Check it:** the database comes online, a row count looks right, `DBCC CHECKDB` finds no errors.
4. **Drop the test copy** and record the result.

```{.powershell .no-try}
RESTORE VERIFYONLY FROM DISK = N'C:\Backup\LabReports_FULL_20261210.bak'
RESTORE DATABASE LabReports_RestoreTest FROM DISK = N'C:\Backup\LabReports_FULL_20261210.bak'
    WITH MOVE 'LabReports'     TO 'D:\SQLData\LabReports_RestoreTest.mdf',
         MOVE 'LabReports_log' TO 'D:\SQLData\LabReports_RestoreTest_log.ldf'
DBCC CHECKDB ([LabReports_RestoreTest]) WITH NO_INFOMSGS
DROP DATABASE LabReports_RestoreTest
```

The names after `MOVE` are the backup's *logical* file names; `RESTORE FILELISTONLY FROM DISK = ...` lists them. Add `-Verbose` to `Invoke-Sqlcmd` to see SQL Server's messages, which is where restore and CHECKDB report.

### Making a backup by hand

Normally backups run on a schedule. Before a risky change you may take one yourself: in SSMS, right-click the database > **Tasks > Back Up**, or with PowerShell `Backup-SqlDatabase -ServerInstance LAB-SQL01 -Database LabReports -BackupFile 'C:\Backup\LabReports_before-change.bak' -CopyOnly`. **`-CopyOnly`** (or `WITH COPY_ONLY`) keeps it from disturbing the regular backup chain.

!!! abstract "Ticket it"
    Attach the health check results (backup ages, failed jobs, disk, relevant error log lines) and the restore test: backup file used, test database name, row count, CHECKDB result, and that the test copy was dropped.

!!! success "Name it"
    Name the server, the database and the backup file. "Backups are fine" can't be checked; "LAB-SQL01 LabReports: last full 9 days ago, nightly job failing since the 10th, restore test of the 10th's backup OK" can.

!!! warning "Security"
    Backup files contain all the data in the database. Keep them on protected storage, never on a share everyone can read, and know where the encryption certificate is kept if backups are encrypted: without it, the backups can't be restored anywhere.

## Try it

When was each database last backed up?

```powershell
$q = @'
SELECT d.name AS DatabaseName,
       MAX(CASE WHEN b.type = 'D' THEN b.backup_finish_date END) AS LastFull,
       MAX(CASE WHEN b.type = 'L' THEN b.backup_finish_date END) AS LastLog,
       DATEDIFF(hour, MAX(CASE WHEN b.type = 'D' THEN b.backup_finish_date END), GETDATE()) AS HoursSinceFull
FROM sys.databases AS d
LEFT JOIN msdb.dbo.backupset AS b ON b.database_name = d.name
WHERE d.name <> 'tempdb'
GROUP BY d.name
'@
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Database msdb -Query $q | Format-Table
```

Did any SQL Agent jobs fail?

```powershell
$q = @'
SELECT j.name AS JobName, msdb.dbo.agent_datetime(h.run_date, h.run_time) AS RunTime, 'Failed' AS Status, h.message AS Message
FROM msdb.dbo.sysjobhistory AS h
JOIN msdb.dbo.sysjobs AS j ON j.job_id = h.job_id
WHERE h.run_status = 0 AND h.step_id = 0
'@
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Database msdb -Query $q | Format-List
```

What does the error log say about it?

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "EXEC sp_readerrorlog 0, 1, N'Login failed'" | Format-List
```

Find the newest backup file for LabReports on the SQL server, and check it's readable:

```powershell
$file = Invoke-Command -ComputerName LAB-SQL01 -ScriptBlock {
    Get-ChildItem -Path C:\Backup -Filter 'LabReports_FULL_*.bak' | Sort-Object -Property LastWriteTime | Select-Object -Last 1
}
$file.FullName
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "RESTORE VERIFYONLY FROM DISK = N'$($file.FullName)'" -Verbose
```

## Example script

```powershell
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
```

!!! example "Three ways"
    Checking backups:

    - **Click:** SSMS: database Properties shows the last backup dates; SQL Server Agent > Jobs > View History shows failures.
    - **Command:** the msdb queries in **Try it** with `Invoke-Sqlcmd`.
    - **At scale:** the example script on a schedule against every SQL server, with a restore test of one backup per server each month.

!!! info "Automate it"
    A nightly job that fails quietly is how a database ends up with a nine-day-old backup. A health check that turns "older than 26 hours" into a FAIL row catches it the next morning, not on the day you need the restore.

## Lab

1. Run the backup block. Which database's last full backup is too old, and how old is it?
2. Run the jobs block. Which job failed, and what does its message say?
3. Run the error log block. Does it explain the job failure?
4. Find and verify the newest LabReports backup file.
5. Restore it under a test name, check it, and drop it:

    ```powershell
    $restore = "RESTORE DATABASE LabReports_RestoreTest FROM DISK = N'$($file.FullName)' WITH MOVE 'LabReports' TO 'D:\SQLData\LabReports_RestoreTest.mdf', MOVE 'LabReports_log' TO 'D:\SQLData\LabReports_RestoreTest_log.ldf'"
    Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query $restore -Verbose
    Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Database LabReports_RestoreTest -Query 'SELECT COUNT(*) AS Rows FROM dbo.ReportRuns'
    Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'DBCC CHECKDB ([LabReports_RestoreTest]) WITH NO_INFOMSGS' -Verbose
    Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'DROP DATABASE LabReports_RestoreTest'
    ```

6. Run the example script (`C:\Lab\Scripts\day-16-Get-SqlHealth.ps1`). Which rows FAIL?
7. Write the ticket note: findings with server and database names, the restore test result, and what needs fixing (the job and the missing backups).

## Check yourself

1. Why doesn't `RESTORE VERIFYONLY` prove a backup is good?

    ??? question "Answer"
        It checks the file is readable and complete, not that the data inside is sound or that a restore works. Only a real restore and a check of the restored copy prove that.

2. Why restore a test copy WITH MOVE?

    ??? question "Answer"
        So its data and log files get new names and don't collide with (or overwrite) the live database's files.

3. Why leave tempdb out of backup checks?

    ??? question "Answer"
        It's rebuilt every time SQL Server starts and is never backed up.

4. What does COPY_ONLY do for a manual backup?

    ??? question "Answer"
        It takes a backup without disturbing the regular backup chain, so the scheduled backups and restores still work as planned.
