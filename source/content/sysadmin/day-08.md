# Day 8: Services, processes and event logs

**Goal:** check services and processes on many servers at once, read event logs with filters, and know the event IDs that explain most outages.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### Services and processes on many servers

You met `Get-Service` and `Get-Process` in the Beginner course. On the job, the question is usually about several servers: "Is W3SVC running on every web server?" Two ways to ask:

```{.powershell .no-try}
Get-Service -Name W3SVC -ComputerName LAB-WEB01, LAB-WEB02 | Select-Object MachineName, Name, Status
Invoke-Command -ComputerName LAB-WEB01, LAB-WEB02 { Get-Service -Name W3SVC } | Select-Object PSComputerName, Name, Status
```

`-ComputerName` on `Get-Service` is quick but limited. `Invoke-Command` runs anything on each server and adds `PSComputerName`, so it works for every check in this course.

A service's **StartType** matters as much as its status: an Automatic service that's Stopped is a problem; a Manual one that's Stopped is usually normal.

### Event logs: where Windows explains itself

Most outages leave a trail in the **System** and **Application** logs. `Get-WinEvent` reads them, and `-FilterHashtable` makes the server do the filtering, which is much faster than piping everything through `Where-Object`:

```{.powershell .no-try}
Get-WinEvent -FilterHashtable @{ LogName = 'System'; Id = 7031, 7034; StartTime = (Get-Date).AddDays(-1) }
Get-WinEvent -FilterHashtable @{ LogName = 'Application'; ProviderName = 'LabAgent' } -MaxEvents 5
Get-WinEvent -FilterHashtable @{ LogName = 'System'; Level = 1, 2 } -MaxEvents 20     # critical and errors
```

Keys you'll use: `LogName`, `Id`, `ProviderName`, `Level` (1 critical, 2 error, 3 warning, 4 information), `StartTime` and `EndTime`. Add `-ComputerName` to read another server's log.

### Event IDs worth knowing

| ID | Log | Means |
| --- | --- | --- |
| 7031, 7034 | System | A service stopped unexpectedly (7031 also says what recovery will do) |
| 7000, 7023, 7024 | System | A service failed to start, or stopped with an error |
| 7036 | System | A service changed state (started or stopped): normal, but useful in a timeline |
| 6005, 6006 | System | The event log service started or stopped: boot and clean shutdown |
| 6008 | System | The previous shutdown was unexpected (a crash or power loss) |
| 1074 | System | Someone or something asked for a restart, and why |
| 1000 | Application | An application crashed (names the program) |
| 4624, 4625 | Security | A logon succeeded or failed (reading Security needs Run as administrator) |
| 5002, 5011 | System | IIS: an app pool was disabled after failures, or its process died |

The **Service Control Manager** event tells you *that* a service stopped. The application's own events, usually in the Application log under its own name, tell you *why*. Read both.

### A method that works

1. **What does monitoring or the user say, and since when?**
2. **What state is the thing in now?** `Get-Service`, `Get-Process`.
3. **What do the logs say around that time?** System first, then Application, filtered by time and provider.
4. **What changed just before?** Day 6's timeline.
5. **Fix, then check again**, and note the event IDs and text in the ticket.

!!! abstract "Ticket it"
    Paste the event ID, source, time and message text of the events that explain the problem, as text in a code block. "Event 7031 from Service Control Manager at 10:15: The Lab Monitoring Agent service terminated unexpectedly" is searchable; "the service crashed" isn't.

!!! success "Name it"
    Event logs are per server. Say which server each event came from, and check the same log on the other servers in the group: one server with the problem and one without tells you a lot.

!!! warning "Security"
    Failed logons (4625) in bursts, new services you didn't install, and logs that were cleared (event 1102 in Security) are security events, not just noise. Report them the way your security team asks, before you troubleshoot further.

## Try it

Monitoring says the Lab Monitoring Agent on LAB-WEB01 keeps dropping out (ticket #101). What state is it in, and is it set to start automatically?

```powershell
Get-Service -Name LabAgent | Select-Object -Property Name, Status, StartType
```

Is it running on the other servers?

```powershell
Invoke-Command -ComputerName LAB-WEB01, LAB-WEB02, LAB-SQL01 { Get-Service -Name LabAgent } |
    Select-Object -Property PSComputerName, Name, Status
```

What did Windows record? Service crashes first, then the agent's own messages:

```powershell
Get-WinEvent -FilterHashtable @{ LogName = 'System'; Id = 7031, 7034, 7000, 7024 } -MaxEvents 5 |
    Format-List -Property TimeCreated, Id, ProviderName, Message
Get-WinEvent -FilterHashtable @{ LogName = 'Application'; ProviderName = 'LabAgent' } |
    Format-List -Property TimeCreated, Id, Message
```

The agent's own events say what's wrong. Check its folder:

```powershell
Get-ChildItem -Path C:\ProgramData\LabAgent
Get-Content -Path C:\ProgramData\LabAgent\README.txt
```

## Example script

```powershell
<#
    Sysadmin Day 8 example: why does this service keep stopping?

    For each server: the service's state, then its crash events from the
    System log and the latest error events from the Application log in the
    last day, one row each, so the ticket gets the event IDs and text.
#>
param(
    [Parameter(Mandatory)]
    [string]$ServiceName,

    # The source name the program uses in the Application log, if different.
    [string]$ProviderName = $ServiceName,

    [string[]]$ComputerName = @('LAB-WEB01'),

    [int]$Hours = 24
)

$since = (Get-Date).AddHours(-$Hours)

foreach ($server in $ComputerName) {
    $svc = Get-Service -Name $ServiceName -ComputerName $server -ErrorAction SilentlyContinue
    [pscustomobject]@{ Server = $server; Time = Get-Date; Source = 'Service'; Id = ''; Message = "State: $($svc.Status), start type: $($svc.StartType)" }

    # Crashes and failed starts recorded by the Service Control Manager.
    Get-WinEvent -ComputerName $server -ErrorAction SilentlyContinue -FilterHashtable @{
        LogName = 'System'; Id = 7031, 7034, 7000, 7023, 7024; StartTime = $since
    } | ForEach-Object {
        [pscustomobject]@{ Server = $server; Time = $_.TimeCreated; Source = $_.ProviderName; Id = $_.Id; Message = $_.Message }
    }

    # The program's own errors usually say why.
    Get-WinEvent -ComputerName $server -ErrorAction SilentlyContinue -FilterHashtable @{
        LogName = 'Application'; ProviderName = $ProviderName; Level = 2; StartTime = $since
    } | ForEach-Object {
        [pscustomobject]@{ Server = $server; Time = $_.TimeCreated; Source = $_.ProviderName; Id = $_.Id; Message = $_.Message }
    }
}
```

!!! example "Three ways"
    Reading why a service stopped:

    - **Click:** Services console (status, start type, Recovery tab) and Event Viewer with a filter on the System log for 7031 and the program's own source.
    - **Command:** `Get-Service` and `Get-WinEvent -FilterHashtable`, as in **Try it**.
    - **At scale:** a script like the example across every server in the group, so you see at once whether it's one server or all of them.

!!! info "Automate it"
    The same filtered query, run every morning across the server list and saved to a dated file, catches a service that crashes and recovers overnight before anyone notices it's flaky.

## Lab

1. Run the first two **Try it** blocks. On which servers is LabAgent running, and where isn't it?
2. Run the event log block. Which event IDs did you find, and what does the agent's own event say is missing?
3. Look in `C:\ProgramData\LabAgent`. What's there, and what does the README say?
4. Fix it: restore the config from the last good copy, start the service, and check it stays running:

    ```powershell
    Copy-Item -Path C:\ProgramData\LabAgent\agent.config.bak -Destination C:\ProgramData\LabAgent\agent.config
    Start-Service -Name LabAgent
    Get-Service -Name LabAgent
    ```

5. Run the example script (`C:\Lab\Scripts\day-08-Get-ServiceCrash.ps1 -ServiceName LabAgent`) and read the rows it gives.
6. Write the note for ticket #101: the event IDs and text, the cause (what removed the config), the fix and the check, with the server name.

## Check yourself

1. Why is a Stopped service with StartType Automatic a problem, when a Stopped Manual one usually isn't?

    ??? question "Answer"
        Automatic means it's supposed to run all the time. Manual services start only when needed, so Stopped is often normal.

2. Why use `-FilterHashtable` instead of `Get-WinEvent | Where-Object`?

    ??? question "Answer"
        The server filters the log before sending anything back, which is much faster, especially on big logs or remote servers.

3. Event 7031 says a service stopped. Where do you look for why?

    ??? question "Answer"
        The program's own events, usually in the Application log under its own source name, around the same time.

4. What does event 6008 mean?

    ??? question "Answer"
        The previous shutdown was unexpected: a crash, power loss or hard reset, not a clean restart.
