# Day 8: Reading results like an assessor

**Goal:** read a finding the way an assessor does: what was found, on which host and port, what the evidence is, how serious it is, and how long it's been there.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### The parts of a finding

Open any finding in the Vulnerability Detail List and you'll see:

- **Plugin ID and name:** what check found it.
- **Host, port and protocol:** exactly where. A finding on port 443 is about the web service, not the whole server; one on port 445 with a file path is about something installed.
- **Severity:** Critical, High, Medium, Low or Info, from the plugin.
- **Scores:** **CVSS** (the industry's base score for the flaw, 0 to 10) and Tenable's **VPR** (Vulnerability Priority Rating, 0 to 10), which also weighs whether the flaw is being exploited now. They answer different questions; your organization decides which drives priority.
- **Exploit available:** whether a public exploit is known.
- **Plugin output:** the evidence. What the scanner actually saw: the file path and version, the cipher it was offered, the update that's missing. **This is the most important part, and the part people skip.**
- **Synopsis, description and solution:** what the plugin checks and how to fix it, in general.
- **CVE and cross references:** the flaw's public IDs, and IAVM references (Day 10).
- **First seen and last seen:** when ACAS first found it on this host, and the most recent scan that still found it.

### Read the output, not just the name

"LabZip < 24.07 Remote Code Execution" tells you what's wrong in general. The output says `Path : C:\Program Files\LabZip\`, `Installed version : 22.01`. That's what you check on the server, what you put in the ticket, and what tells you whether it's real (Day 13).

### First seen and last seen

- An old **first seen** means it's been open a long time. Someone will ask why.
- An old **last seen** means no recent scan has looked: the finding might be fixed, or the host might have dropped out of scope (Day 3). Either way it isn't current.

### One line per finding

An assessor wants to read a finding in one line: host, plugin, severity, where, the evidence, and how long. Practice writing it:

```{.text .no-try}
LAB-WEB01 | 42873 SWEET32 | High | 443/tcp | offers DES-CBC3-SHA | first seen 210 days ago
```

!!! example "Three ways"
    Reading one finding:

    - **Click:** Vulnerability Detail List, filter by plugin ID and host, and read the whole page, output first.
    - **Command:** `Get-AcasVuln -Filter @{ pluginID = '...'; dnsName = '...' }` and look at `pluginText`, `solution` and the dates.
    - **At scale:** today's example script writes the one-line version of every finding on a host, ready to paste.

!!! abstract "Ticket it"
    Paste the plugin output as text into the ticket, under the one-line summary. The output is the evidence; the plugin name is just the label.

!!! success "Name it"
    Each line names one host. "SWEET32 on the web servers" becomes one line for LAB-WEB01 and one for LAB-WEB02, each checked off on its own.

!!! warning "Security"
    Plugin output can include usernames, paths, banners and versions: details an attacker would like. It belongs in the ticket system, not in chat channels or email to large lists.

## Try it

The detail for one finding on one host:

```powershell
. C:\Lab\Scripts\day-02-AcasHelpers.ps1
$f = Get-AcasVuln -Filter @{ pluginID = '42873'; dnsName = 'lab-web01.lab.local' }
$f | Select-Object -Property pluginID, pluginName, @{ Name = 'Severity'; Expression = { $_.severity.name } }, port, protocol, cvssV3BaseScore, vprScore, cve
```

The evidence:

```powershell
$f.pluginText
```

The fix, and how long it's been there:

```powershell
$f.solution
"First seen: $(ConvertFrom-AcasTime $f.firstSeen)   Last seen: $(ConvertFrom-AcasTime $f.lastSeen)"
((Get-Date) - (ConvertFrom-AcasTime $f.firstSeen)).Days
```

A finding with a file path. Check the evidence on the server itself:

```powershell
$z = Get-AcasVuln -Filter @{ pluginID = '900230'; dnsName = 'lab-web01.lab.local' }
$z.pluginText
Get-ChildItem -Path 'C:\Program Files\LabZip' | Select-Object -Property Name, Length
Get-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\LabZip' | Select-Object -Property DisplayName, DisplayVersion
```

Which findings have a public exploit?

```powershell
Get-AcasVuln -Filter @{ exploitAvailable = 'true' } |
    Select-Object -Property dnsName, pluginID, pluginName, vprScore
```

## Example script

```powershell
<#
    ACAS Day 8 example: one line per finding, the way an assessor reads it.

    For one host: every finding at or above a severity, as
    host | plugin | severity | port | evidence | age, worst first.
    The evidence is the first useful line of the plugin output.
#>
param(
    [Parameter(Mandatory)]
    [string]$ComputerName,

    # 1 = Low and up, 2 = Medium and up, 3 = High and up
    [ValidateRange(0, 4)]
    [int]$MinSeverity = 2
)

. C:\Lab\Scripts\day-02-AcasHelpers.ps1

$dns = "$ComputerName.lab.local".ToLower()
$levels = ($MinSeverity..4) -join ','

foreach ($f in Get-AcasVuln -Filter @{ dnsName = $dns; severity = $levels }) {
    # The first line of output that says something, trimmed
    $evidence = ($f.pluginText -split "`n" | Where-Object { $_.Trim() -and $_ -notmatch '^\s*-+\s*$' } | Select-Object -Last 1).Trim()
    $age = ((Get-Date) - (ConvertFrom-AcasTime $f.firstSeen)).Days
    '{0} | {1} {2} | {3} | {4}/{5} | {6} | first seen {7} days ago' -f $ComputerName, $f.pluginID, $f.pluginName, $f.severity.name, $f.port, $f.protocol.ToLower(), $evidence, $age
}
```

## Lab

1. Read plugin 42873 on LAB-WEB01: severity, port, scores, CVE and the plugin output. Which cipher did the scanner see?
2. How many days has it been open? When was it last seen?
3. Read plugin 900230 on LAB-WEB01. Check the path and version on the server with `Get-ChildItem` and the registry.
4. List the findings that have a public exploit. Which has the highest VPR?
5. Run the example script for LAB-WEB01 and LAB-SQL01 (`C:\Lab\Scripts\day-08-Format-Finding.ps1 -ComputerName LAB-WEB01`). Why is LAB-SQL01's "last seen" a warning sign? (Day 3.)
6. Write three findings as one-line summaries, with the plugin output pasted under each, as you would in a ticket.

## Check yourself

1. What's the most important part of a finding, and why?

    ??? question "Answer"
        The plugin output: it's the evidence of exactly what the scanner saw, which you check on the server and put in the ticket.

2. What's the difference between CVSS and VPR?

    ??? question "Answer"
        CVSS is the standard base score for the flaw. VPR is Tenable's rating that also weighs current threat activity, such as exploitation.

3. What does an old "last seen" date tell you?

    ??? question "Answer"
        No recent scan has looked at that finding on that host: it may be fixed, or the host may be out of scope. It isn't current.

4. A finding is on port 445 with a file path. What is it about?

    ??? question "Answer"
        Something installed on the server, found through a credentialed check, not a network service.
