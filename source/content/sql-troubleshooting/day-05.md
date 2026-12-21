# Day 5: Backups that work

**Goal:** know what each backup type and recovery model allows, check that every database is backed up the way its recovery needs, and find and fix the database that isn't.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### Backup types

- **Full:** the whole database. The starting point for any restore.
- **Differential:** everything changed since the last full. Smaller and quicker; a restore needs the full and the newest differential.
- **Transaction log:** the log records since the last log backup. Lets you restore to any point in time, and is what keeps the log file from growing forever in the FULL recovery model.

### Recovery models

Each database has a **recovery model**, and it decides which backups make sense:

| Model | Log backups | You can restore to | Log file |
| --- | --- | --- | --- |
| SIMPLE | Not possible | The last full or differential backup only | Reused automatically |
| FULL | Needed, often every 15 minutes to an hour | Any point in time covered by log backups | Grows until a log backup |
| BULK_LOGGED | Needed | Mostly any point, except during bulk operations | Grows until a log backup |

So the question for each database isn't "is it backed up?" but "can we lose this much, and no more?" A database in SIMPLE with a nightly full can lose up to a day. A database in FULL with no log backups can't restore to a point in time, and its log file fills its drive (Day 7).

### Checking

msdb keeps a record of every backup in `msdb.dbo.backupset`. For each database, compare:

- The newest **full** backup: within your rule (often 24 to 26 hours, or a week with daily differentials)?
- The newest **log** backup, for FULL databases: within your rule (often an hour)?
- Somewhere off the server: a backup on the same disk as the database isn't much of a backup.

And the record isn't the proof: a backup you haven't restored is a hope (Day 6).

### Encryption and compression

SQL Server 2022 can **compress** backups (smaller, usually faster) and **encrypt** them with a certificate. An encrypted backup can't be restored without that certificate and its key, so back those up too, and keep them somewhere separate and safe.

!!! example "Three ways"
    Finding when each database was last backed up:

    - **Click:** SSMS > the database > Properties > General shows "Last Database Backup" and "Last Database Log Backup".
    - **Command:** `Invoke-Sqlcmd` with a query on `msdb.dbo.backupset`, newest backup per database and type.
    - **At scale:** today's example script against every instance, flagging any database outside its rule, in the daily health check.

!!! abstract "Ticket it"
    For a backup gap: each database by name, its recovery model, its last full and log backup times, the rule it breaks, the cause (a failed job, a missing schedule), the fix, and the next backup's time after the fix.

!!! success "Name it"
    Check every database by name, including the ones nobody thinks about (msdb holds job history and backup records; model is copied into every new database).

!!! info "Automate it"
    Nobody checks backup history by hand every day. A script does, and the one morning it flags something is the morning it pays for itself.

!!! warning "Security"
    Backups are full copies of the data. Keep them where only the right people can read them, encrypt them where required, and never copy a production backup to a test server without the data owner's approval.

## Try it

Each database's recovery model:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'SELECT name, recovery_model_desc FROM sys.databases'
```

The newest full and log backup of each database, from msdb:

```powershell
$query = "SELECT d.name AS DatabaseName,
       MAX(CASE WHEN b.type = 'D' THEN b.backup_finish_date END) AS LastFull,
       MAX(CASE WHEN b.type = 'L' THEN b.backup_finish_date END) AS LastLog
FROM sys.databases AS d
LEFT JOIN msdb.dbo.backupset AS b ON b.database_name = d.name
GROUP BY d.name"
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query $query | Format-Table -AutoSize
```

How old is each one, in hours?

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query $query |
    Select-Object -Property DatabaseName,
        @{ Name = 'FullHoursAgo'; Expression = { if ($_.LastFull) { [math]::Round(((Get-Date) - $_.LastFull).TotalHours) } } },
        @{ Name = 'LogMinutesAgo'; Expression = { if ($_.LastLog) { [math]::Round(((Get-Date) - $_.LastLog).TotalMinutes) } } }
```

LabReports' last full backup is days old. Its backup is the last step of the nightly load job, so the job history is the place to look:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'SELECT TOP 5 j.name, h.run_date, h.run_status, h.message FROM msdb.dbo.sysjobhistory AS h JOIN msdb.dbo.sysjobs AS j ON j.job_id = h.job_id ORDER BY h.instance_id DESC' |
    Format-List
```

Step 1 fails, so the job stops there and the backup step never runs. That's a common way to lose backups without anyone noticing: the backup was tied to something else that broke. Take a full backup of LabReports now, compressed, while the job is fixed:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "BACKUP DATABASE [LabReports] TO DISK = N'\\LAB-SQL01\Backup\LabReports_FULL_manual.bak' WITH COMPRESSION, CHECKSUM" -Verbose
```

## Example script

```powershell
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
```

## Lab

1. List each database's recovery model. Which ones can be restored to a point in time?
2. Find the newest full and log backup of each database. How old is each?
3. Which database breaks the 26-hour full backup rule? Read the job history: why didn't its backup run?
4. model is in FULL recovery with no log backups. Does that matter? (Think about what model is for.) What would you change, and why might you leave it?
5. Run the example script (`C:\Lab\Scripts\day-05-Get-SqlBackupStatus.ps1`) and save its output for the ticket.
6. Take a full, compressed backup of LabReports now, as a stopgap.
7. Write the ticket: each database outside its rule, the cause, the stopgap backup, and the real fix: the job's first step can't open its staging database, and the backup should be its own job so a failed load can't stop it.

## Check yourself

1. What can you restore to, for a database in SIMPLE recovery?

    ??? question "Answer"
        Only the last full or differential backup: no point-in-time restore.

2. What happens to a FULL recovery database with no log backups?

    ??? question "Answer"
        Its log file grows until it fills its drive, and it can't be restored to a point in time.

3. Where does SQL Server record every backup it takes?

    ??? question "Answer"
        In msdb, in dbo.backupset (and related tables).

4. Why isn't a backup record proof you can recover?

    ??? question "Answer"
        Only a test restore proves the backup works and can be restored in time.
