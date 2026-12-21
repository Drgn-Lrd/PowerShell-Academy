# Day 9: Blocking and slow queries, without writing queries

**Goal:** find the session at the head of a blocking chain, see what it's doing and who owns it, and decide what to do, using ready-made commands rather than writing SQL of your own.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### Blocking is normal, until it isn't

When one session changes a row, it **locks** it until its transaction finishes, so others can't read half-changed data. Another session that wants the same row **waits**. That's blocking, and for a few milliseconds it's normal. It becomes a problem when the first session holds its locks for a long time: everything behind it waits, and users see the app hang.

### The chain and its head

Blocking forms chains: 73 waits for 71, which waits for 64. Only the **head blocker** (64) matters: it's the one session not waiting on anyone, and every other session in the chain is a victim. Ending a victim loses its work and fixes nothing.

The head blocker is often **not busy**. The classic is a session in SSMS that ran `BEGIN TRAN` and an `UPDATE`, and then whoever ran it went to lunch: it's "sleeping" with an open transaction, holding its locks.

### The ready-made tools

You don't need to write queries for this:

| Tool | Shows |
| --- | --- |
| `sp_who2` | Every session: status, login, computer, the database, and **BlkBy** (who it's waiting on) |
| `sys.dm_exec_requests` | What's running now, `blocking_session_id`, the wait type and how long it's waited |
| `sys.dm_exec_sessions` | Who each session is: login, computer, program, open transactions |
| `DBCC INPUTBUFFER(spid)` | The last command a session sent |
| Activity Monitor (SSMS) | The same, with a "Head Blocker" column |

Keep these as saved one-liners, like today's example script.

### What to do about it

1. **Find the head blocker** and what it's doing (`DBCC INPUTBUFFER`).
2. **Find its owner** (login, computer, program). If it's a person, ask them to commit or roll back. If it's the app, it's usually a bug or a missing index: tell the developers, with the command and how long it blocked.
3. **Only if it can't wait**, and with approval, end it with `KILL`. Its transaction rolls back, which can itself take time for a big change.
4. **Record it**, because a blocker that happened once will happen again.

### When it's slow, not blocked

A query that's slow without being blocked is usually doing too much work: scanning a big table, missing an index, or out-of-date statistics (Day 10). The built-in SSMS reports (**Performance - Top Queries by Average CPU Time**) show the worst. That's the point to hand over to the developer or DBA with the facts: the query, its duration and how often it runs.

!!! example "Three ways"
    Finding the head blocker:

    - **Click:** SSMS > right-click the server > **Activity Monitor** > **Processes**, sort by **Head Blocker**.
    - **Command:** `EXEC sp_who2` and follow **BlkBy** back to the session that isn't waiting on anyone.
    - **At scale:** today's example script follows the chain for you and prints the head blocker with its owner and last command.

!!! abstract "Ticket it"
    For blocking: when it started and ended, the head blocker's session, login, computer, program and last command, how many sessions waited and for how long, what you did (asked the owner, or KILL with whose approval), and the follow-up for the app team.

!!! success "Name it"
    Name the person or app and the computer, not just "a session": the owner is the one who can say whether their change is safe to roll back.

!!! warning "Security"
    `KILL` rolls back the session's work. Never kill sessions you can't identify, never kill SQL Server's own system sessions, and get approval for anything that belongs to a person or the app.

## Try it

Every user session and who it's waiting on:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'EXEC sp_who2' | Where-Object { $_.SPID -gt 50 } |
    Format-Table -Property SPID, Status, Login, HostName, BlkBy, DBName, Command, ProgramName -AutoSize
```

What's running and waiting right now:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'SELECT session_id, status, command, blocking_session_id, wait_type, wait_time_ms FROM sys.dm_exec_requests WHERE blocking_session_id <> 0' |
    Format-Table -AutoSize
```

The head of the chain: what it last ran, and who it is.

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'DBCC INPUTBUFFER(64)' | Format-List
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'SELECT session_id, login_name, host_name, program_name, status, open_transaction_count, last_request_end_time FROM sys.dm_exec_sessions WHERE session_id = 64' | Format-List
```

Try to end a victim instead, and read what happens:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'KILL 73'
```

## Example script

```powershell
<#
    SQL Day 9 example: find the head blocker(s) and who they are.

    Follows each blocked session's chain back to the session that isn't
    waiting on anyone, then prints that session's owner, computer, program,
    open transactions, last command and how many sessions are behind it.
#>
param([string]$ServerInstance = 'LAB-SQL01')

$who = Invoke-Sqlcmd -ServerInstance $ServerInstance -Query 'EXEC sp_who2' | Where-Object { $_.SPID -gt 50 }
$blockedBy = @{}
foreach ($s in $who) { if ($s.BlkBy.Trim() -ne '.') { $blockedBy[[int]$s.SPID] = [int]$s.BlkBy } }
if ($blockedBy.Count -eq 0) { 'No blocking right now.'; return }

$heads = @{}
foreach ($spid in $blockedBy.Keys) {
    $head = $spid
    while ($blockedBy.ContainsKey($head)) { $head = $blockedBy[$head] }
    $heads[$head] = 1 + $(if ($heads.ContainsKey($head)) { $heads[$head] } else { 0 })
}

foreach ($head in $heads.Keys) {
    $s = Invoke-Sqlcmd -ServerInstance $ServerInstance -Query "SELECT login_name, host_name, program_name, open_transaction_count, last_request_end_time FROM sys.dm_exec_sessions WHERE session_id = $head"
    $cmd = Invoke-Sqlcmd -ServerInstance $ServerInstance -Query "DBCC INPUTBUFFER($head)"
    [pscustomobject]@{
        HeadBlocker   = $head
        Login         = $s.login_name
        Computer      = $s.host_name
        Program       = $s.program_name
        OpenTran      = $s.open_transaction_count
        IdleSince     = $s.last_request_end_time
        SessionsBehind = $heads[$head]
        LastCommand   = $cmd.event_info
    } | Format-List
}
```

## Lab

1. List the user sessions with `sp_who2`. Which ones are waiting, and on whom?
2. Draw the chain on paper: who waits for whom, and which session is the head?
3. Read the head blocker's last command and who it belongs to. Why is it "sleeping" but still blocking?
4. Try to end session 73. Why is that the wrong session?
5. Run the example script (`C:\Lab\Scripts\day-09-Get-HeadBlocker.ps1`) and save its output for the ticket.
6. Is this the same session that filled LabApp's log on Day 7? What does that tell you about one cause showing up two ways?
7. You've reached the owner, who confirms the change was a test. With that approval, end session 64 and run the example script again.
8. Write the ticket note: the chain, the head blocker and owner, who approved the KILL, and a follow-up so admin changes in production are done in a transaction that's committed straight away (or not in SSMS at all).

## Check yourself

1. What's a head blocker?

    ??? question "Answer"
        The session at the start of a blocking chain: it blocks others but isn't waiting on anyone itself.

2. Why can a "sleeping" session block others?

    ??? question "Answer"
        It has an open transaction holding locks, even though it isn't running anything.

3. Why not kill a session that's waiting?

    ??? question "Answer"
        It's a victim: killing it loses its work and the head blocker still blocks everyone else.

4. What does `DBCC INPUTBUFFER` show?

    ??? question "Answer"
        The last command a session sent to the server.
