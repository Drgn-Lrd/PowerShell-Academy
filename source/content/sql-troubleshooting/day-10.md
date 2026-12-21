# Day 10: Index and statistics maintenance

**Goal:** know what indexes and statistics do and why they need maintenance, check whether maintenance has run, and fix the gap when it hasn't.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### Indexes, in one paragraph

An **index** is a sorted copy of some columns that lets SQL Server find rows without reading the whole table, like a book's index. Every table usually has one **clustered** index (the table itself, sorted by its key) and some **nonclustered** indexes for common searches. You don't design them in this course; you make sure the ones that exist stay healthy.

### Fragmentation

As rows are added and changed, an index's pages get out of order and half-empty: **fragmentation**. A fragmented index takes more reads and more memory to use. Common guidance:

| Fragmentation | Pages | Action |
| --- | --- | --- |
| Under 5% | Any | Leave it |
| 5% to 30% | 1,000 or more | **Reorganize** (light, online, can stop any time) |
| Over 30% | 1,000 or more | **Rebuild** (thorough; online only in Enterprise edition, so plan a window on Standard) |
| Any | Under 1,000 | Leave it: small indexes fragment and it doesn't matter |

These are starting points, not laws; your DBA team's maintenance job sets the real numbers.

### Statistics

**Statistics** describe how values are spread in a column (how many orders per customer, say). SQL Server uses them to choose how to run a query. When a lot of rows change, statistics get out of date, and SQL Server can pick a slow plan. A query that "suddenly got slow" after a big data load is often stale statistics. Statistics are updated automatically when enough rows change, by index rebuilds, and by maintenance jobs.

### Maintenance has to run, and you have to check it

Index and statistics maintenance is a scheduled job (Day 8), usually weekly. What goes wrong:

- The job is **disabled** "for now" during an upgrade or a busy week, and never turned back on.
- It **fails quietly** (Day 8), with no one told.
- It runs, but **its window is too short** and it's stopped before it finishes.

So check the outcome, not the job's existence: fragmentation on the big indexes, and when statistics were last updated.

!!! example "Three ways"
    Checking fragmentation:

    - **Click:** SSMS > the database > **Reports** > **Standard Reports** > **Index Physical Statistics**.
    - **Command:** a query on `sys.dm_db_index_physical_stats` with `Invoke-Sqlcmd`, as in Try it.
    - **At scale:** today's example script checks the big indexes and statistics on every instance, and says whether maintenance has kept up.

!!! abstract "Ticket it"
    For a maintenance gap: the job and server, when it last ran and why it stopped, the fragmentation and statistics dates before, the fix (enabled, schedule checked, run now), and the numbers after.

!!! success "Name it"
    Name the database and the indexes that matter, with their sizes: "LabApp PK_Orders, 52,040 pages, 87% fragmented" is a finding; "indexes are fragmented" isn't.

!!! info "Automate it"
    Nobody checks fragmentation by hand every week. A script in the weekly health check does, and flags when the maintenance job hasn't kept up.

!!! warning "Security"
    Rebuilds on Standard edition lock the table while they run. Change maintenance schedules through change control, and never run a big rebuild in business hours to "quickly fix" a slow query.

## Try it

Fragmentation of LabApp's indexes:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Database LabApp -Query "SELECT OBJECT_NAME(s.object_id) AS TableName, i.name AS IndexName, s.avg_fragmentation_in_percent, s.page_count
FROM sys.dm_db_index_physical_stats(DB_ID(), NULL, NULL, NULL, 'LIMITED') AS s JOIN sys.indexes AS i ON i.object_id = s.object_id AND i.index_id = s.index_id" |
    Sort-Object -Property avg_fragmentation_in_percent -Descending | Format-Table -AutoSize
```

When statistics were last updated, and how many rows changed since:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Database LabApp -Query "SELECT OBJECT_NAME(s.object_id) AS TableName, s.name AS StatsName, STATS_DATE(s.object_id, s.stats_id) AS LastUpdated, sp.modification_counter AS RowsModified
FROM sys.stats AS s CROSS APPLY sys.dm_db_stats_properties(s.object_id, s.stats_id) AS sp" | Format-Table -AutoSize
```

The maintenance job, and what it runs:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'SELECT name, enabled, LastRunOutcome, LastRun FROM msdb.dbo.sysjobs' | Where-Object name -like '*maintenance*'
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "SELECT j.name, s.step_id, s.step_name, s.command FROM msdb.dbo.sysjobsteps AS s JOIN msdb.dbo.sysjobs AS j ON j.job_id = s.job_id WHERE j.name = N'LabApp - Index maintenance'" | Format-List
```

## Example script

```powershell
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
```

## Lab

1. Check fragmentation in LabApp. Which indexes matter, and which can you ignore? Why ignore `PK_Settings`?
2. Check when statistics were last updated. How many days ago, and how many rows changed since?
3. Find the maintenance job. Is it enabled? When did it last run?
4. Run the example script (`C:\Lab\Scripts\day-10-Get-MaintenanceGap.ps1`) and save its output for the ticket.
5. The job was disabled during an upgrade 34 days ago. Enable it: `Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "EXEC msdb.dbo.sp_update_job @job_name = N'LabApp - Index maintenance', @enabled = 1"`.
6. In a quiet window (pretend it's now), run it: `sp_start_job` with the job name. Read its history.
7. Run the example script again. What changed?
8. Write the ticket note: the gap, the cause, the fix, the numbers before and after, and a follow-up so the job notifies the DBA team on failure (Day 8).

## Check yourself

1. Which index can you ignore even if it's 75% fragmented?

    ??? question "Answer"
        A small one, under about 1,000 pages: fragmentation there doesn't matter.

2. What's the difference between reorganize and rebuild?

    ??? question "Answer"
        Reorganize is light, online and can be stopped. Rebuild is thorough, and on Standard edition locks the table while it runs.

3. Why can a query get slow suddenly after a big data load?

    ??? question "Answer"
        Statistics are out of date, so SQL Server picks a poor plan.

4. Why check fragmentation and statistics dates, not just that the job exists?

    ??? question "Answer"
        Jobs get disabled, fail quietly or run out of time. The numbers show whether maintenance really happened.
