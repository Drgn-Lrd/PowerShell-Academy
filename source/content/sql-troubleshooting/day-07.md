# Day 7: Disk space and file growth

**Goal:** tell what's using a database's space, find out why a transaction log is full, and fix the cause rather than shrinking the file.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### Data files and log files

Each database has at least one **data file** (`.mdf`, the tables and indexes) and one **log file** (`.ldf`, every change, in order). They grow differently:

- The data file grows as data grows. Steady growth is normal; sudden growth means something changed.
- The log file holds changes until they're no longer needed. In SIMPLE recovery that's soon after each change finishes; in FULL recovery it's after a **log backup** (Day 5). Then the space inside is reused, and the file doesn't need to grow.

### Why a log fills up

A log file that keeps growing, or is full, has something stopping its space being reused. SQL Server tells you what in `sys.databases.log_reuse_wait_desc`:

| Value | Means | Fix |
| --- | --- | --- |
| `NOTHING` | Space can be reused | Nothing to do |
| `LOG_BACKUP` | Waiting for a log backup (FULL recovery) | Fix or run the log backup job |
| `ACTIVE_TRANSACTION` | A transaction is still open, so everything after its start must be kept | Find it (`DBCC OPENTRAN`), find who owns it, end it |
| `REPLICATION`, `AVAILABILITY_REPLICA` | Replication or an availability group is behind | The team that runs those |

When a log can't grow any more (its maximum size, or a full disk), every change in that database fails with **error 9002**: "The transaction log for database ... is full due to ...". The reason at the end of that message is the same `log_reuse_wait_desc`.

### Why shrinking isn't the fix

Shrinking the log gives disk space back, but the cause is still there, so the log grows again, often within hours, and growing it is slow work for the server while users wait. Shrink only after a one-off cause (like a single huge change) is fixed, and only to a sensible size, once. A log you shrink every week is a log backup problem.

### Growth settings

Each file has an **autogrowth** setting and an optional maximum size. Growth in **fixed MB** (like 256 MB for a log) is predictable; **percent** growth gets bigger every time and can stall the server on a large file. A maximum size stops one database filling the whole drive, but when it's reached, that database stops taking changes.

### tempdb

tempdb is rebuilt at every start and used by every database for sorts, temporary tables and row versions. It fills up when a query or job uses a lot of it. Look at what's running (Day 9) before adding space.

!!! example "Three ways"
    Seeing how full each log is:

    - **Click:** SSMS > right-click a database > **Reports** > **Standard Reports** > **Disk Usage**.
    - **Command:** `DBCC SQLPERF(LOGSPACE)` for every database at once, through `Invoke-Sqlcmd`.
    - **At scale:** today's example script checks log use and the reuse reason on every instance, in the daily health check.

!!! abstract "Ticket it"
    For a full log: the database and server, the log size and percent used, the reuse reason, the cause (the session and its owner, or the failed job), the fix and who approved it, and the log use afterward. If you shrank anything, say why and to what size.

!!! success "Name it"
    Name the session and the person: "LAB\\jsmith-adm's SSMS session 64 from LAB-ADM01, open since Thursday 4:48 PM". The owner is the one person who knows whether their change should be kept.

!!! warning "Security"
    Ending a session rolls back its open transaction: whatever it changed is undone. Ask the owner first if you can reach them, and record who approved it. Don't kill sessions you can't explain.

## Try it

How full is each log?

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'DBCC SQLPERF(LOGSPACE)' | Format-Table -AutoSize
```

Why can't LabApp's log reuse its space?

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'SELECT name, recovery_model_desc, log_reuse_wait_desc FROM sys.databases'
```

The error log says the same thing:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "EXEC sp_readerrorlog 0, 1, N'is full due to'" | Select-Object -Property LogDate, Text
```

The oldest open transaction in LabApp, and whose session it is:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Database LabApp -Query 'DBCC OPENTRAN WITH TABLERESULTS'
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'SELECT session_id, login_name, host_name, program_name, status, open_transaction_count, last_request_end_time FROM sys.dm_exec_sessions WHERE session_id = 64' |
    Format-List
```

The log file's growth settings:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Database LabApp -Query 'SELECT name, type_desc, size / 128 AS SizeMB, max_size, growth, is_percent_growth FROM sys.database_files'
```

## Example script

```powershell
<#
    SQL Day 7 example: why is a transaction log filling up?

    For each database: log size and percent used, and the reason its space
    can't be reused. For ACTIVE_TRANSACTION, it names the oldest open
    transaction's session, login, computer and program, so you know who to ask.
#>
param(
    [string]$ServerInstance = 'LAB-SQL01',
    [int]$WarnPercent = 80
)

$space = Invoke-Sqlcmd -ServerInstance $ServerInstance -Query 'DBCC SQLPERF(LOGSPACE)'
$reuse = Invoke-Sqlcmd -ServerInstance $ServerInstance -Query 'SELECT name, log_reuse_wait_desc FROM sys.databases'

foreach ($db in $space) {
    $name = $db.'Database Name'
    $why = ($reuse | Where-Object name -eq $name).log_reuse_wait_desc
    $who = ''
    if ($why -eq 'ACTIVE_TRANSACTION') {
        $open = Invoke-Sqlcmd -ServerInstance $ServerInstance -Database $name -Query 'DBCC OPENTRAN WITH TABLERESULTS'
        $spid = ($open | Where-Object Field -eq 'OLDACT_SPID').Value
        $s = Invoke-Sqlcmd -ServerInstance $ServerInstance -Query "SELECT login_name, host_name, program_name FROM sys.dm_exec_sessions WHERE session_id = $spid"
        $who = "session $spid, $($s.login_name) on $($s.host_name) ($($s.program_name)), open since $(($open | Where-Object Field -eq 'OLDACT_STARTTIME').Value)"
    }
    [pscustomobject]@{
        Database  = $name
        LogMB     = [math]::Round($db.'Log Size (MB)')
        UsedPct   = $db.'Log Space Used (%)'
        WaitingOn = $why
        Result    = if ($db.'Log Space Used (%)' -ge $WarnPercent) { "CHECK: $who" } else { 'OK' }
    }
}
```

## Lab

1. Check log use on every database. Which log is nearly full?
2. Read `log_reuse_wait_desc`. What is LabApp's log waiting for?
3. Find the 9002 errors in the error log. When did changes start failing?
4. Find the oldest open transaction in LabApp and the session's owner, computer and program. How long has it been open?
5. Run the example script (`C:\Lab\Scripts\day-07-Get-LogSpaceCause.ps1`) and save its output for the ticket.
6. Suppose you've reached the owner, who says the session was a forgotten test and nothing in it should be kept. End it: `Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'KILL 64'`.
7. Check `log_reuse_wait_desc` again. Why does it now say `LOG_BACKUP`? Take a log backup: `Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "BACKUP LOG [LabApp] TO DISK = N'D:\Backup\LabApp\LabApp_LOG_manual.trn' WITH COMPRESSION, CHECKSUM"`, then check log use again.
8. The log is 2 GB with 10 percent growth and a 2 GB maximum. Write what you'd change and why, but leave the size alone: it's sized for the real workload.
9. Write the ticket note: the database, the symptom, the cause and owner, who approved ending the session, and the log use before and after.

## Check yourself

1. What does `ACTIVE_TRANSACTION` in `log_reuse_wait_desc` mean?

    ??? question "Answer"
        An open transaction is stopping the log's space being reused. Find it with DBCC OPENTRAN.

2. What does error 9002 mean?

    ??? question "Answer"
        The transaction log is full and can't grow, so changes in that database fail.

3. Why isn't shrinking the log the fix for a full log?

    ??? question "Answer"
        The cause is still there, so the log fills and grows again. Fix why it can't reuse space.

4. What happens to an open transaction's changes when you end its session?

    ??? question "Answer"
        They're rolled back: undone.
