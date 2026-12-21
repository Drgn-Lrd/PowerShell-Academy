# Day 12: CIM and WMI in depth

**Goal:** find the CIM class that holds what you need, filter it at the server with WQL, query many servers over one set of CIM sessions, and call CIM methods safely.

**Time:** about 20 minutes reading, 30 minutes lab.

## Read

### CIM, WMI and why there are two names

**WMI** (Windows Management Instrumentation) is the database of facts Windows keeps about itself: disks, services, the operating system, hardware, installed updates. **CIM** is the open standard WMI is built on. In PowerShell:

- The **CIM cmdlets** (`Get-CimInstance`, `Invoke-CimMethod`, `New-CimSession`) are the current ones. They talk over WinRM, the same as PowerShell remoting.
- The old **WMI cmdlets** (`Get-WmiObject`) use DCOM, are gone from PowerShell 7, and you'll only meet them in old scripts.

The data is the same: `Win32_Service` is `Win32_Service` either way.

### Finding the class

Classes are named `Win32_Something`. `Get-CimClass` finds them by name, with wildcards, and shows their properties and methods:

```powershell
Get-CimClass -ClassName Win32_*Disk*
(Get-CimClass -ClassName Win32_Service).CimClassMethods.Name
```

The ones you'll use most:

| Class | Holds |
| --- | --- |
| `Win32_OperatingSystem` | version, last boot time, free memory |
| `Win32_ComputerSystem` | manufacturer, model, total memory, domain |
| `Win32_Processor` | CPU name, cores, logical processors |
| `Win32_LogicalDisk` | drives, size, free space (`DriveType = 3` is a local disk) |
| `Win32_Service` | services, including **start mode** and **the account each runs as**, which `Get-Service` doesn't show in 5.1 |
| `Win32_QuickFixEngineering` | installed updates |

### Filtering at the source with WQL

`-Filter` and `-Query` use **WQL**, a small SQL-like language. The filter runs **on the server**, so only matching objects come back over the network:

```powershell
Get-CimInstance -ClassName Win32_Service -Filter "StartMode = 'Auto' AND State <> 'Running'"
Get-CimInstance -Query "SELECT Name, StartName FROM Win32_Service WHERE StartName LIKE '%svc-%'"
```

WQL uses `=`, `<>`, `<`, `>`, `AND`, `OR`, and `LIKE` with `%` as the wildcard. Strings go in **single quotes** inside the double-quoted filter. Compare with `| Where-Object`, which fetches *every* service from every server and throws most away on your machine.

### CIM sessions

Each `Get-CimInstance -ComputerName` makes a new connection and closes it. For several queries against the same servers, open **CIM sessions** once and reuse them:

```{.powershell .no-try}
$servers = 'LAB-WEB01', 'LAB-WEB02', 'LAB-SQL01'
$sessions = New-CimSession -ComputerName $servers
Get-CimInstance -CimSession $sessions -ClassName Win32_OperatingSystem
Get-CimInstance -CimSession $sessions -ClassName Win32_LogicalDisk -Filter 'DriveType = 3'
$sessions | Remove-CimSession
```

Every result has `PSComputerName`, so you always know which server it came from. Remove the sessions when you're done.

For an old server where WinRM isn't set up, a session can use **DCOM** instead:

```{.powershell .no-try}
$dcom = New-CimSessionOption -Protocol Dcom
New-CimSession -ComputerName LAB-OLD01 -SessionOption $dcom
```

DCOM needs more firewall ports open and is harder to secure. Fixing WinRM on that server is the better long-term answer.

### Calling methods

Some classes have **methods** that do something: `Win32_Service` has `StartService` and `StopService`, `Win32_Process` has `Create`. Get the instance first, check it's the one you meant, then pipe it to `Invoke-CimMethod`:

```{.powershell .no-try}
Get-CimInstance -ClassName Win32_Service -Filter "Name = 'Spooler'" | Invoke-CimMethod -MethodName StopService
```

The result's `ReturnValue` is `0` for success. Anything else is an error code to look up for that method, and the cmdlet does **not** throw an error for it, so check it yourself.

!!! warning "Security"
    `Win32_Process.Create` runs a program on a remote server, and is a common way attackers move between machines. Defenders watch for it. Use `Invoke-Command` or a JEA endpoint (Day 8) for running things remotely, so it shows up as normal PowerShell remoting, and keep CIM for reading facts and for service methods.

!!! tip "Same command, different spelling"
    You'll see `Get-CimInstance -ClassName Win32_Service`, `Get-CimInstance Win32_Service` (positional), `gcim Win32_Service` (alias), and in old scripts `Get-WmiObject -Class Win32_Service` or `gwmi`. The first three are the same cmdlet. `Get-WmiObject` is the old DCOM one.

## Try it

Find classes and their methods:

```powershell
Get-CimClass -ClassName Win32_*Disk*
(Get-CimClass -ClassName Win32_Service).CimClassMethods.Name
```

Open sessions to three servers by name, and query all of them at once:

```powershell
$servers = 'LAB-WEB01', 'LAB-WEB02', 'LAB-SQL01'
$sessions = New-CimSession -ComputerName $servers
$sessions
Get-CimInstance -CimSession $sessions -ClassName Win32_OperatingSystem |
    Select-Object -Property PSComputerName, Caption, LastBootUpTime
```

Disks, with free space as a percentage:

```powershell
Get-CimInstance -CimSession $sessions -ClassName Win32_LogicalDisk -Filter 'DriveType = 3' |
    Select-Object -Property PSComputerName, DeviceID,
        @{ Name = 'SizeGB'; Expression = { [math]::Round($_.Size / 1GB, 1) } },
        @{ Name = 'FreePct'; Expression = { [math]::Round($_.FreeSpace / $_.Size * 100, 1) } }
```

Automatic services that aren't running, filtered on the servers with WQL:

```powershell
Get-CimInstance -CimSession $sessions -Query "SELECT Name, State, StartMode FROM Win32_Service WHERE StartMode = 'Auto' AND State <> 'Running'"
```

A server that doesn't exist, then clean up:

```powershell
New-CimSession -ComputerName LAB-FAKE99
Get-CimSession | Remove-CimSession
```

## Example script

```powershell
<#
.SYNOPSIS
    Collects hardware, disk and service details from each named server over
    one set of CIM sessions, one row per server.

.DESCRIPTION
    Servers that can't be reached get a row too, with the error, so the
    report always has one row for every name asked for.

.EXAMPLE
    .\day-12-Get-ServerInventory.ps1 -ComputerName LAB-WEB01, LAB-WEB02, LAB-SQL01, LAB-FAKE99
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [string[]]$ComputerName,

    [int]$LowDiskPct = 15
)

foreach ($name in $ComputerName) {
    try {
        $session = New-CimSession -ComputerName $name -ErrorAction Stop
    } catch {
        [pscustomobject]@{ Server = $name; Reached = $false; Error = $_.Exception.Message }
        continue
    }
    try {
        $os    = Get-CimInstance -CimSession $session -ClassName Win32_OperatingSystem
        $cs    = Get-CimInstance -CimSession $session -ClassName Win32_ComputerSystem
        $disks = Get-CimInstance -CimSession $session -ClassName Win32_LogicalDisk -Filter 'DriveType = 3'
        $down  = Get-CimInstance -CimSession $session -Query "SELECT Name FROM Win32_Service WHERE StartMode = 'Auto' AND State <> 'Running'"

        $low = foreach ($d in $disks) {
            $pct = [math]::Round($d.FreeSpace / $d.Size * 100, 1)
            if ($pct -lt $LowDiskPct) { "$($d.DeviceID) $pct%" }
        }
        [pscustomobject]@{
            Server       = $name
            Reached      = $true
            OS           = $os.Caption
            LastBoot     = $os.LastBootUpTime
            MemoryGB     = [math]::Round($cs.TotalPhysicalMemory / 1GB, 1)
            LowDisks     = $low -join ', '
            AutoNotRun   = ($down.Name | Sort-Object) -join ', '
            Error        = ''
        }
    } finally {
        Remove-CimSession -CimSession $session
    }
}
```

!!! note "More than one way"
    Two genuinely different ways to read facts from many servers:

    - **CIM sessions**, as here: structured objects straight from WMI, filtered on the server with WQL. Works even where you can't run scripts remotely.
    - **`Invoke-Command`** with a script block that runs `Get-Volume`, `Get-Service` and friends on each server: any command you like, run where the data is, but it needs PowerShell remoting and runs your code on every server.

!!! info "Automate it"
    Run the inventory every week for every server by name and keep the CSVs. "When did LAB-WEB02's disk start filling up?" then has an answer, and the row for an unreachable server is its own finding.

## Lab

1. Find the class that holds installed updates with `Get-CimClass`. What methods does `Win32_Service` have?
2. Open CIM sessions to LAB-WEB01, LAB-WEB02 and LAB-SQL01. Which server booted most recently?
3. Which server has a disk under 15% free?
4. Write a WQL query for services whose `StartName` contains `svc-`. Which accounts do they run as?
5. Do the same as step 4 with `Get-CimInstance -ClassName Win32_Service | Where-Object StartName -like '*svc-*'`. Same result? Which one sends less over the network, and why?
6. Run the example script with `-ComputerName LAB-WEB01, LAB-WEB02, LAB-SQL01, LAB-FAKE99`. Why is it useful that LAB-FAKE99 still gets a row?
7. On your lab VM: stop the Print Spooler through CIM (`Get-CimInstance ... | Invoke-CimMethod -MethodName StopService`), check `ReturnValue`, then start it again the same way.

## Check yourself

1. Why open CIM sessions instead of using `-ComputerName` on every `Get-CimInstance`?

    ??? question "Answer"
        Each `-ComputerName` call opens and closes its own connection. Sessions connect once and are reused for every query.

2. What's the difference between `-Filter "State <> 'Running'"` and `| Where-Object State -ne 'Running'`?

    ??? question "Answer"
        `-Filter` runs on the server, so only matching objects come back. `Where-Object` fetches everything and filters on your machine.

3. `Invoke-CimMethod` returns `ReturnValue : 2`. Did it fail?

    ??? question "Answer"
        Yes. Anything other than 0 is an error code, and the cmdlet doesn't raise an error for it, so the script must check.

4. Why prefer `Get-CimInstance` over `Get-WmiObject` in new scripts?

    ??? question "Answer"
        The CIM cmdlets are current, use WinRM, and work in PowerShell 7. `Get-WmiObject` uses DCOM and was removed from PowerShell 7.
