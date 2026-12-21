# Day 20: Capstone

**Goal:** turn a repetitive task from your own job into a module the team can trust: signed, fully documented, with a dry run, logging, verification, rollback, a per-server report, and a JEA endpoint so people without admin rights can use the safe part.

**Time:** the full lunch hour, and more. This is the month's project: take a week of lunches if you need them.

## The job

Pick a task you or your team do by hand, on several servers, more than once a month. Good candidates are the ones that are boring, easy to get slightly wrong, and need proving afterwards. For example:

- turning an application's log level up for troubleshooting and back down afterwards, on exact servers;
- recycling application pools and checking the site answers afterwards;
- clearing old log files with a retention rule, and reporting what was removed;
- checking and fixing a setting that keeps drifting, like a service's start mode.

Choose something small enough to finish. A tool that does one job completely is worth more than one that does five jobs halfway.

If nothing from your own work fits yet, use the reference task below: **change the application log level on named servers, safely**.

## Requirements

Your module must:

1. **Be a module**: a `.psm1` with a manifest (`.psd1`) that has a version, author, description and an explicit `FunctionsToExport` list.
2. Have a **read** function (Get-) and a **change** function (Set-, Restart-, Clear-...), each taking exact server names with `-ComputerName`.
3. Support **`-WhatIf`** on every change, with `ConfirmImpact` set to match the risk (Day 17).
4. **Check before acting**: reachable, the file or service exists, the value isn't already right (idempotent, Day 1).
5. **Back up** before changing, **verify** by reading the real state back afterwards (Day 4), and **roll back automatically** if verification fails, then verify the rollback (Day 17).
6. Give **one result row per server**, including servers that couldn't be reached, and never stop the whole run because one server failed.
7. **Log** to the event log with documented event IDs (Day 17), and never write a secret anywhere (Day 9).
8. Have **complete comment-based help** for every function, an **about_ topic**, and pass the Day 18 coverage check.
9. **Pass the Day 19 review** script and the full checklist, reviewed by someone else.
10. Run under **Constrained Language Mode**, or be **signed** (Day 5), and preferably both.
11. Have a **JEA endpoint** (Day 8) that lets a non-admin group run the read function and, if it's safe, the change function with limited values.
12. Be **published** to the team's file-share repository (Day 19) at version 1.0.0.

Try it yourself first. The reference solution below covers requirements 2 to 7 for the log level task; the lab walks through the rest.

!!! info "Automate it"
    Picture the manual version: sign in to each server, find the config file, take a copy, change one value by hand, restart the pool, check the site, remember to change it back on Friday, and write it all into the ticket. The module does each server the same way every time, proves the result, puts it back if it goes wrong, and leaves an event behind that says so.

## Reference solution

```powershell
<#
.SYNOPSIS
    LabLogLevel: read and change the LabApp log level on named servers, with
    a dry run, backup, verification, automatic rollback and event log entries.

.DESCRIPTION
    Dot-source this file to try the functions, or save it as
    LabLogLevel\LabLogLevel.psm1 in a module folder.

    Event IDs (source LabTools, Application log):
      1100 change started   1101 change verified
      1102 rolled back      1103 rollback FAILED - needs a person

    Change history:
      1.0.0  2026-12-20  First version.
#>

#region Read
function Get-LabLogLevel {
    <#
    .SYNOPSIS
        Shows the LabApp default log level on each named server.
    .DESCRIPTION
        Reads Logging.LogLevel.Default from appsettings.json. Read-only.
        Servers that can't be reached get a row with Reached set to False.
    .PARAMETER ComputerName
        The servers to check, by exact name.
    .PARAMETER ConfigPath
        Where appsettings.json is on each server.
    .EXAMPLE
        Get-LabLogLevel -ComputerName LAB-WEB01, LAB-WEB02
        The log level on both web servers.
    .OUTPUTS
        PSCustomObject with Server, Reached, Level and Detail.
    .LINK
        Set-LabLogLevel
    #>
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][string[]]$ComputerName,
        [string]$ConfigPath = 'C:\Lab\Config\appsettings.json'
    )
    foreach ($name in $ComputerName) {
        try {
            $level = Invoke-Command -ComputerName $name -ErrorAction Stop -ScriptBlock {
                (Get-Content -Path $using:ConfigPath -Raw | ConvertFrom-Json).Logging.LogLevel.Default
            }
            [pscustomobject]@{ Server = $name; Reached = $true; Level = "$level"; Detail = '' }
        } catch {
            [pscustomobject]@{ Server = $name; Reached = $false; Level = ''; Detail = $_.Exception.Message }
        }
    }
}
#endregion

#region Change
function Set-LabLogLevel {
    <#
    .SYNOPSIS
        Changes the LabApp default log level on each named server, safely.
    .DESCRIPTION
        For each server: checks the file, skips it if the level is already
        right, backs the file up, changes the level, recycles LabAppPool,
        reads the level back, and restores the backup if anything fails.
        Writes events 1100-1103 (source LabTools). Never stops the whole run
        because one server failed.
    .PARAMETER ComputerName
        The servers to change, by exact name.
    .PARAMETER Level
        The new default log level. Debug is for troubleshooting only:
        set it back to Warning when you're done.
    .PARAMETER ConfigPath
        Where appsettings.json is on each server.
    .EXAMPLE
        Set-LabLogLevel -ComputerName LAB-WEB01, LAB-WEB02 -Level Debug -WhatIf
        Shows what would change, and changes nothing.
    .EXAMPLE
        Set-LabLogLevel -ComputerName LAB-WEB01 -Level Warning
        Puts LAB-WEB01 back to the normal level after troubleshooting.
    .OUTPUTS
        PSCustomObject with Server, Old, New and Result, one per server.
    .LINK
        Get-LabLogLevel
    #>
    [CmdletBinding(SupportsShouldProcess, ConfirmImpact = 'Medium')]
    param(
        [Parameter(Mandatory)][string[]]$ComputerName,
        [Parameter(Mandatory)][ValidateSet('Debug', 'Information', 'Warning', 'Error')][string]$Level,
        [string]$ConfigPath = 'C:\Lab\Config\appsettings.json'
    )
    foreach ($name in $ComputerName) {
        $row = [pscustomobject]@{ Server = $name; Old = ''; New = $Level; Result = '' }
        try {
            $old = (Get-LabLogLevel -ComputerName $name -ConfigPath $ConfigPath)
            if (-not $old.Reached) { $row.Result = "Not reached: $($old.Detail)"; $row; continue }
            $row.Old = $old.Level
            if ($old.Level -eq $Level) { $row.Result = 'No change needed'; $row; continue }
            if (-not $PSCmdlet.ShouldProcess("$name $ConfigPath", "Set log level from $($old.Level) to $Level")) { $row.Result = 'Preview only'; $row; continue }

            $row.Result = Invoke-Command -ComputerName $name -ErrorAction Stop -ScriptBlock {
                $path = $using:ConfigPath; $new = $using:Level
                function Write-Change([int]$Id, [string]$Type, [string]$Msg) {
                    try { Write-EventLog -LogName Application -Source LabTools -EventId $Id -EntryType $Type -Message $Msg -ErrorAction Stop } catch { }
                }
                $backup = "$path.$((Get-Date).ToString('yyyyMMdd-HHmmss')).bak"
                Copy-Item -Path $path -Destination $backup
                Write-Change 1100 Information "Log level change started on ${env:COMPUTERNAME}: $new. Backup $backup"
                try {
                    $cfg = Get-Content -Path $path -Raw | ConvertFrom-Json
                    $cfg.Logging.LogLevel.Default = $new
                    $cfg | ConvertTo-Json -Depth 10 | Set-Content -Path $path
                    Restart-WebAppPool -Name LabAppPool -ErrorAction Stop
                    $check = (Get-Content -Path $path -Raw | ConvertFrom-Json).Logging.LogLevel.Default
                    if ($check -ne $new) { throw "Read back '$check', expected '$new'." }
                    Write-Change 1101 Information "Log level verified on ${env:COMPUTERNAME}: $new"
                    'Changed and verified'
                } catch {
                    $reason = $_.Exception.Message
                    Copy-Item -Path $backup -Destination $path -Force
                    try { Restart-WebAppPool -Name LabAppPool -ErrorAction Stop } catch { }
                    if ((Get-FileHash -Path $path).Hash -eq (Get-FileHash -Path $backup).Hash) {
                        Write-Change 1102 Warning "Rolled back on ${env:COMPUTERNAME}: $reason"
                        "Rolled back: $reason"
                    } else {
                        Write-Change 1103 Error "ROLLBACK FAILED on ${env:COMPUTERNAME}: $reason. Restore $backup by hand."
                        "ROLLBACK FAILED: restore $backup by hand"
                    }
                }
            }
        } catch {
            $row.Result = "Failed: $($_.Exception.Message)"
        }
        $row
    }
}
#endregion
```

## Lab

The first steps work in the practice console with the reference solution. The rest are for your lab VM, with your own module or the reference one. In the practice console, all the lab servers share one pretend `C:\Lab` folder, so a change made on LAB-WEB01 also shows on LAB-WEB02; on real servers, each has its own file.

1. Load the reference solution (`. C:\Lab\Scripts\day-20-LabLogLevel.ps1`) and run `Get-LabLogLevel -ComputerName LAB-WEB01, LAB-WEB02, LAB-FAKE99`. What does each server get?
2. Run `Set-LabLogLevel -ComputerName LAB-WEB01, LAB-WEB02, LAB-FAKE99 -Level Debug -WhatIf`. Does anything change?
3. Register the event source (`New-EventLog -LogName Application -Source LabTools`) if you haven't, run it without `-WhatIf`, then run exactly the same command again. What's different the second time, and which events were written?
4. Put the level back to `Warning`, and check with `Get-LabLogLevel`.
5. Run the Day 18 coverage check and the Day 19 review script against the reference solution. What would you still need to add before it could be shared?
6. On your lab VM, for your own module (or the reference one):
    - Make it a module folder with a `.psm1`, a manifest at 1.0.0, and an `about_` topic.
    - Break it on purpose (for example, make the verification expect the wrong value) and prove the rollback works and writes the right event.
    - Run it in Constrained Language Mode. Fix what fails, or sign it.
    - Have a classmate review it with the Day 19 checklist.
    - Build a JEA endpoint that lets a test group run the Get- function, and the Set- function with `-Level` limited to `Warning` and `Information`.
    - Publish it to the lab file-share repository and install it on another lab machine.
7. Write a one-page note for your team: what the tool does, who can run it and how, the event IDs, and how to roll back by hand if the automatic rollback ever fails.

## Check yourself

1. Which requirements make the module safe to run on many servers, and which make it safe to hand to other people?

    ??? question "Answer"
        Running on many servers: `-WhatIf`, checks before acting, backup, verification, rollback, one row per server, never stopping the whole run. Handing to others: help and an about_ topic, review, signing or CLM-safe code, the JEA endpoint, versioning and the repository.

2. Why does the reference solution read the level back after changing it, instead of trusting that `Set-Content` worked?

    ??? question "Answer"
        Because "done" has to mean checked, not assumed. Reading the real state back is what proves the change, and it's what triggers the rollback if something went wrong.

3. Why does the second run of the same command report "No change needed"?

    ??? question "Answer"
        It checks the current value first and only changes servers that need it, so it's safe to run again (idempotent).

4. The reference module lets the help desk set the level to Debug through JEA. What would you think about before allowing that?

    ??? question "Answer"
        Debug logging can fill disks and record more detail than usual, possibly including sensitive data. Limit who can do it, to which values, and make sure there's a way (and a reminder) to set it back.
