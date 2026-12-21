# Day 13: Performance

**Goal:** measure how long a script takes, find the slow part, and fix the four mistakes that make most PowerShell scripts slow.

**Time:** about 20 minutes reading, 40 minutes lab.

## Read

### Measure first

Guessing which part of a script is slow is usually wrong. `Measure-Command` runs a script block and tells you how long it took:

```powershell
Measure-Command { Get-ChildItem -Path C:\Lab -Recurse }
(Measure-Command { Get-ChildItem -Path C:\Lab -Recurse }).TotalMilliseconds
```

It throws the output away, so it's only for timing. Measure the whole script, then the parts, and only fix the part that takes the time. A script that runs once a night in two seconds doesn't need speeding up; one that takes forty minutes across every server does.

!!! info "About the times in the practice console"
    The practice console runs in your browser, so its own speed says nothing about real PowerShell. It adds pretend time for the slow operations in this lesson, roughly in proportion to what real Windows PowerShell 5.1 does, so the comparisons come out the right way round. For real numbers, time things on your lab VM.

### Mistake 1: `+=` on an array

An array in PowerShell can't grow. `$list += $item` builds a **new** array one bigger, copies every existing item into it, and throws the old one away. Fine for ten items; with thousands, the copying adds up fast, because item 5,000 copies 4,999 items.

Two faster ways:

```powershell
# Let foreach collect the output into the variable for you.
$results = foreach ($i in 1..5000) { $i * 2 }

# Or use a list that really can grow.
$list = [System.Collections.Generic.List[int]]::new()
foreach ($i in 1..5000) { $list.Add($i * 2) }
```

The first is the most PowerShell-like and the easiest to read. Use the list when you're adding from several places in a loop.

### Mistake 2: filtering late

Everything you fetch and then throw away still had to be fetched. **Filter where the data lives**:

| Slow | Fast |
| --- | --- |
| `Get-ChildItem -Recurse \| Where-Object Extension -eq '.log'` | `Get-ChildItem -Recurse -Filter *.log` |
| `Get-CimInstance Win32_Service \| Where-Object State -eq 'Stopped'` | `Get-CimInstance Win32_Service -Filter "State = 'Stopped'"` |
| `Get-WinEvent -LogName System \| Where-Object Id -eq 7036` | `Get-WinEvent -FilterHashtable @{ LogName = 'System'; Id = 7036 }` |
| `Get-ADUser -Filter * \| Where-Object Department -eq 'IT'` | `Get-ADUser -Filter "Department -eq 'IT'"` |

The difference is small on one folder and huge on a file share, an event log with a million entries, or a remote server.

### Mistake 3: the pipeline in a hot loop

The pipeline is convenient, but each object passing through `ForEach-Object` or `Where-Object` costs a little. For a few hundred objects, it doesn't matter. Inside a loop that runs a hundred thousand times, use the statement versions:

```powershell
(Measure-Command { $a = 1..20000 | ForEach-Object { $_ * 2 } }).TotalMilliseconds
(Measure-Command { $a = foreach ($i in 1..20000) { $i * 2 } }).TotalMilliseconds
```

`foreach ($x in $list)` and `if` do the same work as `ForEach-Object` and `Where-Object` without the per-object overhead. The .NET methods are faster still (`$list.Where({ ... })`, `[System.IO.File]::ReadAllLines()`), but remember Day 7: they fail under Constrained Language Mode.

### Mistake 4: waiting on the network one server at a time

Each connection to a server costs time before anything happens. Things that make it worse:

- **A new connection for every query.** Use CIM sessions or a PowerShell session and reuse it (Day 12).
- **`Test-Connection` with its default of 4 pings**, a second apart. `-Count 1` is enough to see if a server is up.
- **Unreachable servers**: each one can take seconds to time out. Check reachability once, up front.
- **One server at a time** when they could be asked at once. `Invoke-Command -ComputerName $servers` talks to them all at the same time. Day 14 goes further.

!!! warning "Security"
    Don't speed a script up by removing its checks: the pre-flight tests, `-WhatIf`, verification afterwards, or logging. A script that finishes in half the time but can't prove what it did is a worse script. Speed up the slow fetching, not the safety.

!!! tip "Same command, different spelling"
    You'll see timing written as `Measure-Command { ... }`, `(Measure-Command { ... }).TotalSeconds`, or with a stopwatch: `$sw = [System.Diagnostics.Stopwatch]::StartNew()` ... `$sw.Elapsed`. The stopwatch is handy for timing several parts of one running script; `Measure-Command` for comparing two ways of doing one thing.

## Try it

The `+=` problem, measured:

```powershell
(Measure-Command { $a = @(); foreach ($i in 1..5000) { $a += $i } }).TotalMilliseconds
(Measure-Command { $a = foreach ($i in 1..5000) { $i } }).TotalMilliseconds
(Measure-Command { $l = [System.Collections.Generic.List[int]]::new(); foreach ($i in 1..5000) { $l.Add($i) } }).TotalMilliseconds
```

The pipeline versus the `foreach` statement:

```powershell
(Measure-Command { $a = 1..20000 | ForEach-Object { $_ * 2 } }).TotalMilliseconds
(Measure-Command { $a = foreach ($i in 1..20000) { $i * 2 } }).TotalMilliseconds
```

Remote calls one server at a time, then all at once:

```powershell
$servers = 'LAB-WEB01', 'LAB-WEB02', 'LAB-SQL01'
(Measure-Command { foreach ($s in $servers) { Invoke-Command -ComputerName $s -ScriptBlock { Get-Service -Name WinRM } } }).TotalMilliseconds
(Measure-Command { Invoke-Command -ComputerName $servers -ScriptBlock { Get-Service -Name WinRM } }).TotalMilliseconds
```

How much do default pings and an unreachable server cost?

```powershell
(Measure-Command { Test-Connection -ComputerName LAB-WEB01 -Quiet }).TotalMilliseconds
(Measure-Command { Test-Connection -ComputerName LAB-WEB01 -Count 1 -Quiet }).TotalMilliseconds
(Measure-Command { Test-Connection -ComputerName LAB-FAKE99 -Count 1 -Quiet }).TotalMilliseconds
```

Now look at a slow script and time it:

```powershell
Get-Content -Path C:\Lab\Scripts\Get-SlowReport.ps1
(Measure-Command { C:\Lab\Scripts\Get-SlowReport.ps1 }).TotalSeconds
```

## Example script

```powershell
<#
.SYNOPSIS
    The same morning report as Get-SlowReport.ps1, rewritten to be fast:
    one ping each, one set of CIM sessions, filtering at the source, and no
    += on arrays.

.EXAMPLE
    Measure-Command { .\day-13-Get-FastReport.ps1 }
#>
[CmdletBinding()]
param(
    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02', 'LAB-SQL01'),
    [string]$LogPath = 'C:\Lab\WebLogs\iis'
)

# One ping each, up front.
$up = foreach ($name in $ComputerName) {
    if (Test-Connection -ComputerName $name -Count 1 -Quiet) { $name } else { Write-Warning "$name didn't answer a ping." }
}

# One CIM session per server, reused for every query, and filters that run on the server.
$sessions = New-CimSession -ComputerName $up
try {
    $os      = Get-CimInstance -CimSession $sessions -ClassName Win32_OperatingSystem
    $stopped = Get-CimInstance -CimSession $sessions -Query "SELECT Name FROM Win32_Service WHERE StartMode = 'Auto' AND State <> 'Running'"
    $disks   = Get-CimInstance -CimSession $sessions -ClassName Win32_LogicalDisk -Filter 'DriveType = 3'

    # foreach collects the objects: no += needed.
    $report = foreach ($name in $up) {
        [pscustomobject]@{
            Server      = $name
            LastBoot    = ($os | Where-Object PSComputerName -eq $name).LastBootUpTime
            StoppedAuto = (($stopped | Where-Object PSComputerName -eq $name).Name) -join ', '
            Disks       = (($disks | Where-Object PSComputerName -eq $name).DeviceID) -join ', '
        }
    }
} finally {
    $sessions | Remove-CimSession
}

# Select-String reads and filters the files in one go.
$errors = Select-String -Path (Join-Path -Path $LogPath -ChildPath '*.log') -Pattern ' 500 \d+ \d+ \d+$'

$report
"Server errors in the logs: $(@($errors).Count)"
```

!!! note "More than one way"
    Two genuinely different ways to collect results in a loop without `+=`:

    - **Assign the loop's output**: `$results = foreach (...) { ... }`. PowerShell collects everything the loop outputs. Short, clear, and the usual choice.
    - **A generic list**: `$list = [System.Collections.Generic.List[object]]::new()` and `$list.Add(...)`. Useful when items are added from several places, or conditionally deep inside nested code.

!!! info "Automate it"
    A report that takes ten minutes gets run less often and checked less carefully. Measure your scheduled scripts once a quarter: the server list grows, and a script that was fine with ten servers may not be with fifty.

## Lab

1. Run the first three **Try it** blocks. How many times faster is collecting with `foreach` than `+=`?
2. Run the remote-call block. Why is one `Invoke-Command` with three names faster than three calls?
3. Run the ping block. How long does the default `Test-Connection` take, compared with `-Count 1`? And an unreachable server?
4. Read `Get-SlowReport.ps1` and time it. List every slow pattern from **Read** you can find in it.
5. Run the example script and time it (`Measure-Command { C:\Lab\Scripts\day-13-Get-FastReport.ps1 }`). Do both scripts give the same report?
6. Add LAB-FAKE99 to the example script's `-ComputerName` list and time it again. What does the unreachable server cost now, and why only once?
7. On your lab VM: time one of your own scheduled scripts, find its slowest part with `Measure-Command` on pieces, and fix it.

## Check yourself

1. Why is `$results += $item` slow for large arrays?

    ??? question "Answer"
        Arrays can't grow, so each `+=` builds a new array and copies every existing item into it.

2. What's faster than `Get-ChildItem -Recurse | Where-Object Extension -eq '.log'`, and why?

    ??? question "Answer"
        `Get-ChildItem -Recurse -Filter *.log`. The file system does the filtering, so PowerShell never builds objects for the files you don't want.

3. When does the speed of `ForEach-Object` matter?

    ??? question "Answer"
        Only for large numbers of objects, like a loop that runs tens of thousands of times. For a few hundred objects, the difference is too small to notice.

4. What's the first thing to do before trying to make a script faster?

    ??? question "Answer"
        Measure it, then measure its parts, so you fix the part that actually takes the time.
