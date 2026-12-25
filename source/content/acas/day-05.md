# Day 5: Credentialed scans

**Goal:** know why an uncredentialed scan misses most of what matters, check that each server is ready for a credentialed scan, and get the setting that would make it fail fixed.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### From outside, or from inside

An **uncredentialed** scan sees a server the way an attacker on the network would: which ports answer, what the services say about themselves, which TLS versions and ciphers they offer. That's useful, but it can't see installed updates, program versions, registry settings or local policies.

A **credentialed** scan logs in with an account and reads all of that. On Windows it connects over SMB, reads the registry and the file versions, and asks WMI. Most findings that matter (missing patches, old software, STIG settings) only show up in a credentialed scan. A server that was scanned without credentials isn't "clean"; it's unknown.

### Credentials live in the console

The account and its password are stored in Tenable.sc as a **credential** (under **Scans > Credentials**), set up by the ACAS team. A scan picks the credential by name. You never see the password, and it never goes in a script, a ticket or a file.

### What a Windows server needs

For a credentialed scan of a Windows server, in general:

- **The scan account has administrator rights** on the server, usually a domain account made for scanning and in the local Administrators group (often through a group policy).
- **SMB (TCP 445) is reachable** from the scanner, through any firewalls.
- **The administrative shares** (`C$`, `ADMIN$`) are available.
- **The Remote Registry service can run.** Many baselines set it to Manual or Disabled. A scan policy can be set to start it during the scan and stop it afterward, but it can't start a service that's **Disabled**.
- **WMI** is reachable, for some checks.

Local accounts add another catch (User Account Control filters their admin rights over the network), which is one reason domain scan accounts are the norm. Tenable's documentation has the full list for each Windows version; your ACAS team will have its own version for your network.

### Check before you scan

The cheapest scan problem to fix is one you find before the scan. For each server: does port 445 answer, can the admin share be reached, and is Remote Registry in a state the scan can use? Check after a build, after a hardening change, and whenever a scan comes back uncredentialed (Day 6). In the console, the scan itself tells you when it couldn't read the registry: plugins **26917** and **21745** appear for that host.

In the lab, the **Lab servers** page shows each server's Remote Registry state, the way the server team would see it in Services on the server.

!!! abstract "Ticket it"
    A readiness fix is a change on a server: the server name, the setting before and after (Remote Registry Disabled, now Automatic and Running), who asked for it (the scan finding or the ACAS team), and the scan that confirmed it worked.

!!! success "Name it"
    One server with Remote Registry disabled is enough to leave a hole in the results. Check every server by name; don't assume a group policy reached all of them.

!!! warning "Security"
    The scan account is powerful: an admin on every server. It belongs to the ACAS team, its password is stored only in Tenable.sc, and nobody uses it to log in interactively. If your baseline disables Remote Registry on purpose, don't just turn it back on: agree the right setting with whoever owns the baseline (Manual, with the policy starting it during scans, is common).

??? example "Advanced: from the command line (RHEL first)"
    **On RHEL** (a scanner or another Linux box on the scanner's side of the firewall), check that SMB answers on each server, the way the scanner will reach it:

    ```bash
    for host in lab-web01 lab-web02 lab-sql01; do
        if timeout 3 bash -c "</dev/tcp/$host.lab.local/445" 2>/dev/null; then
            echo "$host: 445 open"
        else
            echo "$host: 445 CLOSED or filtered"
        fi
    done
    ```

    And ask the console which hosts have the "couldn't read the registry" plugins (Day 2's call, filtered):

    ```bash
    acas analysis -X POST -H 'Content-Type: application/json' -d '{
      "type": "vuln", "sourceType": "cumulative",
      "query": { "type": "vuln", "tool": "listvuln",
                 "filters": [ { "filterName": "pluginID", "operator": "=", "value": "26917,21745" } ] }
    }' | jq -r '.response.results[] | [.dnsName, .pluginID, .pluginName] | @tsv'
    ```

    **On Windows**, the server side is PowerShell: the service, the share and the fix (preview with `-WhatIf` first):

    ```powershell
    Get-Service -Name RemoteRegistry -ComputerName LAB-WEB01, LAB-WEB02, LAB-SQL01 |
        Select-Object -Property MachineName, Status, StartType
    Test-Path -Path '\\LAB-WEB02\C$'
    Set-Service -Name RemoteRegistry -StartupType Automatic -ComputerName LAB-WEB02 -WhatIf
    Set-Service -Name RemoteRegistry -StartupType Automatic -Status Running -ComputerName LAB-WEB02
    ```

    From Command Prompt, `sc \\LAB-WEB02 qc RemoteRegistry` shows the startup type. The lesson's example script (download below) checks 445, the share and Remote Registry on every server and says READY or not.

## Try it

In the [practice scan console](console.html):

1. Open **Scans > Credentials**. What's the credential called, which account does it use, and can you see its password?
2. Open **Analysis > Vulnerabilities**, Vulnerability List, and filter **Plugin ID** `26917,21745`. Which host has them? Open one and read its output.
3. Open **Lab servers**. What state is Remote Registry in on each server?

## Example

The readiness check, written up for the ticket:

```text
Server     445   C$    Remote Registry        Ready
LAB-WEB01  open  yes   Automatic, Running     yes
LAB-WEB02  open  yes   Disabled, Stopped      NO   (scan shows 26917 and 21745)
LAB-SQL01  open  yes   Automatic, Running     yes
Change: LAB-WEB02 Remote Registry Disabled -> Automatic, started. Confirm with a scan (Day 6).
```

## Lab

1. Open **Scans > Credentials** and read the credential the weekly scan uses.
2. Find the scan's evidence of a registry problem: plugins 26917 and 21745. Which host has them, and what does 21745's output say?
3. Open **Lab servers** and read Remote Registry on each server. Which one can't a scan use, and why?
4. Fix it, the way the server team would: on **Lab servers**, set LAB-WEB02's Remote Registry to Automatic and start it.
5. Read the **Change log** tab. That's the change record for the ticket.
6. Write the ticket note in your notes: the server, the setting before and after, the plugins that showed the problem, and that tomorrow's lesson confirms it with a scan.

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

4. Which plugins tell you a scan couldn't read a Windows server's registry?

    ??? question "Answer"
        26917 (Nessus Cannot Access the Windows Registry) and 21745 (OS Security Patch Assessment Failed).
