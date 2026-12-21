# Day 3: App pools: identity, recycling and health

**Goal:** read and set the app pool settings that decide how an app runs, recycles and fails, and tune a pool for an app that must always be ready.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### What an app pool is

An app pool is a group of one or more applications that share worker processes (`w3wp.exe`). Each pool runs separately, so a crash in one doesn't take down the others, and each has its own settings and its own identity.

### Identity

The **identity** is the account the worker process runs as, and so the account the app uses to read files, the registry and (with Windows authentication to a database) SQL Server.

- **ApplicationPoolIdentity** (the default): a virtual account named `IIS AppPool\<pool name>`, made for this one pool. Give it rights on the site's folder and nothing else.
- **A domain account** or a **gMSA** (group managed service account) when the app must reach other servers as itself, like a database on LAB-SQL01. A gMSA's password is managed by Active Directory; nobody types or stores it.
- **LocalSystem**: almost never. It's an administrator of the server.

### Recycling

Recycling starts a fresh worker process and lets the old one finish its requests. It clears memory leaks and stuck threads, but it also drops in-memory sessions and caches, and the next request waits while the app warms up. The settings, under `recycling.periodicRestart`:

- **time:** recycle every so often. The default is 1,740 minutes (29 hours), so it drifts through the day; `00:00:00` turns it off.
- **schedule:** recycle at fixed times, like 03:00, when nobody's using it. Usually better than a regular interval.
- **privateMemory** and **requests:** recycle when memory or the number of requests passes a limit.

### Idle time-out and start mode

- **processModel.idleTimeout** (default 20 minutes): stop the worker when nobody's used the app for that long. Saves memory on a busy server; makes the first user after a quiet spell wait.
- **startMode** `OnDemand` (default) starts the worker at the first request; `AlwaysRunning` starts it when IIS starts. Together with idle time-out off and **preload** on the application, the app is ready before anyone asks.

### Rapid-fail protection

If the worker crashes too many times in a short time (default: 5 crashes in 5 minutes), WAS **stops the pool** and logs event 5002. Every request then gets a 503 (Day 1). It's protecting the server from an app that's crash-looping; the fix is the crash, not turning the protection off. Find the cause (WAS events 5011, Application log errors), fix it, then start the pool.

!!! example "Three ways"
    Setting an app pool to always running, with a fixed nightly recycle:

    - **Click:** IIS Manager > Application Pools > the pool > **Advanced Settings**: Start Mode, Idle Time-out, Regular Time Interval, Specific Times.
    - **Command:** `Set-ItemProperty IIS:\AppPools\<pool>` with `startMode`, `processModel.idleTimeout`, `recycling.periodicRestart.time` and `.schedule`.
    - **At scale:** the same settings from one data file applied to the pool on every server in the farm (Day 14 of this course builds that), and a check that reports any server that differs.

!!! abstract "Ticket it"
    The pool name, each server by name, each setting with its value before and after, and why (for example "users report the first page of the day is slow"). Then the evidence it worked: the settings read back on each server.

!!! success "Name it"
    Load-balanced servers must have the same pool settings, or users get different behavior depending on which server answers. Read each server's settings by name and compare.

!!! info "Automate it"
    Clicking through Advanced Settings on several servers is where differences creep in. A script sets them the same everywhere, and a second one proves it.

!!! warning "Security"
    Never run a pool as LocalSystem or a domain admin to "fix" a permissions error: give the pool's identity the one right it needs. And don't turn off rapid-fail protection to stop a pool being disabled; that just lets a broken app crash forever.

## Try it

LabAppPool's main settings on this server:

```powershell
Get-ItemProperty -Path IIS:\AppPools\LabAppPool | Select-Object -Property name, state, startMode, autoStart, queueLength
(Get-ItemProperty -Path IIS:\AppPools\LabAppPool -Name processModel) | Select-Object -Property identityType, idleTimeout
Get-ItemProperty -Path IIS:\AppPools\LabAppPool -Name recycling.periodicRestart.time
Get-ItemProperty -Path IIS:\AppPools\LabAppPool -Name failure
```

Turn it into an always-ready pool: start with IIS, never idle out, and recycle at 3:00 AM instead of every 29 hours:

```powershell
Set-ItemProperty -Path IIS:\AppPools\LabAppPool -Name startMode -Value AlwaysRunning
Set-ItemProperty -Path IIS:\AppPools\LabAppPool -Name processModel.idleTimeout -Value '00:00:00'
Set-ItemProperty -Path IIS:\AppPools\LabAppPool -Name recycling.periodicRestart.time -Value '00:00:00'
Set-ItemProperty -Path IIS:\AppPools\LabAppPool -Name recycling.periodicRestart.schedule -Value @{ value = '03:00:00' }
```

Read it back:

```powershell
[pscustomobject]@{
    StartMode   = Get-ItemProperty -Path IIS:\AppPools\LabAppPool -Name startMode
    IdleTimeout = Get-ItemProperty -Path IIS:\AppPools\LabAppPool -Name processModel.idleTimeout
    Interval    = Get-ItemProperty -Path IIS:\AppPools\LabAppPool -Name recycling.periodicRestart.time
    Schedule    = (Get-ItemProperty -Path IIS:\AppPools\LabAppPool -Name recycling.periodicRestart.schedule).Collection.value -join ', '
}
```

LAB-WEB02's LabAppPool was stopped by rapid-fail protection (Day 1). What do its settings say?

```powershell
Invoke-Command -ComputerName LAB-WEB02 -ScriptBlock {
    Get-ItemProperty -Path IIS:\AppPools\LabAppPool -Name failure
    Get-WinEvent -FilterHashtable @{ LogName = 'Application'; ProviderName = 'LabApp' } -MaxEvents 2 | Select-Object -Property TimeCreated, Id, Message
}
```

## Example script

```powershell
<#
    IIS Day 3 example: compare an app pool's settings across servers.

    Reads the settings that matter most from the pool on every server, and
    marks any setting that isn't the same everywhere. Run it before and after
    a change, and attach the output to the ticket.
#>
param(
    [string]$PoolName = 'LabAppPool',

    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02')
)

$rows = Invoke-Command -ComputerName $ComputerName -ArgumentList $PoolName -ScriptBlock {
    param($Name)
    $path = "IIS:\AppPools\$Name"
    [pscustomobject]@{
        Server      = $env:COMPUTERNAME
        State       = (Get-ItemProperty -Path $path).state
        Identity    = (Get-ItemProperty -Path $path -Name processModel).identityType
        StartMode   = Get-ItemProperty -Path $path -Name startMode
        IdleTimeout = Get-ItemProperty -Path $path -Name processModel.idleTimeout
        Recycle     = Get-ItemProperty -Path $path -Name recycling.periodicRestart.time
        Schedule    = (Get-ItemProperty -Path $path -Name recycling.periodicRestart.schedule).Collection.value -join ','
    }
}

# Which settings differ between servers?
foreach ($setting in 'State', 'Identity', 'StartMode', 'IdleTimeout', 'Recycle', 'Schedule') {
    $values = $rows | ForEach-Object { "$($_.Server)=$($_.$setting)" }
    $distinct = @($rows.$setting | Sort-Object -Unique)
    [pscustomobject]@{
        Setting = $setting
        Same    = $distinct.Count -le 1
        Values  = $values -join '; '
    }
}
```

## Lab

1. Read LabAppPool's settings on LAB-WEB01: identity, start mode, idle time-out, recycle interval and rapid-fail settings.
2. Run the example script (`C:\Lab\Scripts\day-03-Compare-AppPool.ps1`). Which settings differ between the servers?
3. Set LAB-WEB01's LabAppPool to always running, with no idle time-out and a 3:00 AM recycle instead of the interval.
4. Make LAB-WEB02's match, through `Invoke-Command`.
5. Run the example script again. What's still different, and why? (Day 1.)
6. On LAB-WEB02: read the LabApp errors in the Application log. What's crashing the pool? (Don't fix it today; it's the Sysadmin course's Day 14 and 20.)
7. Write the ticket note for the tuning change: pool, servers, each setting before and after, and the reason.

## Check yourself

1. What account does ApplicationPoolIdentity run as?

    ??? question "Answer"
        A virtual account, IIS AppPool\<pool name>, made for that one pool.

2. Why is a fixed recycle time usually better than the default interval?

    ??? question "Answer"
        The 29-hour default drifts through the day and can recycle at a busy time. A fixed time, like 03:00, recycles when nobody's using the app.

3. What does rapid-fail protection do, and what's the right fix when it triggers?

    ??? question "Answer"
        It stops the pool after too many crashes in a short time (event 5002). The fix is to find and fix the crash, then start the pool, not to turn the protection off.

4. Which three settings make an app ready before the first request?

    ??? question "Answer"
        startMode AlwaysRunning, idle time-out off (00:00:00), and preload on the application.
