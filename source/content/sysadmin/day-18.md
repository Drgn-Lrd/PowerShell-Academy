# Day 18: SolarWinds: from alert to fix

**Goal:** work an alert from start to finish: read it, check its history, search past tickets, open a ticket, investigate, fix with notes, check the alert clears, and close with proof.

**Time:** about 15 minutes reading, 35 minutes lab.

## Read

### What you do in SolarWinds (and what you don't)

In this course SolarWinds is a **monitoring** tool: it watches servers and services and tells you when something is wrong. You read dashboards, acknowledge alerts and look at a node's history. You don't change SolarWinds itself: adding nodes, editing alert rules or thresholds is for its administrators.

- **Dashboards and the node list** show what's up, down or warning, by color and status.
- **An alert** says what crossed a threshold, on which node, and when. "Volume C:\ on LAB-WEB02 over 90% used."
- **Acknowledging** an alert tells everyone you're on it, so two people don't work the same problem. Add a note with the ticket number.
- **A node's details page** shows its history: when the problem started, whether it's happened before, what else changed at the same time (CPU, memory, other volumes).

### The loop

1. **Read the alert.** What, where, since when. Copy the alert text into the ticket.
2. **Acknowledge it** with your name and the ticket number.
3. **Search first** (Day 5): past tickets for the same server and symptom. A closed ticket may already have the fix.
4. **Open the ticket** with the exact server name and the alert text.
5. **Investigate** with the toolbox (Days 1 and 8): is the server up, what's the state now, what do the logs say?
6. **Change, with notes** at each step (Day 2), and `-WhatIf` before anything that deletes.
7. **Verify** on the server *and* in SolarWinds: the alert clears when the next poll sees the fix, usually within a few minutes.
8. **Close** with cause, fix and proof (Day 6), and a prevention step if the same thing could happen again.

The alert clearing is the proof the monitoring sees what you see. If it doesn't clear, the fix didn't work, or you fixed a different thing.

### A disk alert, step by step

A full disk is the most common alert there is. The questions are always the same:

```{.powershell .no-try}
Invoke-Command -ComputerName LAB-WEB02 { Get-PSDrive C }                         # how full, now?
Invoke-Command -ComputerName LAB-WEB02 {
    Get-ChildItem C:\inetpub\logs\LogFiles -Recurse -File |
        Measure-Object -Property Length -Sum                                       # is it the IIS logs?
}
```

Find what grew, check the retention rule (what may be deleted, and after how long), preview the cleanup with `-WhatIf`, then run it. And ask why it grew: a missing cleanup task is a process gap worth a prevention step.

!!! abstract "Ticket it"
    The alert text and time, the acknowledgement, the past tickets you found, each step with the server name, the before and after numbers (percent used), the time the alert cleared, and the prevention step.

!!! success "Name it"
    Alerts name one node. When you fix the cause, check the other servers in the group too: if LAB-WEB02 was missing its cleanup task, is LAB-WEB01's still there? Note each server by name.

!!! warning "Security"
    Don't silence or "unmanage" a node to make an alert go away; that's for planned maintenance, by the people who own SolarWinds. Before deleting files to free space, check what they are: deleting logs your security team needs, or that are under a retention rule, is its own incident.

## Try it

The alert, as it arrived by email:

```powershell
Get-Content -Path C:\Lab\Alerts\LAB-WEB02-disk.txt
```

Has this happened before? Search past tickets first:

```powershell
$headers = @{ 'X-Redmine-API-Key' = (Get-Secret -Name LabRedmineKey -AsPlainText) }
(Invoke-RestMethod -Uri 'http://lab-redmine/search.json?q=disk' -Headers $headers).results | Select-Object -Property id, title
(Invoke-RestMethod -Uri 'http://lab-redmine/issues/91.json?include=journals' -Headers $headers).issue.journals.notes
```

How full is it now, and is it the IIS logs again?

```powershell
Invoke-Command -ComputerName LAB-WEB02 -ScriptBlock {
    $d = Get-PSDrive -Name C
    "C: is $([math]::Round($d.Used / ($d.Used + $d.Free) * 100))% used, $([math]::Round($d.Free / 1GB, 1)) GB free"
    Get-ChildItem -Path C:\inetpub\logs\LogFiles -Recurse -File |
        Measure-Object -Property Length -Sum |
        Select-Object -Property Count, @{ Name = 'GB'; Expression = { [math]::Round($_.Sum / 1GB, 1) } }
}
```

How much is older than the 30-day retention rule? Preview the cleanup:

```powershell
Invoke-Command -ComputerName LAB-WEB02 -ScriptBlock {
    $old = Get-ChildItem -Path C:\inetpub\logs\LogFiles -Recurse -File | Where-Object LastWriteTime -lt (Get-Date).AddDays(-30)
    $old | Select-Object -First 3 | Remove-Item -WhatIf
    "$($old.Count) files, $([math]::Round(($old | Measure-Object -Property Length -Sum).Sum / 1GB, 1)) GB older than 30 days"
}
```

## Example script

```powershell
<#
    Sysadmin Day 18 example: disk check for an alert, before and after.

    For each server: percent used on C:, free GB, and the size of the IIS
    log folders and how much of that is older than the retention limit.
    Run it before the fix and after, and paste both into the ticket.
#>
param(
    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02'),

    [int]$RetentionDays = 30
)

Invoke-Command -ComputerName $ComputerName -ArgumentList $RetentionDays -ScriptBlock {
    param($Days)
    $drive = Get-PSDrive -Name C
    $logs = Get-ChildItem -Path C:\inetpub\logs\LogFiles -Recurse -File -ErrorAction SilentlyContinue
    $old = $logs | Where-Object LastWriteTime -lt (Get-Date).AddDays(-$Days)

    [pscustomobject]@{
        Server   = $env:COMPUTERNAME
        PctUsed  = [math]::Round($drive.Used / ($drive.Used + $drive.Free) * 100)
        LogsGB   = [math]::Round(($logs | Measure-Object -Property Length -Sum).Sum / 1GB, 1)
        OldLogGB = [math]::Round(($old | Measure-Object -Property Length -Sum).Sum / 1GB, 1)
    }
} | Select-Object -Property Server, PctUsed, LogsGB, OldLogGB
```

!!! example "Three ways"
    Working a disk alert:

    - **Click:** SolarWinds node page for the history, then File Explorer (or a tool like TreeSize) on the server to find what grew.
    - **Command:** `Get-PSDrive`, `Get-ChildItem | Measure-Object`, and a `-WhatIf` cleanup through `Invoke-Command`.
    - **At scale:** a check like the example on every server in the group, and a scheduled cleanup task on each so the alert doesn't come back.

!!! info "Automate it"
    The fix for a full disk takes minutes; the alert keeps coming back until a scheduled task does the cleanup on every server. The Beginner course's `Clear-OldIisLogs.ps1` and the Intermediate course's scheduled tasks lesson are exactly that prevention step.

## Lab

1. Read the alert. Which server, what threshold, and since when?
2. On your lab SolarWinds (or in your head, if you don't have one): acknowledge the alert with a note "Working it, ticket to follow", and look at the node's volume history.
3. Search past tickets. What did ticket #91 find, fix and follow up on?
4. Open a ticket through the API:

    ```powershell
    $body = @{ issue = @{ project_id = 'lab'; subject = 'LAB-WEB02: C: over 90% (SolarWinds volume alert)'; description = (Get-Content -Path C:\Lab\Alerts\LAB-WEB02-disk.txt -Raw) } } | ConvertTo-Json -Depth 4
    $new = Invoke-RestMethod -Uri 'http://lab-redmine/issues.json' -Method Post -Headers $headers -Body $body -ContentType 'application/json'
    $new.issue.id
    ```

5. Run the investigation blocks and the example script (`C:\Lab\Scripts\day-18-Get-DiskAlertCheck.ps1`). Save its output.
6. Clean up logs older than 30 days on LAB-WEB02 (preview first, then without `-WhatIf`), and run the example script again.
7. Post a note to your new ticket with the before and after numbers, then close it with `status_id = 5` and the cause, fix and prevention in the note.
8. On your lab SolarWinds: check the alert cleared after the next poll, and note the time in the ticket.

## Check yourself

1. Why acknowledge an alert?

    ??? question "Answer"
        So everyone knows someone is working it, and two people don't work the same problem. The note links it to the ticket.

2. Why search past tickets before investigating?

    ??? question "Answer"
        The same problem may have been fixed before, with the cause, the fix and a follow-up already written down.

3. What proves the fix worked, besides the server itself?

    ??? question "Answer"
        The alert clears in SolarWinds after its next poll. If it doesn't, the fix didn't work or fixed something else.

4. What isn't your job in SolarWinds in this course?

    ??? question "Answer"
        Administering it: adding or unmanaging nodes, changing alert rules or thresholds. You monitor and respond.
