# Day 14: IIS configuration as code

**Goal:** describe a site's pools, sites and bindings in a data file, apply that file to every server with a script that only changes what differs, and use the same script to report drift.

**Time:** about 20 minutes reading, 35 minutes lab.

## Read

### Drift

Two servers behind a load balancer are meant to be the same. Then someone raises one pool's idle timeout during an incident, a vendor adds a default document by hand, a rebuild misses a setting. Each change made sense at the time; together they're **drift**, and drift is why "it only fails on LAB-WEB02". Day 2 compared files by eye and Day 13 compared two servers. Today the servers are compared with what they **should** be.

### The data file says what, the script says how

- A **data file** (`.psd1`) holds the desired settings: which servers, which pools with which settings, which sites with which paths, pools and bindings. It's plain data: strings, numbers, arrays and hashtables, with comments for the why.
- `Import-PowerShellDataFile` reads it **without running anything in it**, so a data file can't do harm the way a script can.
- An **apply script** reads the file and, on each server, compares every setting with what's there.

The file goes into source control, or at least a controlled share, and changes to it go through a ticket like any other change. Nobody changes a server by hand any more; they change the file and run the script.

### Idempotent

An **idempotent** script can run any number of times and ends in the same state. It checks before it changes, changes only what differs, and says what it did:

| Result | Means |
| --- | --- |
| `OK` | Already as the file says: nothing done |
| `CHANGED` | Was different: set to the file's value |
| `DRIFT` | Different, and the script was only reporting |
| `MISSING` | The pool or site doesn't exist |

Run it twice: the second run should say `OK` everywhere. If it doesn't, the script has a bug.

### The same script is your drift report

Run with `-ReportOnly` (or `-WhatIf`), the apply script changes nothing and lists every `DRIFT`. Schedule that weekly, or after any incident, and drift gets found by a report instead of by users.

A drift report only knows about what's **in the file**. A setting the file doesn't mention (a default document someone added by hand, say) can drift without anyone noticing. When an incident turns up a setting that matters, add it to the file.

### What about DSC?

PowerShell Desired State Configuration (DSC) does the same job with a framework around it, and there are DSC resources for IIS. It's worth knowing about, but it needs its own setup and skills. A data file and a plain script, like today's, gives you the same habits with the tools you already use, and moves to DSC easily later if your team chooses it.

!!! example "Three ways"
    Making two servers' app pools match:

    - **Click:** open each pool's **Advanced Settings** in IIS Manager on each server and compare by eye.
    - **Command:** `Get-ItemProperty` and `Set-ItemProperty` under `IIS:\AppPools` on one server.
    - **At scale:** one data file and today's example script, which applies it to every server the file names, or reports drift with `-ReportOnly`.

!!! abstract "Ticket it"
    For a configuration change: the data file and the lines that changed, the `-ReportOnly` output before, the apply output (what changed on which server), and a `-ReportOnly` run after showing `OK` everywhere.

!!! success "Name it"
    The data file names its servers. When a server is added or retired, the file changes in the same ticket, so the script's list and the real farm never disagree.

!!! info "Automate it"
    A weekly `-ReportOnly` run that posts any `DRIFT` lines turns "it's different on one server" from a mystery into a report you already have.

!!! warning "Security"
    Keep data files free of secrets (passwords, keys): they're read by people and stored in places scripts aren't. Pull secrets from the vault at run time instead. Review changes to the file as carefully as changes to a server, because the script will apply them everywhere.

## Try it

The data file, read as data:

```powershell
Get-Content -Path C:\Lab\IIS\LabApp.psd1
$config = Import-PowerShellDataFile -Path C:\Lab\IIS\LabApp.psd1
$config.Servers
$config.AppPools[0]
```

What each server has now, for the settings the file cares about:

```powershell
Invoke-Command -ComputerName $config.Servers -ScriptBlock {
    $p = Get-ItemProperty -Path IIS:\AppPools\LabAppPool
    [pscustomobject]@{ StartMode = $p.startMode; IdleTimeout = [string]$p.processModel.idleTimeout; RecycleTime = [string]$p.recycling.periodicRestart.time }
} | Format-Table -Property PSComputerName, StartMode, IdleTimeout, RecycleTime
```

An idempotent change for one setting, by hand: check first, change only if it differs.

```powershell
$want = 'AlwaysRunning'
$have = (Get-ItemProperty -Path IIS:\AppPools\LabAppPool).startMode
if ($have -ne $want) { Set-ItemProperty -Path IIS:\AppPools\LabAppPool -Name startMode -Value $want; "CHANGED: $have -> $want" } else { 'OK' }
if ((Get-ItemProperty -Path IIS:\AppPools\LabAppPool).startMode -ne $want) { 'CHANGED' } else { 'OK (second run changes nothing)' }
```

## Example script

```powershell
<#
    IIS Day 14 example: apply a data file of IIS settings to every server it names, or report drift.

    Reads the .psd1 file, then on each server compares each pool and site
    setting with the file. -ReportOnly (or -WhatIf) only reports: OK or DRIFT.
    Without it, the script changes only what differs and says CHANGED.
    Running it twice in a row changes nothing the second time.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [string]$Path = 'C:\Lab\IIS\LabApp.psd1',
    [switch]$ReportOnly
)

$config = Import-PowerShellDataFile -Path $Path
$apply = (-not $ReportOnly) -and $PSCmdlet.ShouldProcess(($config.Servers -join ', '), "Apply $(Split-Path -Path $Path -Leaf)")

foreach ($server in $config.Servers) {
    Invoke-Command -ComputerName $server -ArgumentList $config, $apply -ScriptBlock {
        param($Config, $Apply)
        function Test-Setting($Item, $Setting, $Want, $Have, [scriptblock]$Fix) {
            if ([string]$Want -eq [string]$Have) { $action = 'OK' }
            elseif ($Apply) { & $Fix; $action = 'CHANGED' }
            else { $action = 'DRIFT' }
            [pscustomobject]@{ Server = $env:COMPUTERNAME; Item = $Item; Setting = $Setting; Want = $Want; Have = $Have; Action = $action }
        }
        foreach ($pool in $Config.AppPools) {
            $path = "IIS:\AppPools\$($pool.Name)"
            if (-not (Test-Path -Path $path)) {
                if ($Apply) { New-WebAppPool -Name $pool.Name | Out-Null; $made = 'CREATED' } else { $made = 'MISSING' }
                [pscustomobject]@{ Server = $env:COMPUTERNAME; Item = "Pool $($pool.Name)"; Setting = 'Exists'; Want = 'Yes'; Have = 'No'; Action = $made }
                if (-not $Apply) { continue }
            }
            $p = Get-ItemProperty -Path $path
            Test-Setting "Pool $($pool.Name)" 'Runtime' $pool.ManagedRuntimeVersion $p.managedRuntimeVersion { Set-ItemProperty -Path $path -Name managedRuntimeVersion -Value $pool.ManagedRuntimeVersion }
            Test-Setting "Pool $($pool.Name)" 'StartMode' $pool.StartMode $p.startMode { Set-ItemProperty -Path $path -Name startMode -Value $pool.StartMode }
            Test-Setting "Pool $($pool.Name)" 'IdleTimeout' $pool.IdleTimeout $p.processModel.idleTimeout { Set-ItemProperty -Path $path -Name processModel.idleTimeout -Value $pool.IdleTimeout }
            Test-Setting "Pool $($pool.Name)" 'RecycleTime' $pool.RecycleTime $p.recycling.periodicRestart.time { Set-ItemProperty -Path $path -Name recycling.periodicRestart.time -Value $pool.RecycleTime }
        }
        foreach ($site in $Config.Sites) {
            $s = Get-Website -Name $site.Name
            if (-not $s) {
                [pscustomobject]@{ Server = $env:COMPUTERNAME; Item = "Site $($site.Name)"; Setting = 'Exists'; Want = 'Yes'; Have = 'No'; Action = 'MISSING (build it first)' }
                continue
            }
            Test-Setting "Site $($site.Name)" 'Path' $site.PhysicalPath $s.PhysicalPath { Set-ItemProperty -Path "IIS:\Sites\$($site.Name)" -Name physicalPath -Value $site.PhysicalPath }
            Test-Setting "Site $($site.Name)" 'Pool' $site.AppPool $s.ApplicationPool { Set-ItemProperty -Path "IIS:\Sites\$($site.Name)" -Name applicationPool -Value $site.AppPool }
            $http = [bool](Get-WebBinding -Name $site.Name -Protocol http -Port $site.HttpPort)
            Test-Setting "Site $($site.Name)" 'HttpBinding' "*:$($site.HttpPort):" $(if ($http) { "*:$($site.HttpPort):" } else { 'none' }) { New-WebBinding -Name $site.Name -Protocol http -Port $site.HttpPort }
        }
    }
}
```

## Lab

1. Read `C:\Lab\IIS\LabApp.psd1`. Which settings does it set, and for which servers?
2. Read the current pool settings on both servers. Which differ from the file?
3. Run the example script (`C:\Lab\Scripts\day-14-Set-IisConfig.ps1`) with `-ReportOnly`. How many `DRIFT` lines, on which servers?
4. Run it with `-WhatIf`. What does it say it would do?
5. Run it for real. Then run it again. What does the second run say, and why does that matter?
6. Someone "fixes" an incident on LAB-WEB02 by hand: `Invoke-Command -ComputerName LAB-WEB02 -ScriptBlock { Set-ItemProperty -Path IIS:\AppPools\LabAppPool -Name processModel.idleTimeout -Value 00:05:00 }`. Run the report. What does it show?
7. Put LAB-WEB02 back with the script (not by hand), and report again.
8. Compare the two servers' `applicationHost.config` files (Day 2). Find a difference the drift report didn't catch. Why didn't it? (Day 15 will meet it again.)
9. Write the ticket note: the file, the drift found, the apply output per server, the clean report after, and the uncovered setting to add to the file.

## Check yourself

1. Why read a .psd1 with Import-PowerShellDataFile instead of running it as a script?

    ??? question "Answer"
        Import-PowerShellDataFile only reads data and runs no commands, so a data file can't do harm.

2. What does idempotent mean, and how do you check a script is?

    ??? question "Answer"
        It can run any number of times and ends in the same state. Run it twice: the second run should change nothing (OK everywhere).

3. A setting drifted on one server but the drift report says OK. What's the likely reason?

    ??? question "Answer"
        The setting isn't in the data file, so the script never checks it. Add it to the file.

4. Why not keep app pool passwords in the data file?

    ??? question "Answer"
        Data files are read by people and kept in shared places. Secrets belong in the vault, fetched at run time.
