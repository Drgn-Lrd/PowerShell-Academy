# Day 5: Credentialed scans

**Goal:** know why an uncredentialed scan misses most of what matters, check that each server is ready for a credentialed scan, and fix the setting that would make it fail.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### From outside, or from inside

An **uncredentialed** scan sees a server the way an attacker on the network would: which ports answer, what the services say about themselves, which TLS versions and ciphers they offer. That's useful, but it can't see installed updates, program versions, registry settings or local policies.

A **credentialed** scan logs in with an account and reads all of that. On Windows it connects over SMB, reads the registry and the file versions, and asks WMI. Most findings that matter (missing patches, old software, STIG settings) only show up in a credentialed scan. A server that was scanned without credentials isn't "clean"; it's unknown.

### What Windows needs

For a credentialed scan of a Windows server, in general:

- **An account with administrator rights** on the server, usually a domain account made for scanning and in the local Administrators group (often through a group policy). The account and its password are stored in Tenable.sc as a **credential**, by the ACAS team. You never put them in a script.
- **SMB (TCP 445) reachable** from the scanner, through any firewalls.
- **The administrative shares** (`C$`, `ADMIN$`) available.
- **The Remote Registry service** able to run. Many baselines set it to Manual or Disabled. A scan policy can be set to start it during the scan and stop it afterward, but it can't start a service that's **Disabled**.
- **WMI** reachable, for some checks.

Local accounts add another catch (User Account Control filters their admin rights over the network), which is one reason domain scan accounts are the norm.

Tenable's documentation has the full list for each Windows version. Your ACAS team will have its own version for your network.

### Check before you scan

The cheapest scan problem to fix is one you find before the scan. A readiness check for each server answers: does port 445 answer, can the admin share be reached, and is Remote Registry in a state the scan can use? Run it after a build, after a hardening change, and when a scan comes back uncredentialed (Day 6).

!!! example "Three ways"
    Checking Remote Registry on a server:

    - **Click:** Services (`services.msc`) on the server, or connected to it from your workstation: find **Remote Registry**, read its Status and Startup type.
    - **Command:** `Get-Service -Name RemoteRegistry -ComputerName LAB-WEB02 | Select-Object MachineName, Status, StartType`.
    - **At scale:** a readiness check like today's example script over every server in the inventory, before every scan window.

!!! abstract "Ticket it"
    A readiness fix is a change on a server: the server name, the setting before and after (Remote Registry Disabled, now Automatic and Running), who asked for it (the scan finding or the ACAS team), and the scan that confirmed it worked.

!!! success "Name it"
    One server with Remote Registry disabled is enough to leave a hole in the results. Check every server by name; don't assume a group policy reached all of them.

!!! warning "Security"
    The scan account is powerful: an admin on every server. It belongs to the ACAS team, its password is stored only in Tenable.sc, and nobody uses it to log in interactively. If your baseline disables Remote Registry on purpose, don't just turn it back on: agree the right setting with whoever owns the baseline (Manual, with the policy starting it during scans, is common).

## Try it

Does SMB answer on each lab server, and can you reach the admin share?

```powershell
$servers = 'LAB-WEB01', 'LAB-WEB02', 'LAB-SQL01'
foreach ($server in $servers) {
    [pscustomobject]@{
        Server     = $server
        Port445    = (Test-NetConnection -ComputerName $server -Port 445).TcpTestSucceeded
        AdminShare = Test-Path -Path "\\$server\C$"
    }
}
```

What state is Remote Registry in, on each one?

```powershell
Get-Service -Name RemoteRegistry -ComputerName LAB-WEB01, LAB-WEB02, LAB-SQL01 |
    Select-Object -Property MachineName, Status, StartType
```

LAB-WEB02's is disabled, so no scan can start it. Try starting it as it is:

```powershell
Invoke-Command -ComputerName LAB-WEB02 -ScriptBlock { Start-Service -Name RemoteRegistry }
```

What does the scan say about LAB-WEB02? These two plugins only appear when the scan couldn't read the registry:

```powershell
. C:\Lab\Scripts\day-02-AcasHelpers.ps1
Get-AcasVuln -Filter @{ pluginID = '26917,21745' } |
    Select-Object -Property dnsName, pluginID, pluginName
```

Set it to start automatically, and start it. Preview first:

```powershell
Set-Service -Name RemoteRegistry -StartupType Automatic -ComputerName LAB-WEB02 -WhatIf
Set-Service -Name RemoteRegistry -StartupType Automatic -Status Running -ComputerName LAB-WEB02
Get-Service -Name RemoteRegistry -ComputerName LAB-WEB02 | Select-Object -Property MachineName, Status, StartType
```

## Example script

```powershell
<#
    ACAS Day 5 example: is each server ready for a credentialed scan?

    For every server: does TCP 445 answer, can the C$ share be reached, and
    what state is Remote Registry in. READY means a credentialed scan should
    be able to log in and read the registry. Attach the output to the ticket.
#>
param(
    [string[]]$ComputerName = (Import-Csv -Path C:\Lab\ACAS\inventory.csv).Name
)

foreach ($server in $ComputerName) {
    $smb = (Test-NetConnection -ComputerName $server -Port 445).TcpTestSucceeded
    $share = Test-Path -Path "\\$server\C$"
    $rr = Get-Service -Name RemoteRegistry -ComputerName $server -ErrorAction SilentlyContinue

    # The scan can use Remote Registry if it's running, or if it's allowed to start it
    $rrOk = $rr -and ($rr.Status -eq 'Running')

    $problems = @()
    if (-not $smb) { $problems += 'port 445 closed' }
    if (-not $share) { $problems += 'C$ not reachable' }
    if (-not $rr) { $problems += 'Remote Registry not found' }
    elseif (-not $rrOk) { $problems += "Remote Registry $($rr.Status), $($rr.StartType)" }

    [pscustomobject]@{
        Server = $server
        Ready  = if ($problems) { 'NO' } else { 'READY' }
        Why    = $problems -join '; '
    }
}
```

## Lab

1. Check port 445 and the C$ share on each lab server.
2. Check Remote Registry on each lab server. Which one can't a scan use, and why?
3. Find the scan's evidence for the same problem: plugins 26917 and 21745. Which host has them?
4. Run the example script (`C:\Lab\Scripts\day-05-Test-ScanReadiness.ps1`) and save the output.
5. Try to start Remote Registry on LAB-WEB02 as it is. Read the error.
6. Fix it: preview, then set Remote Registry on LAB-WEB02 to Automatic and start it.
7. Run the example script again. Every server should be READY.
8. Write the ticket note: the server, the setting before and after, the readiness check before and after, and that tomorrow's lesson confirms it with a scan.

## Check yourself

1. Name three things an uncredentialed scan can't see.

    ??? question "Answer"
        Installed updates, program versions, and registry and local policy settings (STIG settings).

2. Why can't a scan policy fix a disabled Remote Registry service by itself?

    ??? question "Answer"
        A policy can start the service during the scan if it's set to Manual, but nothing can start a service whose startup type is Disabled.

3. Where should the scan account's password be kept?

    ??? question "Answer"
        Only in Tenable.sc, as a credential managed by the ACAS team. Never in a script, a ticket or a file.

4. What does READY in the example script check?

    ??? question "Answer"
        That TCP 445 answers, the C$ share can be reached, and Remote Registry is running.
