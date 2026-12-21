# Day 6: Restores you've practiced

**Goal:** restore a database to a new name and to a point in time from a full backup and its log backups, using msdb to find the files, so you get deleted data back without touching the live database.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### Why practice

A restore is the moment the backups from Day 5 earn their keep, and it usually happens under pressure: data is missing, people are waiting, and the steps are ones you rarely do. Practicing on a quiet day is how you find out the files are readable, the steps are right, and how long it takes.

### The restore sequence

For a database in the FULL recovery model, getting back to a point in time takes three parts:

1. **The full backup**, restored `WITH NORECOVERY`: the database stays in the RESTORING state, ready for more.
2. **Every log backup since that full, in order**, each `WITH NORECOVERY`. The last one gets `STOPAT = '<time>'` to stop just before the mistake.
3. **`RESTORE DATABASE ... WITH RECOVERY`**: rolls back anything unfinished and brings the database online.

`NORECOVERY` means "more is coming". Forget it on a step and the database comes online early, and no more logs can be applied: start again from the full.

### Restore a copy, not over the live database

When someone deleted rows, the rest of the database is still right, and work has gone on since the mistake. Restoring over the live database throws away everything after the stop point. So:

- **Restore under a new name** (`LabApp_Restore`), next to the live one.
- Use **`WITH MOVE`** to give the copy its own file names: without it, SQL Server tries to write the copy over the live database's files and refuses.
- Let the app team copy the missing rows back from the copy, or do it together, with a change record.
- Drop the copy when everyone agrees it's done.

SQL Server protects you here too: restoring over a database whose latest log isn't backed up stops with "The tail of the log ... has not been backed up". That message means "you'd lose recent work", not "add REPLACE".

### Finding the files

msdb records every backup and the file it went to (`backupset` and `backupmediafamily`). Ask it for the newest full backup before the mistake and every log backup after that full, in order, instead of guessing from folder listings. `RESTORE HEADERONLY` and `RESTORE FILELISTONLY` tell you what's inside one file: its dates and LSNs, and the logical file names `WITH MOVE` needs.

### Choosing the stop time

People's times are rough: "between 11:20 and 11:30". Start a few minutes **before** the earliest time anyone gave, check the copy, and move later only if needed. A stop time too early loses a few minutes of good work in the copy; one too late includes the mistake.

### How long it takes

Time the restore in the lab and write it down: the full restore of LabApp plus a day of log backups is your real recovery time, and it's the number to give when someone asks "how long until it's back?" The practice console restores instantly, so time a real restore on your lab VM.

!!! example "Three ways"
    Restoring to a point in time:

    - **Click:** SSMS > right-click Databases > **Restore Database**, choose the device, tick the backups, set the **Timeline** to a point in time, and on **Files** tick *Relocate all files*.
    - **Command:** the `RESTORE DATABASE` and `RESTORE LOG` statements, one by one.
    - **At scale:** today's example script reads msdb, runs the whole chain in order with `STOPAT`, recovers, and times it.

!!! abstract "Ticket it"
    For a restore: the incident, the backup files used (full and logs, by name), the stop time and why, the name of the copy, how long it took, the check that proved it (row counts before and after), who copied the rows back, and when the copy was dropped.

!!! success "Name it"
    Name the database, the copy and the server: "restored LabApp to LabApp_Restore on LAB-SQL01, stopped at 11:18:00". "Restored the database" doesn't say which, where, or to when.

!!! warning "Security"
    A restored copy holds the same data as production, so it needs the same protection. Don't restore production data to a test server without the data owner's approval, and drop copies when the work is done.

## Try it

The incident note:

```powershell
Get-Content -Path C:\Lab\Notes\INC-open-orders.txt
```

The live database has no open orders left:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Database LabApp -Query "SELECT COUNT(*) AS OpenOrders FROM dbo.Orders WHERE Status = 'Open'"
```

The backups msdb knows about, newest first:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "SELECT TOP 4 b.type, b.backup_finish_date, m.physical_device_name
FROM msdb.dbo.backupset AS b JOIN msdb.dbo.backupmediafamily AS m ON b.media_set_id = m.media_set_id
WHERE b.database_name = 'LabApp' ORDER BY b.backup_finish_date DESC" | Format-Table -AutoSize
```

What's inside the full backup, and the logical names for `WITH MOVE`:

```powershell
$full = Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "SELECT TOP 1 m.physical_device_name FROM msdb.dbo.backupset AS b
JOIN msdb.dbo.backupmediafamily AS m ON b.media_set_id = m.media_set_id WHERE b.database_name = 'LabApp' AND b.type = 'D' ORDER BY b.backup_finish_date DESC"
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "RESTORE FILELISTONLY FROM DISK = N'$($full.physical_device_name)'"
```

Try to restore over the live database, and read why SQL Server stops you:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "RESTORE DATABASE [LabApp] FROM DISK = N'$($full.physical_device_name)' WITH NORECOVERY"
```

## Example script

```powershell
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
```

## Lab

1. Read the incident note. What's the earliest time anyone gave for the mistake?
2. Count the open orders in the live LabApp.
3. List the newest backups from msdb. How often are log backups taken, and when was the last full?
4. Read the full backup's file list. What are the two logical names `WITH MOVE` needs?
5. Try to restore over LabApp. What does the error protect you from?
6. Run the example script (`C:\Lab\Scripts\day-06-Restore-ToPointInTime.ps1`) with `-StopAt` set a few minutes before the earliest time in the note.
7. Count the open orders in `LabApp_Restore`. If it's 0, your stop time was too late: work out why, drop nothing, and run again with a new name (`-NewName LabApp_Restore2`) and an earlier time.
8. Write the ticket note: files used, stop time, the copy's name, how long it took, the row counts, and what happens next (the app team copies the rows back, then the copy is dropped).

## Check yourself

1. What does `WITH NORECOVERY` do, and when do you leave it off?

    ??? question "Answer"
        It keeps the database in the RESTORING state so more backups can be applied. Leave it off (or use WITH RECOVERY) only at the very end.

2. Why restore to a new name instead of over the live database?

    ??? question "Answer"
        The live database has good work since the mistake. A copy lets you take back only the lost rows.

3. Why does a restore to a new name need `WITH MOVE`?

    ??? question "Answer"
        Otherwise SQL Server tries to use the live database's file names, which are in use.

4. Someone says the mistake happened "around 11:20". Where do you start your stop time?

    ??? question "Answer"
        A few minutes before the earliest time given, check the copy, and move later only if needed.
