# Day 14: Health checks at scale

**Goal:** run one script that checks every SQL Server instance the same way (services, backups, jobs, disk, version and errors), read its PASS and FAIL lines, put the results in the ticket, and keep the instance list itself correct.

**Time:** about 15 minutes reading, 35 minutes lab.

## Read

### One script, every instance

Days 1 to 13 each checked one thing. A **health check** runs the most important of them together, on every instance, the same way every time:

| Check | Fails when | Day |
| --- | --- | --- |
| Connect | The instance doesn't answer | 3 |
| Services | The engine or Agent isn't running | 1 |
| Backups | A database has no full backup in the last 26 hours (or your policy's number) | 5 |
| Jobs | An Agent job failed in the last day | 8 |
| Disk | A drive with database files is under 15% free | 7 |
| Version | The build is older than the approved one | 12 |
| Error log | Errors of severity 17 or higher in the last day | 2 |

The numbers are parameters, so your team sets them once and the script uses them everywhere.

### PASS and FAIL, per instance

Each check gives one line: the instance, the check, PASS or FAIL, and a detail that says **what** failed ("no full backup in 26 h: LabReports"), so the reader can act without rerunning anything. At the end, one line per instance: PASS, or FAIL with the checks that failed. Paste both into the ticket.

A FAIL isn't always a fire. "Version behind" is a plan for next month; "Error log: 824" is today. The health check finds things; you decide what each one means and who owns it.

### The instance list is documentation

The script reads `C:\Lab\SQL\instances.csv`: each instance's exact name, how to connect (a port, where SQL Browser is off), and its owner. The list is only as good as its upkeep:

- A new instance that isn't on the list is never checked, and nobody notices.
- A retired instance left on the list fails every day, and people learn to ignore the red line, which is worse.

When an instance is built, moved or retired, the list changes in the same ticket. The only way to know every instance is healthy is to know every instance.

!!! example "Three ways"
    Checking SQL Server health every morning:

    - **Click:** SSMS on each instance: Agent job history, the error log, a backup report. Slow, and easy to skip one.
    - **Command:** the queries from earlier days with `Invoke-Sqlcmd`, against one instance.
    - **At scale:** today's example script, which runs every check on every instance in the list and ends with one line per instance.

!!! abstract "Ticket it"
    For a health check: the date and time, the instance list used, the full output, and for each FAIL either "known, see ticket ..." or a new ticket with its owner. A health check that finds something and creates nothing has done half its job.

!!! success "Name it"
    The script prints each instance by its exact name, including the instance part (`LAB-SQL01\TOOLS`). "SQL is fine" is not a health check result; "LAB-SQL01 FAIL (Backups: LabReports), LAB-SQL01\TOOLS FAIL (Jobs, Version)" is.

!!! info "Automate it"
    Schedule the health check (a scheduled task or an Agent job on a management server) to run before the team starts, and save its output by date. A week of saved results shows which FAILs keep coming back.

!!! warning "Security"
    The health check reads: it should change nothing, and its account needs only the permissions to read what it checks (VIEW SERVER STATE, msdb read). Don't run it as sysadmin out of convenience.

## Try it

The instance list, and one check on its own: services, by the right names for each instance:

```powershell
Import-Csv -Path C:\Lab\SQL\instances.csv | Format-Table -Property Name, Connect, Owner
Get-Service -ComputerName LAB-SQL01 -Name MSSQLSERVER, SQLSERVERAGENT, 'MSSQL$TOOLS', 'SQLAgent$TOOLS' | Select-Object -Property Name, Status
```

Serious errors in the last day, by severity:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "EXEC xp_readerrorlog 0, 1, N'Severity:'" |
    Where-Object { $_.LogDate -ge (Get-Date).AddDays(-1) } |
    Select-Object -Property LogDate, @{ Name = 'Severity'; Expression = { [int]($_.Text -replace '.*Severity: (\d+).*', '$1') } }, Text | Format-Table -AutoSize
```

## Example script

```powershell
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
```

## Lab

1. Read the instance list. How many instances, and how is each one reached?
2. Run the example script (`C:\Lab\Scripts\day-14-Invoke-SqlHealthCheck.ps1`) and save the output: add `| Out-File -FilePath C:\Lab\Notes\sql-health-$(Get-Date -Format yyyyMMdd).txt` to the end of the line.
3. For each FAIL, write one line: what it is, whether it's known (which earlier day found it), and who owns it.
4. LAB-SQL01's error log FAILs. Which errors are they, and are they still happening, or from earlier today?
5. LAB-SQL01\TOOLS: read the failed job's message (Day 8's history query against `LAB-SQL01,50433`). Whose problem is the foreign key conflict, the DBA's or the app team's?
6. LAB-SQL02 fails to connect. Its owner confirms it was retired last month. Remove it from the list: `Import-Csv -Path C:\Lab\SQL\instances.csv | Where-Object -Property Name -ne 'LAB-SQL02' | Export-Csv -Path C:\Lab\SQL\instances.csv -NoTypeInformation`.
7. Run the health check again. What changed?
8. Run it with `-FullBackupHours 300`. Which FAIL disappears? Why is changing a threshold to make a check pass the wrong fix?
9. Write the ticket note: the run's output, one line per FAIL with its owner or ticket, and the instance list change.

## Check yourself

1. Why does each FAIL line say what failed, not just FAIL?

    ??? question "Answer"
        So whoever reads the ticket can act without rerunning anything: "no full backup in 26 h: LabReports" names the database and the rule.

2. A retired instance is still in the list and fails every day. Why is that a problem?

    ??? question "Answer"
        People learn to ignore the red line, and then miss a real failure. The list is documentation and has to be kept correct.

3. Why is the TOOLS instance listed with a port as its connection?

    ??? question "Answer"
        SQL Browser is off on LAB-SQL01, so clients can't look up the named instance's port; the list says how to reach it.

4. Why should the health check's account not be sysadmin?

    ??? question "Answer"
        It only reads. Least privilege: VIEW SERVER STATE and msdb read are enough, and a stolen health-check account then can't change anything.
