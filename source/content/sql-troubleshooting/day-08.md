# Day 8: SQL Agent jobs

**Goal:** read a job's steps, owner and history, fix a job that's been failing quietly, and set up a notification so the next failure reaches a person the same morning.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### What a job is

SQL Server Agent runs **jobs**: scheduled work like backups, loads and maintenance. A job has:

- **Steps**, run in order, each with a type (usually T-SQL), a database it runs in, and what to do on success or failure (go to the next step, or quit reporting failure).
- **Schedules**: when it runs.
- An **owner**: the login the job belongs to.
- **Notifications**: who's told when it fails.

msdb holds all of it: `sysjobs`, `sysjobsteps`, `sysjobschedules`, `sysjobhistory`, `sysoperators`.

### Quiet failures are the dangerous ones

A job that fails loudly gets fixed. A job that fails quietly, every night, with nobody told, is how LabReports went nine days without a backup (Day 5). The step that failed was the load, and the backup was a later step in the same job, so it never ran. Three habits prevent this:

1. **Every job that matters notifies someone on failure**, through an **operator** (a name and an email address) and Database Mail.
2. **Backups are their own jobs**, not the last step of something else.
3. **Someone checks job history** as part of the daily health check, by job name, not "any red in SSMS".

### Owners

Jobs run with their owner's rights (T-SQL steps owned by a sysadmin run as the Agent service account). A job owned by a person's login breaks when that person leaves and their account is disabled, often months later, at night. Give jobs a stable owner: `sa` (often disabled but still valid as an owner) or a dedicated login your standards name.

### Reading history

`sysjobhistory` holds one row per step per run, plus a job outcome row (step 0). The message for a failed step usually says exactly what went wrong: "Cannot open database "LabReports_Stage" requested by the login" is a missing or renamed database, not a mystery.

### Changing jobs safely

- Change a step with `msdb.dbo.sp_update_jobstep` (or SSMS), the job with `sp_update_job`.
- Run it now with `sp_start_job` to test: it returns as soon as the job starts, so check the history afterward.
- Record what you changed: the step's old and new settings.

!!! example "Three ways"
    Finding why a job failed:

    - **Click:** SSMS > SQL Server Agent > Jobs > right-click the job > **View History**, and expand the failed run.
    - **Command:** a query on `msdb.dbo.sysjobhistory` joined to `sysjobs`, newest first.
    - **At scale:** today's example script lists every job on every instance with its last outcome, owner and notification, and flags the risky ones.

!!! abstract "Ticket it"
    For a job fix: the job and server, how long it had been failing (from history), the cause, each setting changed (old and new), the test run's result, and the notification now in place.

!!! success "Name it"
    Name the job and its steps exactly. "Fixed the nightly job" leaves people guessing on a server with twenty jobs; "LabReports - Nightly load, step 1, database changed from LabReports_Stage to LabReports" doesn't.

!!! warning "Security"
    Jobs run with high rights. Review new jobs and changed steps like any other change, keep job owners to stable logins, and don't put passwords in job steps: use credentials and proxies.

## Try it

Every job, its owner and last outcome:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'SELECT name, enabled, owner, LastRunOutcome, LastRun FROM msdb.dbo.sysjobs' | Format-Table -AutoSize
```

The failing job's history:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "SELECT TOP 10 j.name, h.run_date, h.run_status, h.message FROM msdb.dbo.sysjobhistory AS h
JOIN msdb.dbo.sysjobs AS j ON j.job_id = h.job_id WHERE j.name = N'LabReports - Nightly load' ORDER BY h.instance_id DESC" |
    Format-Table -Property JobName, RunTime, Status -AutoSize
```

Its steps, and which database each runs in:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "SELECT j.name, s.step_id, s.step_name, s.database_name, s.command FROM msdb.dbo.sysjobsteps AS s
JOIN msdb.dbo.sysjobs AS j ON j.job_id = s.job_id WHERE j.name = N'LabReports - Nightly load'" | Format-List
```

Does `LabReports_Stage` exist?

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'SELECT name, state_desc FROM sys.databases'
```

## Example script

```powershell
<#
    SQL Day 8 example: a quick risk check of every SQL Agent job on an instance.

    One line per job: enabled, owner, last outcome, and whether anyone is told
    when it fails. Flags failed jobs, jobs owned by a person's login, and
    enabled jobs with no failure notification.
#>
param(
    [string]$ServerInstance = 'LAB-SQL01',
    [string[]]$StableOwners = @('sa')
)

$jobs = Invoke-Sqlcmd -ServerInstance $ServerInstance -Query 'SELECT name, enabled, owner, LastRunOutcome, LastRun, NotifyEmail FROM msdb.dbo.sysjobs'
foreach ($j in $jobs) {
    $risks = @()
    if ($j.LastRunOutcome -eq 'Failed') { $risks += 'last run failed' }
    if ($StableOwners -notcontains $j.owner) { $risks += "owned by $($j.owner)" }
    if ($j.enabled -eq 1 -and -not $j.NotifyEmail) { $risks += 'nobody told on failure' }
    if ($j.enabled -eq 0) { $risks += 'disabled' }
    [pscustomobject]@{
        Job     = $j.name
        LastRun = $j.LastRun
        Outcome = $j.LastRunOutcome
        Risks   = if ($risks) { $risks -join '; ' } else { 'none' }
    }
}
```

## Lab

1. List the jobs. Which one failed last time, and who owns it?
2. Read its history. How many nights in a row has it failed, and when did it last succeed?
3. Read its steps. Which database does step 1 use, and does it exist? (The LabReports team moved staging into a schema inside `LabReports` and dropped `LabReports_Stage`.)
4. Run the example script (`C:\Lab\Scripts\day-08-Get-JobRisk.ps1`) and save its output for the ticket.
5. Point step 1 at `LabReports`: `Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "EXEC msdb.dbo.sp_update_jobstep @job_name = N'LabReports - Nightly load', @step_id = 1, @database_name = N'LabReports'"`.
6. Give the job a stable owner with `sp_update_job` and `@owner_login_name = N'sa'`.
7. Add an operator (`EXEC msdb.dbo.sp_add_operator @name = N'DBA Team', @email_address = N'dba-team@lab.local'`) and tell it about failures (`sp_update_job` with `@notify_level_email = 2, @notify_email_operator_name = N'DBA Team'`).
8. Run the job now with `EXEC msdb.dbo.sp_start_job @job_name = N'LabReports - Nightly load'`, then read its history. Did it succeed?
9. Run the example script again. Which risks are left, and which would you fix next? (Hint: every other job has nobody told.)
10. Write the ticket note: how long it failed, the cause, each change, the test run, and the notification. Add a follow-up to move the LabReports backup into its own job.

## Check yourself

1. Why did LabReports' backup stop when the load failed?

    ??? question "Answer"
        The backup was a later step in the same job, and the job quit when step 1 failed.

2. What's wrong with a job owned by a person's login?

    ??? question "Answer"
        When that person leaves and the login is disabled, the job starts failing.

3. Where do you read why a job step failed?

    ??? question "Answer"
        In msdb.dbo.sysjobhistory (or View History in SSMS): the failed step's message.

4. What does `sp_start_job` tell you about whether the job worked?

    ??? question "Answer"
        Nothing: it returns when the job starts. Check the history afterward.
