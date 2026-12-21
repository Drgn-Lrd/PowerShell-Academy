# Day 15: Capstone

**Goal:** take a new IAVA from the notice to proof: find every affected server by exact name, make sure the scan could see them all, fix what can be fixed, re-scan to verify, record what can't be fixed yet, and close the loop in the ticket.

**Time:** about 10 minutes reading, 60 minutes or more for the run.

## The situation

A notice arrived yesterday: `C:\Lab\ACAS\Notices\IAVA-2026-A-0907.txt`. It's about LabZip, an archive program. Your team owns LAB-WEB01, LAB-WEB02 and LAB-SQL01 (the inventory is `C:\Lab\ACAS\inventory.csv`). You've been asked to find out which servers are affected, fix them, and report by the acknowledge date.

The notice, the plugin and the servers are made up for the course, but the steps are the real ones.

## What done looks like

- A ticket that lists **every server in the inventory by name**, each with: affected or not, how you know (credentialed scan result ID), and what happened.
- Every server you said is not affected was scanned **with credentials**.
- Every server you fixed has a **re-scan** after the fix that no longer has plugin 900230.
- Any server you couldn't fix has a reason, an owner, a date, and a **POA&M entry** (and, if the ISSM approves it, the accept risk rule the ISSM creates, with the same end date).
- The ticket's last note says plainly what's done and what's still open.

## The run

Work through these in order. Use the scripts from the course (they're all in `C:\Lab\Scripts`), and write a ticket note at each step.

1. **Read the notice.** What's affected, what's the fix, which plugin detects it, and what are the dates?
2. **Find what ACAS already knows.** Which servers show plugin 900230 in the cumulative data?
3. **Don't trust a short list.** Check every inventory server was scanned recently, at its current address, with credentials (Days 3, 5 and 6). Fix what stops a server being scanned properly.
4. **Scan.** Run the scan that will show the truth for every server, and check its 19506 results host by host.
5. **Open the ticket** with the full, true list of affected servers by name. (Redmine through its API, Sysadmin Day 17, or on paper.)
6. **Check with the owner.** Read `C:\Lab\ACAS\Notes\labzip-owner.txt`. Which servers can be fixed now?
7. **Fix** the ones you can. LabZip's uninstaller is `C:\Program Files\LabZip\labzip-uninstall.exe`, and `/S` runs it without asking. Preview what's there first, and note each server.
8. **Re-scan** the servers you fixed, and compare by plugin ID (Days 7 and 12).
9. **Record what can't be fixed yet:** a POA&M entry, and the risk acceptance request to the ISSM with its end date (Days 13 and 14).
10. **Write the closing note** for the acknowledge date: every server, its status, the scan result IDs, and what's left with its date.

!!! abstract "Ticket it"
    The ticket for an IAVA is what an assessor reads. Every server named, every claim backed by a scan result ID, and nothing marked done that a scan didn't prove.

!!! success "Name it"
    The trap in this capstone is a server that looks unaffected because its scan couldn't see. "Not affected" needs a credentialed scan, by name, for every server.

## Reference solution

Write your own run first. This script is one way to do the checking part: it reports every inventory server's status against the notice, ready to paste into the ticket at step 5 and again at step 10.

```powershell
<#
    ACAS Day 15 reference: status of every server against one plugin (one notice).

    For each server in the inventory: its address now, the newest scan that
    covered it, whether that scan was credentialed, and whether the plugin
    is open. Only a recent, credentialed scan can say NOT AFFECTED; anything
    else is UNKNOWN. Run it before the fix and after the re-scans.
#>
param(
    [string]$PluginId = '900230',
    [string]$InventoryPath = 'C:\Lab\ACAS\inventory.csv',

    # A scan older than this doesn't count as current
    [int]$MaxAgeDays = 7
)

. C:\Lab\Scripts\day-02-AcasHelpers.ps1

$info = Get-AcasVuln -Filter @{ pluginID = '19506' }
$open = Get-AcasVuln -Filter @{ pluginID = $PluginId }
$accepted = Get-AcasVuln -Filter @{ pluginID = $PluginId; acceptRiskStatus = 'accepted' }

foreach ($server in (Import-Csv -Path $InventoryPath).Name) {
    $ip = (Resolve-DnsName -Name $server).IPAddress
    $scan = $info | Where-Object ip -eq $ip | Select-Object -First 1
    $current = $scan -and ((Get-Date) - (ConvertFrom-AcasTime $scan.lastSeen)).Days -le $MaxAgeDays
    $cred = $scan -and $scan.pluginText -match 'Credentialed checks : yes'

    $status = if ($open | Where-Object ip -eq $ip) { 'AFFECTED' }
              elseif ($accepted | Where-Object ip -eq $ip) { 'AFFECTED (risk accepted)' }
              elseif ($current -and $cred) { 'NOT AFFECTED' }
              else { 'UNKNOWN' }

    [pscustomobject]@{
        Server = $server
        IP     = $ip
        Scan   = if ($scan) { (ConvertFrom-AcasTime $scan.lastSeen).ToString('yyyy-MM-dd') } else { 'never' }
        Status = if ($status -eq 'UNKNOWN') { "UNKNOWN ($(if (-not $scan -or -not $current) { 'no current scan' } else { 'not credentialed' }))" } else { $status }
    }
}
```

## Try it

The notice, and what ACAS shows before you check anything:

```powershell
Get-Content -Path C:\Lab\ACAS\Notices\IAVA-2026-A-0907.txt
. C:\Lab\Scripts\day-02-AcasHelpers.ps1
Get-AcasVuln -Filter @{ pluginID = '900230' } | Select-Object -Property dnsName, ip, pluginText
```

The status of every server, before:

```powershell
C:\Lab\Scripts\day-15-Get-NoticeStatus.ps1
```

## Lab

1. Do the run, steps 1 to 10. Keep each ticket note.
2. Run the reference script before step 3, after step 4, and after step 8. How did the list change each time, and why?
3. At step 4, which scan did you run, and what did it show on LAB-WEB02 that the cumulative data didn't?
4. At step 9, which server needs a POA&M, and until when?
5. Swap notes with a classmate: could they check every claim in your ticket from the scan result IDs alone?

## Check yourself

1. Why isn't "ACAS shows plugin 900230 only on LAB-WEB01" the answer to "which servers are affected?"

    ??? question "Answer"
        Because LAB-WEB02's scan wasn't credentialed and LAB-SQL01 wasn't scanned at its current address, so neither could show the plugin. Their status was unknown.

2. What's needed before you can write "not affected" for a server?

    ??? question "Answer"
        A recent scan of that server, at its current address, with credentials, that doesn't have the plugin.

3. What proves a fix?

    ??? question "Answer"
        A credentialed re-scan after the fix that no longer has the plugin, compared by plugin ID with the scan before.

4. What does a server you can't fix yet need?

    ??? question "Answer"
        A reason, an owner, a date and a POA&M entry, and if the ISSM approves it, the ISSM's accept risk rule with the same end date.
