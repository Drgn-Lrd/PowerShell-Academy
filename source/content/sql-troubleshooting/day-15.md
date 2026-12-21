# Day 15: Capstone

**Goal:** work a real-looking incident from report to close: find the cause in the logs, fix it with approval, get back what was lost to a point in time, verify with the app owner, and close the ticket with the evidence and a prevention step.

**Time:** about 10 minutes reading, 50 minutes lab.

## Read

### The incident

The LabApp team's report is in `C:\Lab\Notes\INC-order-screens.txt`. In short:

```{.powershell .no-try}
Reported:  order screens hang and then time out, on both web servers
Also:      the Open Orders list has been empty since this afternoon
Ask:       find the cause, fix it, get anything lost back, tell Priya (app owner) when to test
Approval:  changes on LAB-SQL01 need an OK from Dana Ortiz (DBA lead) in the ticket first
```

Two symptoms. They may have one cause or two. Don't decide before the evidence does.

### What a finished ticket looks like

- [ ] **The report**, and what you checked first, with times.
- [ ] **Evidence as text**: the app's log lines, the SQL Server error log entries, the query results that point to the cause.
- [ ] **The cause** of each symptom, in a sentence each, with the evidence.
- [ ] **The approval** for each change, before the change, and the exact statements run.
- [ ] **The recovery**: what was restored, to which point in time and why that point, what was copied back, and the counts before and after.
- [ ] **The app owner's confirmation**, and what they tested.
- [ ] **A prevention step** for each cause, with an owner.

### How you'll work it

Read the app's log first: it says what users saw and when. Follow the errors into SQL Server's error log, then into the database (Days 2, 7 and 9). For anything lost, a restored copy and a careful copy-back (Days 5 and 6) beat restoring over the live database, because the live database has other work since the mistake that must not be lost. The reference solution handles the copy-back; try the lab first.

!!! abstract "Ticket it"
    Every step gets a note with its time, its evidence and its result. A coworker who reads the closed ticket next month should be able to tell what happened, what you did, and why, without asking you.

!!! success "Name it"
    Name the instance, database, session and person: "session 64 on LAB-SQL01, LAB\jsmith-adm from LAB-ADM01, open since Thursday" lets people act. "Someone was blocking" doesn't.

!!! warning "Security"
    Killing a session rolls back its work: the person who opened it needs to know, and the DBA lead approves it first. Never restore over the live database to get rows back, and copy back only the rows the app owner agrees are missing.

## Try it

The report and the app's log:

```powershell
Get-Content -Path C:\Lab\Notes\INC-order-screens.txt
Get-Content -Path "C:\ProgramData\LabApp\Logs\LabApp-$(Get-Date -Format yyyyMMdd).log"
```

What SQL Server's error log says about the same time:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "EXEC xp_readerrorlog 0, 1, N'LabApp'" | Select-Object -Last 4 | Format-Table -Property LogDate, Text -AutoSize
```

## Reference solution

```powershell
<#
    SQL Day 15 reference solution: copy rows a mistake deleted back from a restored copy.

    Counts the rows that match -Filter in the live table and in the restored
    copy, copies across only the rows the live table is missing (matched on
    -Key), and counts again. With -WhatIf it only counts. Running it twice
    copies nothing the second time. Restore the copy first (Day 6's script).
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [string]$ServerInstance = 'LAB-SQL01',
    [string]$Database = 'LabApp',
    [string]$RestoredCopy = 'LabApp_Restore',
    [string]$Table = 'dbo.Orders',
    [string]$Key = 'OrderID',
    [string]$Filter = "Status = 'Open'"
)

$sql = @{ ServerInstance = $ServerInstance; ErrorAction = 'Stop' }
if (-not (Invoke-Sqlcmd @sql -Query 'SELECT name FROM sys.databases' | Where-Object -Property name -eq $RestoredCopy)) {
    throw "$RestoredCopy isn't on $ServerInstance yet: restore it first with Day 6's script."
}
$count = "SELECT COUNT(*) AS Rows FROM $Table WHERE $Filter"
$liveBefore = (Invoke-Sqlcmd @sql -Database $Database -Query $count).Rows
$copyRows = (Invoke-Sqlcmd @sql -Database $RestoredCopy -Query $count).Rows
Write-Host "$Database $Table where $Filter : $liveBefore rows. $RestoredCopy : $copyRows rows."
if ($copyRows -eq 0) { throw "$RestoredCopy has no matching rows: was it restored to a point before the mistake?" }

$copied = 0
if ($PSCmdlet.ShouldProcess("$Database.$Table", "Copy the rows missing since the mistake from $RestoredCopy")) {
    Invoke-Sqlcmd @sql -Database $Database -Query "INSERT INTO $Table SELECT r.* FROM $RestoredCopy.$Table AS r
        WHERE r.$Filter AND NOT EXISTS (SELECT 1 FROM $Table AS o WHERE o.$Key = r.$Key)" | Out-Null
    $copied = $copyRows - $liveBefore
}
$liveAfter = (Invoke-Sqlcmd @sql -Database $Database -Query $count).Rows

[pscustomobject]@{
    Table       = "$Database.$Table"
    Filter      = $Filter
    LiveBefore  = $liveBefore
    InCopy      = $copyRows
    LiveAfter   = $liveAfter
    Result      = if ($liveAfter -ge $copyRows) { 'RESTORED' } else { 'NOT YET' }
}
```

!!! example "Three ways"
    Getting deleted rows back:

    - **Click:** SSMS's Restore Database dialog to a new name with a point in time, then the Import and Export wizard or a query window to copy rows. Easy to restore over the wrong database.
    - **Command:** `RESTORE ... WITH STOPAT` to a copy (Day 6), then one `INSERT ... SELECT ... WHERE NOT EXISTS`.
    - **At scale:** Day 6's restore script and the reference solution: counts before, the copy, counts after, and `-WhatIf` to check first.

!!! info "Automate it"
    The reference solution never copies a row twice and always counts, so the same command is the copy and the proof. Keep scripts like it ready before you need them: incidents are a bad time to write new SQL.

## Lab

1. Read the report and the app's log. Write down the times: when did open orders drop to 0, and when did the timeouts start? Are they the same event?
2. Search the error log for LabApp's errors. Which error number, and what does it say is full and why?
3. Find what's holding the log (Day 7): `log_reuse_wait_desc`, then `DBCC OPENTRAN (LabApp) WITH TABLERESULTS`. Which session, since when?
4. Find what's blocking (Day 9): `sp_who2`, and the head blocker's input buffer. Who is it, from where, and what did they leave open?
5. Write the change request in the ticket: kill session 64 (it rolls back their uncommitted credit limit change; tell them), then back up LabApp's log. Pretend Dana approves. Do it, and check log space and that the blocking chain is gone.
6. Open orders: count them in LabApp now. From the app's log, pick a point in time just before they dropped to 0, and say why that point.
7. Restore a copy of LabApp to that point with Day 6's script (`C:\Lab\Scripts\day-06-Restore-ToPointInTime.ps1 -StopAt ...`). Count open orders in the copy.
8. Run the reference solution (`C:\Lab\Scripts\day-15-Restore-LostRows.ps1`) with `-WhatIf`, then for real, then once more. What does the third run show, and why does that matter?
9. "Ask Priya to test": write the message you'd send, with what changed and what to check (the open orders list, the order screens on both web servers).
10. Close the ticket: the two causes, the evidence, each change with its approval, the recovery with counts, Priya's confirmation, and a prevention step for each cause (for example: an alert when a transaction stays open over an hour or the log is over 80% full; cleanup scripts reviewed and run with a row count check). Keep `LabApp_Restore` until Priya confirms, then plan to drop it.

## Check yourself

1. Why copy the missing rows back from a restored copy instead of restoring LabApp itself to before the mistake?

    ??? question "Answer"
        Restoring LabApp would throw away every order and change made since the mistake. A copy lets you take back only what was lost.

2. Why must session 64 be dealt with before copying the rows back?

    ??? question "Answer"
        Its open transaction held the log full (ACTIVE_TRANSACTION), so any new change to LabApp, including the copy-back, would fail with error 9002.

3. What does KILL do to the session's work, and who needs to know?

    ??? question "Answer"
        It rolls back the session's open transaction. The person who opened it, and the approver, need to know before it's done.

4. Why does the copy-back use WHERE NOT EXISTS?

    ??? question "Answer"
        So only rows missing from the live table are copied: running it again copies nothing, and no row is duplicated.
