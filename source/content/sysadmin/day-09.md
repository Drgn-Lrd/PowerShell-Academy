# Day 9: Patching and reboots

**Goal:** see the update state of every server by name, find the ones waiting for a reboot, and plan reboots so nothing is missed.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### Three questions for every patch cycle

1. **What's installed on each server?** The newest update and when it went in.
2. **Which servers are waiting for a reboot?** An update isn't finished until the server restarts.
3. **When did each server last restart?** A server that hasn't rebooted since the last patch day isn't fully patched, whatever the console says.

Answer them for every server on the list, by name. "Patching is done" means every name has a row that says so.

### What's installed: Get-HotFix

`Get-HotFix` lists the Windows updates installed (by KB number), with the date:

```{.powershell .no-try}
Get-HotFix | Sort-Object InstalledOn -Descending | Select-Object -First 5
Get-HotFix -ComputerName LAB-WEB01, LAB-WEB02, LAB-SQL01
Get-HotFix -Id KB5035857 -ComputerName LAB-SQL01      # is this one there?
```

It shows updates Windows records as hotfixes, which covers the monthly cumulative updates. Your patching tool (WSUS, SCCM or another) has the full picture and the approvals; `Get-HotFix` is a quick independent check on the server itself.

### Waiting for a reboot

Windows doesn't have one "reboot pending" switch. Three places in the registry are the usual signs:

| Key or value | Set by |
| --- | --- |
| `HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending` | Windows updates and features |
| `HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired` | Windows Update |
| `PendingFileRenameOperations` under `HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager` | Installers that replace files in use |

If any of them is there, the server needs a restart. `Test-Path` checks a key; `Get-ItemProperty` checks a value.

### When it last restarted

```{.powershell .no-try}
(Get-CimInstance -ClassName Win32_OperatingSystem).LastBootUpTime
```

Compare it with the date of the newest update: last boot *before* the update means the update is waiting.

### Planning reboots

- **One at a time in a group.** Two web servers behind a load balancer stay up if you restart one, check it, then the other.
- **Order matters.** Restart a SQL server when the apps that use it are quiet, and check the apps afterward.
- **Every name on the list.** Build the plan from the report: server, update state, pending reboot, window, who checks it.
- **Check after.** It answers, its services started, its sites and databases work, and the reboot-pending signs are gone.

`Restart-Computer -ComputerName LAB-WEB02 -WhatIf` shows what it would do. Real restarts follow your change process.

!!! abstract "Ticket it"
    Attach the per-server patch report from before and after the patch window: last update, installed on, last boot, reboot pending. The "after" report is the proof that every server is done.

!!! success "Name it"
    A patch ticket that says "web servers patched" can't be checked. A table with LAB-WEB01, LAB-WEB02 and LAB-SQL01 each marked can, and it shows the one that still needs a reboot.

!!! warning "Security"
    An update that's installed but waiting for a reboot doesn't protect the server yet. Treat "reboot pending" as "not patched" when you report, and don't leave it waiting for weeks.

## Try it

The newest updates on this server:

```powershell
Get-HotFix | Sort-Object -Property InstalledOn -Descending | Select-Object -First 3
```

The newest update on each lab server. Is one behind?

```powershell
Get-HotFix -ComputerName LAB-WEB01, LAB-WEB02, LAB-SQL01 |
    Group-Object -Property Source |
    ForEach-Object { $_.Group | Sort-Object -Property InstalledOn -Descending | Select-Object -First 1 } |
    Select-Object -Property Source, HotFixID, InstalledOn
```

Which servers are waiting for a reboot, and when did each last restart?

```powershell
Invoke-Command -ComputerName LAB-WEB01, LAB-WEB02, LAB-SQL01 -ScriptBlock {
    [pscustomobject]@{
        Server        = $env:COMPUTERNAME
        RebootPending = Test-Path -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending'
        LastBoot      = (Get-CimInstance -ClassName Win32_OperatingSystem).LastBootUpTime
    }
} | Select-Object -Property Server, RebootPending, LastBoot
```

See what a restart would do, without doing it:

```powershell
Restart-Computer -ComputerName LAB-WEB02 -WhatIf
```

## Example script

```powershell
<#
    Sysadmin Day 9 example: a patch status report, one row per server.

    For each server: the newest update and when it was installed, the last
    restart, and whether any of the three reboot-pending signs is set.
    Run it before and after the patch window and attach both CSV files.
#>
param(
    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02', 'LAB-SQL01'),

    [string]$OutFile = "C:\Lab\Notes\patch-status-$(Get-Date -Format 'yyyy-MM-dd_HHmm').csv"
)

$rows = foreach ($server in $ComputerName) {
    try {
        Invoke-Command -ComputerName $server -ErrorAction Stop -ScriptBlock {
            $newest = Get-HotFix | Sort-Object -Property InstalledOn -Descending | Select-Object -First 1
            $cv = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion'
            $pending = (Test-Path -Path "$cv\Component Based Servicing\RebootPending") -or
                       (Test-Path -Path "$cv\WindowsUpdate\Auto Update\RebootRequired")
            $boot = (Get-CimInstance -ClassName Win32_OperatingSystem).LastBootUpTime

            [pscustomobject]@{
                Server        = $env:COMPUTERNAME
                NewestUpdate  = $newest.HotFixID
                InstalledOn   = $newest.InstalledOn
                LastBoot      = $boot
                RebootPending = $pending -or ($boot -lt $newest.InstalledOn)
            }
        }
    }
    catch {
        [pscustomobject]@{ Server = $server; NewestUpdate = 'NOT REACHED'; InstalledOn = $null; LastBoot = $null; RebootPending = $null }
    }
}

$rows | Select-Object -Property Server, NewestUpdate, InstalledOn, LastBoot, RebootPending |
    Export-Csv -Path $OutFile -NoTypeInformation
$rows | Format-Table -Property Server, NewestUpdate, InstalledOn, LastBoot, RebootPending -AutoSize
Write-Output "Saved $OutFile"
```

!!! example "Three ways"
    Checking patch state:

    - **Click:** Settings > Windows Update on each server, or the patching tool's console.
    - **Command:** `Get-HotFix`, the reboot-pending keys and `LastBootUpTime` on one server.
    - **At scale:** the example script across the whole list, saved as a CSV for the ticket.

!!! info "Automate it"
    Run the report the morning after every patch window. Any row with RebootPending True, an old NewestUpdate or NOT REACHED is the next ticket, with the server named.

## Lab

1. Run the first two **Try it** blocks. Which server is behind on updates, and by which KB?
2. Run the third block. Which server is waiting for a reboot, and how can you tell from LastBoot alone?
3. Run the example script (`C:\Lab\Scripts\day-09-Get-PatchStatus.ps1`) and open the CSV it saved.
4. Write a reboot plan for the three lab servers: order, one at a time, and the check after each.
5. Preview a restart of the server that needs one with `-WhatIf`.
6. On your lab Redmine: open a patching issue with the before report attached and a checklist with one line per server.

## Check yourself

1. Why isn't an installed update enough?

    ??? question "Answer"
        Many updates replace files in use and only take effect after a restart. Until then the server isn't protected.

2. Name two places that show a reboot is pending.

    ??? question "Answer"
        The Component Based Servicing\RebootPending key, the WindowsUpdate\Auto Update\RebootRequired key, or the PendingFileRenameOperations value under Session Manager.

3. How can LastBootUpTime show a pending reboot on its own?

    ??? question "Answer"
        If the last boot is older than the newest update, the update went in after the last restart, so it's waiting for one.

4. Why restart web servers in a group one at a time?

    ??? question "Answer"
        The others keep serving while one restarts, and you can check each one before moving on.
