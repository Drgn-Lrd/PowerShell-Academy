# Day 11: Corruption and DBCC CHECKDB

**Goal:** recognize the signs of corruption, run CHECKDB (on a restored copy as well as the live database) and read what it reports, and know what to do, and not do, when it finds errors.

**Time:** about 20 minutes reading, 35 minutes lab.

## Read

### What corruption is

SQL Server stores data in 8 KB **pages**. Each page gets a **checksum** when it's written. When a page is read back and the checksum doesn't match, something between SQL Server and the disk (a controller, a driver, the storage itself, rarely memory) changed the bytes. SQL Server didn't cause it, but it's the first to notice.

| Error | Means |
| --- | --- |
| **823** | Windows reported an I/O error reading or writing the page |
| **824** | The read worked, but the page is wrong: bad checksum, torn page, wrong page ID |
| **825** | A read failed, then worked on a retry. An early warning: the storage is failing |

They're severity 24, so they appear in the error log (Day 2) and the Windows Application log, and the pages involved are recorded in `msdb.dbo.suspect_pages`. Set SQL Agent alerts for 823, 824 and 825 so someone hears about them the day they happen.

### DBCC CHECKDB

`DBCC CHECKDB` reads every page of a database and checks that everything fits together: allocations, page structure, links between pages, indexes against their tables. It's the only way to know a database is healthy, because corruption in a page nobody reads stays hidden until somebody does.

- **Run it regularly:** a weekly Agent job for every database is common. Big databases may use `WITH PHYSICAL_ONLY` most weeks (faster, checks the pages but less of the logic) and a full check less often.
- **Run it on a restored copy:** restore last night's backup to another name and run CHECKDB there. It takes the load off production **and** proves the backup restores and is clean. That's the best test a backup can get.
- **Read it as rows:** `WITH NO_INFOMSGS, TABLERESULTS` returns errors as rows you can filter and save, instead of messages.

### Reading the result

Each error row names an **object ID** (the table), an **index ID**, and a **page** (file:page). The index ID decides almost everything:

| Index ID | Is | What fixes it |
| --- | --- | --- |
| 0 | A heap (a table with no clustered index) | The data itself: restore |
| 1 | The clustered index (the table's data) | The data itself: restore |
| 2 and up | A nonclustered index: a sorted **copy** of some columns | Rebuild the index from the table. No data is lost |

The last rows say how many errors, and the **minimum repair level**: `repair_rebuild` means only indexes are damaged; `repair_allow_data_loss` means data will be lost if you repair.

### What to do, and what not to

**Don't:**

- Run `REPAIR_ALLOW_DATA_LOSS` first. It "fixes" corruption by throwing away whatever it can't read, and it needs the database in single-user mode. It's the last resort, decided with the app owner, after restore isn't possible.
- Restart the server, detach the database or "try things". None of that fixes pages, and some of it makes the database harder to recover.
- Assume only one database is affected. The storage under it holds others.

**Do:**

1. Save the CHECKDB output and the error log entries to the ticket.
2. Read the index IDs. Only nonclustered indexes damaged? Rebuild those indexes (disable then rebuild, so the rebuild reads the table, not the damaged index).
3. Data damaged (index 0 or 1)? Restore: a page restore or a full restore from the last good backup, plus logs (Days 5 and 6). This is where tested backups decide whether you lose data.
4. Run CHECKDB again to prove it's clean.
5. Find the cause: storage, controller or driver errors in the System log, the storage team's tools. Check the other databases on the same disks.

!!! example "Three ways"
    Checking a database's integrity:

    - **Click:** SSMS > right-click the database > **New Query**, run `DBCC CHECKDB`, and read the Messages tab. Or a maintenance plan's **Check Database Integrity** task.
    - **Command:** `Invoke-Sqlcmd` with `DBCC CHECKDB (name) WITH NO_INFOMSGS, TABLERESULTS`, for one database.
    - **At scale:** today's example script checks every database on an instance and gives PASS or FAIL per database, with the table, index and repair level for each error.

!!! abstract "Ticket it"
    For corruption: the database and instance, the first sign (error and time), the CHECKDB rows (object, index, page, repair level), what you decided and why (rebuild or restore), the commands, a clean CHECKDB after, and the follow-up for the cause (storage ticket number).

!!! success "Name it"
    Name the exact database, table, index and page: "LabArchive, dbo.InvoiceLines, IX_InvoiceLines_InvoiceId (index 2), page 1:4520". "The archive DB is corrupt" sends people looking in the wrong place.

!!! info "Automate it"
    A weekly CHECKDB of every database, on restored copies where you can, with results saved and failures alerted, turns corruption from a surprise into a finding with a date.

!!! warning "Security"
    Repairs that lose data, and restores over a live database, are changes with an app owner's approval and a ticket, however urgent it feels. Corruption is also a sign of failing hardware: report it to the storage or hardware owner, not just the DBA team.

## Try it

The first signs: the error log and the suspect pages table:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "EXEC xp_readerrorlog 0, 1, N'Severity: 24'" | Format-Table -Property LogDate, Text -AutoSize
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "EXEC xp_readerrorlog 0, 1, N'consistency'" | Select-Object -First 1 -ExpandProperty Text
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'SELECT DB_NAME(database_id) AS DatabaseName, file_id, page_id, event_type, error_count, last_update_date FROM msdb.dbo.suspect_pages'
```

CHECKDB on the database the page belongs to, as rows:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'DBCC CHECKDB (LabArchive) WITH NO_INFOMSGS, TABLERESULTS' |
    Select-Object -Property Error, Level, ObjectId, IndexId, Page, RepairLevel, MessageText | Format-List
```

Which table and index are those IDs?

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Database LabArchive -Query 'SELECT OBJECT_NAME(1977058079) AS TableName'
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Database LabArchive -Query "SELECT index_id, name, type_desc FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.InvoiceLines')"
```

A clean database returns no rows:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'DBCC CHECKDB (LabApp) WITH NO_INFOMSGS, TABLERESULTS'
'(no rows: LabApp is clean)'
```

## Example script

```powershell
<#
    SQL Day 11 example: DBCC CHECKDB on every database of an instance, with PASS or FAIL.

    Runs CHECKDB WITH NO_INFOMSGS, TABLERESULTS on each online database
    (except tempdb), and for each error gives the table, index ID, page and
    minimum repair level. Point it at a server with restored copies to check
    backups without loading production.
#>
param(
    [string]$ServerInstance = 'LAB-SQL01',
    [string[]]$Database
)

$sql = @{ ServerInstance = $ServerInstance }
if (-not $Database) {
    $Database = (Invoke-Sqlcmd @sql -Query "SELECT name, state_desc FROM sys.databases" | Where-Object { $_.state_desc -eq 'ONLINE' -and $_.name -ne 'tempdb' }).name
}

foreach ($db in $Database) {
    $rows = @(Invoke-Sqlcmd @sql -Query "DBCC CHECKDB ([$db]) WITH NO_INFOMSGS, TABLERESULTS")
    $errors = @($rows | Where-Object { $_.Level -ge 16 -and $_.ObjectId -gt 0 })
    if (-not $errors) {
        [pscustomobject]@{ Database = $db; Result = 'PASS'; Errors = 0; Table = ''; IndexId = ''; Page = ''; Repair = '' }
        continue
    }
    $repair = ($rows | Where-Object { $_.RepairLevel } | Select-Object -First 1).RepairLevel
    foreach ($e in $errors | Sort-Object -Property ObjectId, IndexId, Page -Unique) {
        $table = (Invoke-Sqlcmd @sql -Database $db -Query "SELECT OBJECT_NAME($($e.ObjectId)) AS TableName").TableName
        [pscustomobject]@{
            Database = $db
            Result   = 'FAIL'
            Errors   = $errors.Count
            Table    = $table
            IndexId  = $e.IndexId
            Page     = "$($e.File):$($e.Page)"
            Repair   = $repair
        }
    }
}
```

## Lab

1. Search the error log for severity 24 errors. Which error number, which database ID and which page? When did it start?
2. Read `msdb.dbo.suspect_pages`. Does it agree with the error log?
3. Restore a copy of LabApp from its newest full backup as `LabApp_RestoreTest` (Day 6: `RESTORE DATABASE ... WITH MOVE ...`, and `RECOVERY` this time since you need no logs). Run CHECKDB on the copy. What does a clean result look like, and what has the restore just proved?
4. Run the example script (`C:\Lab\Scripts\day-11-Test-SqlIntegrity.ps1`) for the whole instance. Which databases pass, and which fail?
5. Read LabArchive's errors as rows. Which table, which index ID, which page? What's the minimum repair level, and what does it tell you?
6. Name the index. Is the damage in the table's data or in a copy of it?
7. Try `ALTER INDEX IX_InvoiceLines_InvoiceId ON dbo.InvoiceLines REBUILD` in LabArchive. Why does it fail?
8. Disable the index, then rebuild it. Run CHECKDB on LabArchive again.
9. Once it's clean, clear LabArchive's old rows from `suspect_pages` (`DELETE FROM msdb.dbo.suspect_pages WHERE database_id = 7`), and drop `LabApp_RestoreTest`.
10. Write the ticket note: the first sign, the CHECKDB rows, why a rebuild was safe (index ID 2), the commands, the clean CHECKDB, and the follow-up to the storage team.

## Check yourself

1. What's the difference between errors 824 and 825?

    ??? question "Answer"
        824 means a page was read but is wrong (bad checksum or torn page). 825 means a read failed and then worked on a retry: an early warning the storage is failing.

2. CHECKDB reports errors only in index ID 3. What do you do, and is data lost?

    ??? question "Answer"
        Rebuild that nonclustered index (disable, then rebuild, so it's rebuilt from the table). No data is lost, because a nonclustered index is a copy.

3. Why is REPAIR_ALLOW_DATA_LOSS the last resort?

    ??? question "Answer"
        It fixes corruption by throwing away what it can't read, so data is lost. Restoring from a good backup comes first, and the app owner decides.

4. Why run CHECKDB on a restored copy of the backup?

    ??? question "Answer"
        It takes the load off production and proves the backup restores and is clean.
