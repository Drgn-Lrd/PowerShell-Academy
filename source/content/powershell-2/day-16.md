# Day 16: Running scripts unattended

**Goal:** schedule a script to run on its own, as the right account, with its output and errors going somewhere people will see them.

**Time:** about 20 minutes reading, 25 minutes lab.

## Read

### What changes when nobody's watching

A script you run by hand has you: you see the red text, you type the password, you notice it hung. A scheduled script has nobody. So before you schedule anything, check four things:

1. **It never asks for anything.** No `Read-Host`, no `Get-Credential`, no confirmation prompts. Anything that waits for a person hangs forever.
2. **It runs as the right account**, with only the rights it needs.
3. **Its output goes to a file**, because the screen it writes to doesn't exist.
4. **A failure gets noticed**: a log line, an event, an exit code a monitoring tool can see.

### A scheduled task in three parts

`ScheduledTasks` is the module for the Windows Task Scheduler. A task is built from parts:

```powershell
$action  = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument '-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "C:\Lab\Scripts\day-16-Get-CertDaily.ps1"'
$trigger = New-ScheduledTaskTrigger -Daily -At 6:00AM
$who     = New-ScheduledTaskPrincipal -UserId 'LAB\gmsa-certrpt$' -LogonType Password
Register-ScheduledTask -TaskName 'Lab cert report' -TaskPath '\Lab\' -Action $action -Trigger $trigger -Principal $who -Description 'Daily certificate expiry report'
```

| Part | What it says |
| --- | --- |
| action | what to run: `powershell.exe` with `-File` and the full path to the script |
| trigger | when: daily, weekly, at startup |
| principal | as whom, and how it signs in |

The arguments matter:

- `-NoProfile` stops your personal profile running first (it might not exist for the task's account, or might do something slow).
- `-NonInteractive` makes anything that tries to ask a question fail instead of waiting.
- `-ExecutionPolicy Bypass` for this one run only, if your policy would block the script. Better still, sign the script (Month 3) and leave the policy alone.

### Which account?

| Account | Use it when |
| --- | --- |
| **gMSA** (group managed service account) | the task needs network or domain rights. Windows looks after its password, so there's nothing to store or rotate by hand |
| `SYSTEM` | the task only touches this server and needs full local rights |
| a normal user account | almost never: its password expires, and someone has to type it into the task |

A gMSA's name ends in `$`, and the task principal uses `-LogonType Password` (Windows fetches the password from Active Directory for you). Your domain admins create the gMSA and allow the server to use it; you can check it on the server with `Test-ADServiceAccount`.

!!! warning "Security"
    Give the task's account only what the script needs. A report that reads certificates doesn't need to be a domain admin. And never use `Register-ScheduledTask -User 'LAB\someone' -Password '...'`: the password lands in your history and any transcript, and the task breaks the day it changes.

### Run it now, and check it

You don't have to wait until 6 AM. Start it and look at the result:

```powershell
Start-ScheduledTask -TaskPath '\Lab\' -TaskName 'Lab cert report'
Get-ScheduledTaskInfo -TaskPath '\Lab\' -TaskName 'Lab cert report'
```

`LastTaskResult` is the script's **exit code**: `0` means success. `267011` means it has never run. Anything else is a failure. Nothing from the script shows in your window: it ran in the background, as a different account. Its log file is how you find out what happened.

### Getting failures noticed

Make the script say clearly when it fails, in ways a monitoring tool can watch:

- **An exit code**: `exit 1` at the end when something failed, so `LastTaskResult` isn't 0.
- **A log line** with `FAILED` in it (Day 7).
- **An event** in the Application log, which most monitoring tools can alert on:

```powershell
New-EventLog -LogName Application -Source LabCertReport          # once per server, as admin
Write-EventLog -LogName Application -Source LabCertReport -EventId 1001 -EntryType Error -Message 'Cert report: LAB-FAKE99 not reached'
Get-EventLog -LogName Application -Source LabCertReport -Newest 5
```

!!! tip "Same command, different spelling"
    `schtasks.exe` is the old command-line tool for scheduled tasks: `schtasks /query /tn "\Lab\Lab cert report"`. You'll find it in old batch files. The `*-ScheduledTask` cmdlets give you objects instead of text.

## Try it

```powershell
$action  = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument '-NoProfile -NonInteractive -File "C:\Lab\Scripts\day-16-Get-CertDaily.ps1"'
$trigger = New-ScheduledTaskTrigger -Daily -At 6:00AM
$who     = New-ScheduledTaskPrincipal -UserId 'LAB\gmsa-certrpt$' -LogonType Password
Register-ScheduledTask -TaskName 'Lab cert report' -TaskPath '\Lab\' -Action $action -Trigger $trigger -Principal $who -Description 'Daily certificate expiry report'
```

```powershell
Get-ScheduledTask -TaskPath '\Lab\'
Get-ScheduledTaskInfo -TaskPath '\Lab\' -TaskName 'Lab cert report'
```

```powershell
Start-ScheduledTask -TaskPath '\Lab\' -TaskName 'Lab cert report'
Get-ScheduledTaskInfo -TaskPath '\Lab\' -TaskName 'Lab cert report' | Select-Object -Property LastRunTime, LastTaskResult, NextRunTime
Get-Content -Path C:\Lab\Logs\certdaily.log -Tail 5
```

```powershell
New-EventLog -LogName Application -Source LabCertReport
Write-EventLog -LogName Application -Source LabCertReport -EventId 1001 -EntryType Error -Message 'Cert report: LAB-FAKE99 not reached'
Get-EventLog -LogName Application -Source LabCertReport -Newest 5 | Select-Object -Property TimeGenerated, EntryType, Message
```

## Example script

```powershell
<#
    Day 16 example: the daily certificate check, written to run unattended.

    Never asks for anything. Writes a log line per server to C:\Lab\Logs\certdaily.log
    and a CSV report to C:\Lab\Reports. If any server failed or wasn't reached, it
    writes an Application event (if the LabCertReport source exists) and ends with
    exit code 1, so the scheduled task shows a failure.
#>
param(
    [string]$ServerFile = 'C:\Lab\servers.txt',
    [int]$WarnDays = 60,
    [string]$LogPath = 'C:\Lab\Logs\certdaily.log',
    [string]$ReportFolder = 'C:\Lab\Reports'
)

$ErrorActionPreference = 'Stop'      # any unexpected error stops the run, and is logged below

function Write-Log {
    param([string]$Message, [string]$Level = 'INFO')
    Add-Content -Path $LogPath -Value ('{0}  {1,-6}  {2}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Level, $Message)
}

$problems = 0
try {
    Write-Log "Run started as $env:USERNAME"
    $servers = Get-Content -Path $ServerFile | ForEach-Object { $_.Trim() } | Where-Object { $_ }

    $rows = foreach ($server in $servers) {
        try {
            $certs = Invoke-Command -ComputerName $server -ScriptBlock { Get-ChildItem -Path Cert:\LocalMachine\My } -ErrorAction Stop
            $soon  = @($certs | Where-Object { $_.NotAfter -lt (Get-Date).AddDays($WarnDays) })
            $state = if ($soon.Count) { 'Fail' } else { 'Pass' }
            if ($soon.Count) { $problems++ }
            Write-Log -Level $(if ($soon.Count) { 'WARN' } else { 'INFO' }) -Message "${server}: $state, $($soon.Count) certificate(s) inside $WarnDays days"
            [pscustomobject]@{ Server = $server; Result = $state; Soon = $soon.Count }
        }
        catch {
            $problems++
            Write-Log -Level FAILED -Message "${server}: not reached. Check the name and WinRM (Test-WSMan $server)."
            [pscustomobject]@{ Server = $server; Result = 'Not reached'; Soon = '' }
        }
    }

    $csv = Join-Path -Path $ReportFolder -ChildPath ('certdaily-{0}.csv' -f (Get-Date -Format 'yyyy-MM-dd'))
    $rows | Export-Csv -Path $csv -NoTypeInformation
    Write-Log "Report saved to $csv"
}
catch {
    $problems++
    Write-Log -Level FAILED -Message "Run stopped: $($_.Exception.Message)"
}

if ($problems) {
    Write-Log -Level FAILED -Message "$problems problem(s) found"
    try { Write-EventLog -LogName Application -Source LabCertReport -EventId 1001 -EntryType Error -Message "Cert report: $problems problem(s). See $LogPath" }
    catch { Write-Log -Level WARN -Message 'Could not write the event: register the LabCertReport source once with New-EventLog.' }
    exit 1
}
Write-Log 'Run finished with no problems'
exit 0
```

!!! note "More than one way"
    Running a script on a schedule:

    - **A scheduled task** on the server, as here: built into Windows, runs even if nobody's signed in, and `Get-ScheduledTaskInfo` shows the last result.
    - **A scheduled job** (`Register-ScheduledJob`): a PowerShell wrapper around the same scheduler that also keeps the output for you to read later with `Receive-Job`. Windows PowerShell 5.1 only.
    - **A central tool**: an automation server or your monitoring platform runs the script on a schedule from one place, with its own logs and alerts. Better when many servers run the same job.

!!! info "Automate it"
    Registering the task is itself a script. Keep the `Register-ScheduledTask` lines in a file, and setting up the same scheduled report on a new server is one command instead of twenty clicks in Task Scheduler.

## Lab

1. Register the task from **Try it**. Check it with `Get-ScheduledTask`. What does `LastTaskResult` say before it has ever run?
2. Start it with `Start-ScheduledTask`. Did anything show in your window? Where do you look to see what it did?
3. Read `Get-ScheduledTaskInfo` and the last lines of `C:\Lab\Logs\certdaily.log`. What was the exit code, and why?
4. Register the event source, run the task again, and find the event it wrote in the Application log.
5. Read the example script (`C:\Lab\Scripts\day-16-Get-CertDaily.ps1`) and find every line that makes it safe to run unattended.
6. On your lab VM: register a real daily task for a script of yours, run it with `Start-ScheduledTask`, and check `LastTaskResult` in Task Scheduler.

## Check yourself

1. Why does a scheduled script need `-NonInteractive` and no `Read-Host`?

    ??? question "Answer"
        Nobody is there to type. Anything that waits for input hangs forever. `-NonInteractive` makes it fail straight away instead, so the failure is noticed.

2. Why is a gMSA better than a normal user account for a scheduled task?

    ??? question "Answer"
        Windows manages its password, so there's nothing to type into the task, store, or update when it changes, and it can't expire and quietly break the task.

3. What does `LastTaskResult` hold, and what does `0` mean?

    ??? question "Answer"
        The exit code of the last run. `0` means it succeeded; anything else (apart from 267011, never run) means a failure.

4. Name two ways a scheduled script can make sure a failure gets noticed.

    ??? question "Answer"
        Any two of: end with a non-zero exit code, write a log line with FAILED in it, write an event to the Application log that monitoring can alert on.
