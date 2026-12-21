# Day 6: Cause and effect

**Goal:** record why a problem happened, not just that it's fixed: a short timeline, the cause, the effect, the fix and what stops it happening again.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### "Fixed on this server" isn't the end

A closing note that says "restarted the service, works now" fixes today. It doesn't help next week, when the same thing happens on a different server and nobody knows why it happened the first time. The cause is the part that saves the next person a morning.

A good closing note answers five questions:

1. **What changed?** Something almost always did: a patch, a config push, a certificate, a full disk, a password.
2. **What did it cause?** The chain from that change to what people noticed.
3. **What was the effect?** Who or what was affected, and for how long.
4. **What fixed it?** The exact change, on which servers by name.
5. **What stops it happening again?** A check, a monitor, a step added to a change ticket, a script.

### A simple timeline

Put what you know in time order, with the source of each line. Evidence from different places (a change ticket, a monitoring alert, an event log, a user report) often only makes sense side by side. Times also show you the gap between *when it started* and *when someone noticed*, which is the part monitoring can shorten.

| Time | Source | What |
| --- | --- | --- |
| 00:55 | Change ticket | Log level set to Debug |
| 06:15 | SolarWinds | Disk over 90% |
| 07:28 | User report | Reports page shows an error |
| 08:05 | Change ticket | Log level set back; logs moved |

Use the server's local time and say so, or use one time zone for every line. A timeline that mixes time zones points at the wrong cause.

### Five whys

Ask "why?" until you reach something you can change. Usually it takes three to five steps:

1. Why did the reports page fail? The app couldn't write its log file.
2. Why? The C: drive was full.
3. Why? Debug logging wrote about 600 MB an hour.
4. Why was Debug on? It was turned on to troubleshoot and never turned back off.
5. Why? The change ticket had no "set it back" step and no end time.

The fifth answer is the useful one: "add a revert step and an end time to troubleshooting changes" prevents the next one. "Clean up the disk" only fixes this one.

Stop when the answer is outside your control or isn't worth changing. And keep it about the process, not a person: "the change had no revert step" helps; "Sam forgot" doesn't.

### When is it worth it?

Not every ticket needs an analysis. Write one when:

- users or a service were affected, or it ran long;
- it has happened before (Day 5's search found an older ticket);
- the fix was a workaround and the cause is still there;
- the cause is a process gap someone else should know about.

For a one-off with an obvious cause, one line is enough: "Cause: the disk filled with old IIS logs. Fix: removed logs older than 30 days. Prevention: cleanup task created on LAB-WEB02."

!!! abstract "Ticket it"
    Put the cause-and-effect section in the closing note, or attach it as a file if it's long: timeline, cause, effect, fix (with server names), prevention. Link the change ticket that started it.

!!! success "Name it"
    Prevention steps need names too. "Add monitoring" isn't done until it says which monitor on which servers, by name, and a ticket shows it was added.

!!! warning "Security"
    A timeline can include who logged on, from where, and what they changed. Keep it to what the ticket needs, and if the cause might be a security event (an unexpected account, an unknown change), stop and report it the way your security team asks before you write it up anywhere public.

## Try it

A pretend incident: the reports page on LAB-WEB01 failed two mornings ago. Its evidence came from several places and arrived out of order. Sort it into a timeline:

```powershell
Import-Csv -Path C:\Lab\Incidents\INC-reports-down.csv |
    Sort-Object -Property Time |
    Format-Table -Property Time, Source, What -AutoSize
```

How long was it between the first sign (the alert) and the first user report? Between the change and the alert?

```powershell
$events = Import-Csv -Path C:\Lab\Incidents\INC-reports-down.csv | Sort-Object -Property Time
$change = [datetime]($events | Where-Object What -like '*Debug*')[0].Time
$alert  = [datetime]($events | Where-Object Source -eq 'SolarWinds')[0].Time
$user   = [datetime]($events | Where-Object Source -eq 'User report')[0].Time
"Change to alert: $([math]::Round(($alert - $change).TotalHours, 1)) hours"
"Alert to first user report: $(($user - $alert).TotalMinutes) minutes"
```

The same idea works on a real server: pull the events from the logs around a time, from more than one source, and sort them together:

```powershell
Get-WinEvent -FilterHashtable @{ LogName = 'System', 'Application'; StartTime = (Get-Date).AddHours(-4) } |
    Where-Object ProviderName -in 'Service Control Manager', 'LabAgent' |
    Sort-Object -Property TimeCreated |
    Select-Object -Property TimeCreated, ProviderName, Id, Message
```

## Example script

```powershell
<#
    Sysadmin Day 6 example: start a cause-and-effect note from evidence.

    Reads a timeline file (CSV with Time, Source, Server, What), sorts it,
    and writes a text file with the timeline plus the five headings a
    closing note needs. You fill in the headings; the script gets the
    order and the sources right.
#>
param(
    [Parameter(Mandatory)]
    [string]$TimelinePath,

    [string]$Ticket = 'TICKET',

    [string]$OutFolder = 'C:\Lab\Notes'
)

$rows = Import-Csv -Path $TimelinePath | Sort-Object -Property Time

# One line per event: time, source in brackets, what happened.
$timeline = foreach ($row in $rows) {
    '{0}  [{1}] {2}: {3}' -f $row.Time, $row.Source, $row.Server, $row.What
}

$servers = ($rows.Server | Sort-Object -Unique) -join ', '

$note = @"
Cause and effect for $Ticket
Servers: $servers

Timeline (server local time)
$($timeline -join "`r`n")

What changed:
What it caused:
Effect (who, what, how long):
Fix (exact change, servers by name):
Prevention (check, monitor or process step, with its ticket):
"@

$outFile = Join-Path -Path $OutFolder -ChildPath "$Ticket-cause-and-effect.txt"
Set-Content -Path $outFile -Value $note
Write-Output "Wrote $outFile"
Get-Content -Path $outFile
```

!!! example "Three ways"
    Building a timeline:

    - **Click:** Event Viewer with a custom view for the time window, the monitoring tool's history, and the tickets, read side by side.
    - **Command:** `Get-WinEvent -FilterHashtable` with a `StartTime`, more than one log, sorted by time.
    - **At scale:** a script that collects the same window of events from every server involved, by name, into one sorted file for the ticket, like the example.

!!! info "Automate it"
    The slow part of an analysis is gathering evidence from five places. A script that pulls the event logs, the monitoring export and the change tickets into one sorted file turns an hour of copying into a minute, and the sources are listed for you.

## Lab

1. Run the first **Try it** block. In your own words, what was the first thing that changed?
2. Run the second block. How long did the problem build before anyone noticed? Before a user noticed?
3. Write the five whys for this incident, ending at something a process could change.
4. Run the example script (`C:\Lab\Scripts\day-06-New-CauseReport.ps1 -TimelinePath C:\Lab\Incidents\INC-reports-down.csv -Ticket 77`), then fill in its five headings.
5. Write one prevention step that names the servers, the check and where it's recorded.
6. On your lab Redmine: attach your cause-and-effect file to an issue and link it to the change ticket that caused it.

## Check yourself

1. What are the five questions a closing note should answer?

    ??? question "Answer"
        What changed, what it caused, the effect, what fixed it (with server names), and what stops it happening again.

2. Why does a timeline need the source of each line?

    ??? question "Answer"
        So the reader can check it, and because evidence from different places (tickets, alerts, logs, users) only makes sense side by side. The source also tells you how much to trust a time.

3. When do you stop asking "why"?

    ??? question "Answer"
        When you reach something you can change, usually a process step, or when the answer is outside your control.

4. Why keep the analysis about the process, not a person?

    ??? question "Answer"
        A process gap can be fixed for everyone (a revert step, a check). Blaming a person fixes nothing and makes people hide problems next time.
