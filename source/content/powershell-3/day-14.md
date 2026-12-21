# Day 14: Parallel work

**Goal:** run the same check against many servers at the same time with background jobs and `Invoke-Command`, limit how many run at once, and collect every result and every error.

**Time:** about 20 minutes reading, 30 minutes lab.

## Read

### Why parallel

Day 13 showed that most of a multi-server script's time is spent **waiting**: for a connection, for a ping, for a remote command to answer. While one server is thinking, your script could be asking the next one. Doing them at the same time turns "the sum of every server's wait" into "about the slowest server's wait".

There are four ways to do it in Windows PowerShell 5.1, from easiest to hardest:

| Way | Good for | Cost |
| --- | --- | --- |
| **`Invoke-Command -ComputerName $list`** | running the same script block on many servers | needs PowerShell remoting; already parallel, 32 at a time by default |
| **Background jobs** (`Start-Job`) | any local work you want to run side by side | each job starts a whole new PowerShell process: slow to start, heavy on memory |
| **Runspaces** | many small tasks, fast | much more code, and easy to get wrong |
| **`ForEach-Object -Parallel`** | the same as runspaces, in one line | **PowerShell 7 only** |

Start with the first one. Reach for jobs when the work isn't a remote script block. Runspaces are for when you've measured and jobs are too slow.

### Invoke-Command is already parallel

`Invoke-Command -ComputerName LAB-WEB01, LAB-WEB02, LAB-SQL01` connects to all three at once and returns results as they arrive, each tagged with `PSComputerName`. `-ThrottleLimit` sets how many at a time (32 by default). Results can come back in any order, so sort them if order matters.

Errors from each server come back as normal errors, tagged with the server. Collect them with `-ErrorVariable`:

```{.powershell .no-try}
$ok = Invoke-Command -ComputerName $servers -ScriptBlock { Get-Service -Name WinRM } -ErrorAction SilentlyContinue -ErrorVariable failed
$failed | ForEach-Object { "$($_.TargetObject): $($_.Exception.Message)" }
```

### Background jobs

A **job** runs a script block in another PowerShell process while yours carries on:

```powershell
$job = Start-Job -ScriptBlock { Get-ChildItem -Path C:\Lab -Recurse -Filter *.log }
Get-Job
Wait-Job -Job $job | Receive-Job
```

The commands:

| Command | Does |
| --- | --- |
| `Start-Job -ScriptBlock { } -ArgumentList` | starts one |
| `Get-Job` | lists jobs and their `State`: Running, Completed, Failed |
| `Wait-Job` | waits until they finish (`-Timeout` to stop waiting after a number of seconds) |
| `Receive-Job` | gets their output and errors; once only, unless `-Keep` |
| `Remove-Job` | cleans up; jobs stay in your session until removed |

A job runs in a **separate process**, so it can't see your variables. Pass values in with `-ArgumentList` and a `param()` block, or with `$using:name`:

```powershell
$server = 'LAB-SQL01'
Start-Job -ScriptBlock { Test-Connection -ComputerName $using:server -Count 1 } | Wait-Job | Receive-Job
```

### Throttling

Starting a hundred jobs at once starts a hundred PowerShell processes, which can bring the machine you're on to its knees. Keep a limit: start jobs until there are, say, five running, then wait for one to finish before starting the next. The example script does exactly this.

### Runspaces and PowerShell 7

A **runspace** is a PowerShell engine inside your process, without starting a new one, so it's much faster to start than a job. Using them directly means building a runspace pool and managing handles yourself:

```{.powershell .no-try}
$pool = [runspacefactory]::CreateRunspacePool(1, 5)
$pool.Open()
$ps = [powershell]::Create().AddScript({ param($n) Test-Connection -ComputerName $n -Count 1 -Quiet }).AddArgument('LAB-WEB01')
$ps.RunspacePool = $pool
$handle = $ps.BeginInvoke()
$ps.EndInvoke($handle)
$ps.Dispose(); $pool.Close()
```

In PowerShell 7, `ForEach-Object -Parallel` does the same in one line:

```{.powershell .no-try}
$servers | ForEach-Object -Parallel { Test-Connection -ComputerName $_ -Count 1 -Quiet } -ThrottleLimit 5
```

If your servers have PowerShell 7 (see the PowerShell 7 course), that's the one to use for local parallel work.

### Parallel doesn't mean safe

Running a *change* on ten servers at once means a mistake happens on ten servers at once. For changes, the patterns from Month 3, Day 1 still apply: try one server, check it, then do the rest. Parallel is for checks and reports, or for changes you've already proven.

!!! warning "Security"
    Don't run changes in parallel against every server at once on the first run. Do one server, verify it, then the rest. And keep the per-server results: a parallel script that only says "done" can't tell you which server it failed on.

!!! tip "Same command, different spelling"
    You'll see jobs started as `Start-Job -ScriptBlock { ... }`, as `Invoke-Command -ComputerName $servers -ScriptBlock { ... } -AsJob` (one job with a child job per server), or as `Start-ThreadJob` from the ThreadJob module (runspaces behind the familiar job commands). They all end in `Wait-Job` and `Receive-Job`.

## Try it

Three servers, one at a time, timed:

```powershell
$servers = 'LAB-WEB01', 'LAB-WEB02', 'LAB-SQL01'
(Measure-Command {
    foreach ($s in $servers) { Invoke-Command -ComputerName $s -ScriptBlock { Get-Service -Name WinRM } }
}).TotalMilliseconds
```

The same three at once:

```powershell
(Measure-Command { Invoke-Command -ComputerName $servers -ScriptBlock { Get-Service -Name WinRM } }).TotalMilliseconds
Invoke-Command -ComputerName $servers -ScriptBlock { Get-Service -Name WinRM } | Sort-Object -Property PSComputerName
```

Collect the errors too, including a server that doesn't exist:

```powershell
$ok = Invoke-Command -ComputerName LAB-WEB01, LAB-FAKE99 -ScriptBlock { $env:COMPUTERNAME } -ErrorAction SilentlyContinue -ErrorVariable failed
$ok
$failed.Count
```

Background jobs:

```powershell
$jobs = foreach ($s in $servers) {
    Start-Job -Name "Ping-$s" -ScriptBlock { param($name) Test-Connection -ComputerName $name -Count 1 -Quiet } -ArgumentList $s
}
Get-Job
$jobs | Wait-Job | Receive-Job
Get-Job | Remove-Job
```

## Example script

```powershell
<#
.SYNOPSIS
    Runs a health check against each named server using background jobs,
    with no more than -Throttle jobs running at once, and returns one row
    per server including the ones that failed.

.EXAMPLE
    .\day-14-Invoke-ParallelCheck.ps1 -ComputerName LAB-WEB01, LAB-WEB02, LAB-SQL01, LAB-FAKE99 -Throttle 2
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [string[]]$ComputerName,

    [ValidateRange(1, 16)]
    [int]$Throttle = 4
)

$check = {
    param($name)
    $up = Test-Connection -ComputerName $name -Count 1 -Quiet
    $w3svc = if ($up) { (Get-Service -ComputerName $name -Name W3SVC -ErrorAction SilentlyContinue).Status } else { $null }
    [pscustomobject]@{ Server = $name; Ping = $up; W3SVC = "$w3svc" }
}

$jobs = foreach ($name in $ComputerName) {
    # Wait while the limit is reached.
    while (@(Get-Job -State Running).Count -ge $Throttle) {
        Start-Sleep -Milliseconds 200
    }
    Write-Verbose "Starting check for $name"
    Start-Job -Name "Check-$name" -ScriptBlock $check -ArgumentList $name
}

$jobs | Wait-Job | Out-Null
foreach ($job in $jobs) {
    $result = Receive-Job -Job $job -ErrorAction SilentlyContinue -ErrorVariable jobErrors
    if ($job.State -eq 'Failed' -or -not $result) {
        [pscustomobject]@{ Server = $job.Name -replace '^Check-', ''; Ping = $false; W3SVC = "Job failed: $jobErrors" }
    } else {
        $result | Select-Object -Property Server, Ping, W3SVC
    }
}
$jobs | Remove-Job
```

!!! note "More than one way"
    Two genuinely different ways to check many servers at once:

    - **`Invoke-Command -ComputerName $list`**: the work runs *on* each server, all at the same time. The simplest and fastest when remoting is allowed.
    - **Background jobs**, as in the example: the work runs on *your* machine, side by side. Use it when the check isn't a remote script block, like pinging or calling a web page on each server.

!!! info "Automate it"
    A health check that takes thirty seconds instead of five minutes can run every fifteen minutes. Keep the one-row-per-server output from Month 3, Day 4, so a parallel run still proves each server by name.

## Lab

1. Run the first two **Try it** blocks. How much faster is the parallel `Invoke-Command`?
2. Run the error block. What's in `$failed`, and which server does it name?
3. Run the jobs block. What `State` do the jobs have after `Wait-Job`? What happens if you run `Receive-Job` a second time on the same job?
4. Run the example script with `LAB-WEB01, LAB-WEB02, LAB-SQL01, LAB-FAKE99` and `-Throttle 2 -Verbose`. Time it with `Measure-Command`, then time it with `-Throttle 4`. Why is the difference small here, and when would it be large?
5. Write the same check with one `Invoke-Command -ComputerName` call instead of jobs. Which servers' rows are missing, and how would you add them back?
6. On your lab VM: time a check against your lab servers one at a time, with jobs and with `Invoke-Command`. If your VM has PowerShell 7, try `ForEach-Object -Parallel` too.

## Check yourself

1. Why does running checks in parallel save time?

    ??? question "Answer"
        Most of the time is spent waiting on each server. Running them at the same time means waiting for about the slowest one, instead of all of them added up.

2. A job can't see a variable from your script. How do you pass it in?

    ??? question "Answer"
        With `-ArgumentList` and a `param()` block in the script block, or with `$using:variable`.

3. Why throttle background jobs?

    ??? question "Answer"
        Each job starts a whole PowerShell process. Too many at once can exhaust the memory and CPU of the machine running them.

4. Why not run a new change on every server in parallel the first time?

    ??? question "Answer"
        A mistake would hit every server at once. Change one server, verify it, then do the rest.
