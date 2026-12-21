# Day 15: Remoting at scale

**Goal:** run one command on a whole list of servers at once, keep each result with its server name, and report every server that failed by its exact name.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### One call, many servers

Month 1 looped over servers one at a time. `Invoke-Command` can take the whole list, and it talks to them **in parallel**:

```powershell
$servers = Get-Content -Path C:\Lab\servers.txt
Invoke-Command -ComputerName $servers -ScriptBlock { (Get-Service -Name Spooler).Status } -ErrorAction SilentlyContinue
```

On a long list that's the difference between minutes and seconds: one server at a time waits for each answer, the list version asks them all together.

### Which result came from where

Every object that comes back from `Invoke-Command` carries a `PSComputerName` property, the server it came from. Always keep it:

```powershell
Invoke-Command -ComputerName $servers -ErrorAction SilentlyContinue -ScriptBlock {
    Get-Service -Name Spooler, W32Time
} | Select-Object -Property PSComputerName, Name, Status
```

Results come back in the order servers answer, not the order of your list, so sort by `PSComputerName` if you want them tidy.

### Throttling

By default `Invoke-Command` talks to **32** servers at a time. `-ThrottleLimit` changes that:

```powershell
Invoke-Command -ComputerName $servers -ThrottleLimit 8 -ScriptBlock { $env:COMPUTERNAME } -ErrorAction SilentlyContinue
```

Go lower when the work is heavy (big searches, lots of data coming back) or the network is slow; higher only when the work is tiny. If a change script touches a service, a low limit also means fewer servers mid-change at any moment.

### The servers that didn't answer

This is the part people skip, and the part that matters most. With a list, failures don't stop the run; they're non-terminating errors, one per server. Collect them with `-ErrorVariable`, and each one's `TargetObject` is the server name:

```powershell
Invoke-Command -ComputerName $servers -ScriptBlock { $env:COMPUTERNAME } -ErrorAction SilentlyContinue -ErrorVariable failed
$failed.Count
$failed | ForEach-Object { $_.TargetObject }
```

There's a second check that catches what errors miss: compare the list you asked with the list that answered. Anything on the first and not the second is a server you can't say anything about.

```powershell
$answered = Invoke-Command -ComputerName $servers -ScriptBlock { $env:COMPUTERNAME } -ErrorAction SilentlyContinue
$servers | Where-Object { $_ -notin $answered }
```

A report that lists only the servers that answered quietly hides the ones that didn't. Give every name on the list a row, with **Not reached** for the missing ones.

!!! warning "Security"
    One command to every server is powerful both ways: a mistake also reaches every server at once. For anything that changes something, run it with `-WhatIf` first, then on one server, then on a few, and only then on the list. Keep `-ThrottleLimit` low for changes, so a bad change can be stopped before it's everywhere.

!!! tip "Same command, different spelling"
    `icm` is `Invoke-Command`, and `-cn` is short for `-ComputerName`. You'll see `icm -cn (gc servers.txt) { ... }` in one-liners. In scripts, write it out.

## Try it

```powershell
$servers = Get-Content -Path C:\Lab\servers.txt
Invoke-Command -ComputerName $servers -ErrorAction SilentlyContinue -ScriptBlock {
    Get-Service -Name Spooler, W32Time
} | Select-Object -Property PSComputerName, Name, Status
```

```powershell
$servers = Get-Content -Path C:\Lab\servers.txt
Invoke-Command -ComputerName $servers -ThrottleLimit 2 -ScriptBlock { $env:COMPUTERNAME } -ErrorAction SilentlyContinue -ErrorVariable failed
"Failed: $($failed.Count)"
$failed | ForEach-Object { $_.TargetObject }
```

```powershell
$servers  = Get-Content -Path C:\Lab\servers.txt
$answered = Invoke-Command -ComputerName $servers -ScriptBlock { $env:COMPUTERNAME } -ErrorAction SilentlyContinue
$servers | Where-Object { $_ -notin $answered }
```

## Example script

```powershell
<#
    Day 15 example: run the certificate check on every server at once,
    and give a pass or fail for every exact server name on the list.

    Pass: no certificate expired or inside -WarnDays.
    Fail: at least one is. Not reached: the server didn't answer.
#>
[CmdletBinding()]
param(
    [string]$ServerFile = 'C:\Lab\servers.txt',
    [ValidateRange(1, 365)][int]$WarnDays = 60,
    [ValidateRange(1, 64)][int]$ThrottleLimit = 16
)

$servers = Get-Content -Path $ServerFile | ForEach-Object { $_.Trim() } | Where-Object { $_ }

# The check that runs ON each server. $using: hands it our local $WarnDays.
$check = {
    $now = Get-Date
    foreach ($cert in Get-ChildItem -Path Cert:\LocalMachine\My) {
        [pscustomobject]@{
            Subject  = $cert.Subject
            DaysLeft = ($cert.NotAfter - $now).Days
            Problem  = ($cert.NotAfter - $now).Days -le $using:WarnDays
        }
    }
}

$all = Invoke-Command -ComputerName $servers -ScriptBlock $check -ThrottleLimit $ThrottleLimit `
    -ErrorAction SilentlyContinue -ErrorVariable failed

# One row per server on the list, in the list's order.
$report = foreach ($server in $servers) {
    $mine = $all | Where-Object PSComputerName -eq $server
    if (-not $mine -and ($failed.TargetObject -contains $server -or $server -notin $all.PSComputerName)) {
        [pscustomobject]@{ Server = $server; Result = 'Not reached'; Certs = 0; Problems = '' }
        continue
    }
    $bad = $mine | Where-Object Problem
    [pscustomobject]@{
        Server   = $server
        Result   = if ($bad) { 'Fail' } else { 'Pass' }
        Certs    = @($mine).Count
        Problems = ($bad | ForEach-Object { "$($_.Subject) ($($_.DaysLeft) days)" }) -join '; '
    }
}

$report | Format-Table -AutoSize
$report | Group-Object -Property Result | Select-Object -Property Name, Count
```

!!! note "More than one way"
    Running a check on a list of servers:

    - **`Invoke-Command -ComputerName $list`**: parallel, one call, results tagged with `PSComputerName`. The usual choice.
    - **A `foreach` loop with `Invoke-Command` per server**: slower, but you can handle each server's failure with `try`/`catch` (Day 6) and stop early.
    - **Sessions with `New-PSSession`**: connect once, run several commands over the same connection, then `Remove-PSSession`. Worth it when you run more than one thing on each server.

!!! info "Automate it"
    The output of this script is a pass or fail per exact server name, which is exactly what a scheduled report should send. Day 16 schedules it, and the capstone turns it into an HTML report.

## Lab

1. Run the first **Try it** block. Sort the results by `PSComputerName`. Which server is missing?
2. Run the `-ErrorVariable` block. What is `TargetObject` on the failure?
3. Run the "compare the lists" block. Why is this check worth having even when you collect errors?
4. Run the example script (`C:\Lab\Scripts\day-15-Invoke-CertCheck.ps1`). Which servers pass, which fail, and which weren't reached?
5. Run it with `-WarnDays 20`. Which result changed, and why?
6. On your lab VM: time `Invoke-Command` against your lab list with `Measure-Command`, then time a `foreach` loop doing the same thing.

## Check yourself

1. How do you know which server a result from `Invoke-Command` came from?

    ??? question "Answer"
        Every result carries a `PSComputerName` property with the server's name.

2. What does `-ThrottleLimit` control, and what's the default?

    ??? question "Answer"
        How many servers `Invoke-Command` talks to at the same time. The default is 32.

3. How do you get the names of the servers that failed?

    ??? question "Answer"
        Collect the errors with `-ErrorVariable`, then read each one's `TargetObject`. Or compare the list you asked with the `PSComputerName` values that came back.

4. Why should a report give a row to servers that didn't answer?

    ??? question "Answer"
        Otherwise a missing server looks the same as a healthy one: it just isn't there. "Not reached" makes the gap visible so someone checks it.
