# Day 8: Reading results like an assessor

**Goal:** read a finding the way an assessor does: what was found, on which host and port, what the evidence is, how serious it is, and how long it's been there.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### The parts of a finding

Open any finding (from the Vulnerability List, or in the Vulnerability Detail List) and you'll see:

- **Plugin ID and name:** what check found it.
- **Host, port and protocol:** exactly where. A finding on port 443 is about the web service, not the whole server; one on port 445 with a file path is about something installed.
- **Severity:** Critical, High, Medium, Low or Info, from the plugin.
- **Scores:** **CVSS** (the industry's base score for the flaw, 0 to 10) and Tenable's **VPR** (Vulnerability Priority Rating, 0 to 10), which also weighs whether the flaw is being exploited now. They answer different questions; your organization decides which drives priority.
- **Exploit available:** whether a public exploit is known.
- **Plugin output:** the evidence. What the scanner actually saw: the file path and version, the cipher it was offered, the update that's missing. **This is the most important part, and the part people skip.**
- **Synopsis and solution:** what the plugin checks and how to fix it, in general.
- **CVE and cross references:** the flaw's public IDs, and IAVM references (Day 10).
- **First seen and last seen:** when ACAS first found it on this host, and the most recent scan that still found it.

### Read the output, not just the name

"LabZip < 24.07 Remote Code Execution" tells you what's wrong in general. The output says `Path : C:\Program Files\LabZip\`, `Installed version : 22.01`. That's what gets checked on the server, what goes in the ticket, and what tells you whether it's real (Day 13).

### First seen and last seen

- An old **first seen** means it's been open a long time. Someone will ask why.
- An old **last seen** means no recent scan has looked: the finding might be fixed, or the host might have dropped out of scope (Day 3). Either way it isn't current.

### One line per finding

An assessor wants to read a finding in one line: host, plugin, severity, where, the evidence, and how long. Practice writing it (the practice console's **Copy one-line summary** button gives you a start):

```{.text .no-try}
LAB-WEB01 | 42873 SWEET32 | High | 443/tcp | offers DES-CBC3-SHA | first seen 210 days ago
```

!!! abstract "Ticket it"
    Paste the plugin output as text into the ticket, under the one-line summary. The output is the evidence; the plugin name is just the label.

!!! success "Name it"
    Each line names one host. "SWEET32 on the web servers" becomes one line for LAB-WEB01 and one for LAB-WEB02, each checked off on its own.

!!! warning "Security"
    Plugin output can include usernames, paths, banners and versions: details an attacker would like. It belongs in the ticket system, not in chat channels or email to large lists.

??? example "Advanced: from the command line (RHEL first)"
    **On RHEL**, every finding on one host as one line, worst first, ready to paste:

    ```bash
    acas analysis -X POST -H 'Content-Type: application/json' -d '{
      "type": "vuln", "sourceType": "cumulative",
      "query": { "type": "vuln", "tool": "vulndetails",
                 "filters": [ { "filterName": "dnsName", "operator": "=", "value": "lab-web01.lab.local" },
                              { "filterName": "severity", "operator": "=", "value": "1,2,3,4" } ] }
    }' | jq -r --argjson now "$(date +%s)" '.response.results[] |
        "\(.dnsName) | \(.pluginID) \(.pluginName) | \(.severity.name) | \(.port)/\(.protocol | ascii_downcase) | first seen \((($now - (.firstSeen | tonumber)) / 86400 | floor)) days ago"'
    ```

    **On Windows**, the evidence for one finding, and a check of it on the server:

    ```powershell
    . C:\Lab\Scripts\day-02-AcasHelpers.ps1
    $z = Get-AcasVuln -Filter @{ pluginID = '900230'; dnsName = 'lab-web01.lab.local' }
    $z.pluginText
    Get-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\LabZip' |
        Select-Object -Property DisplayName, DisplayVersion, InstallLocation
    ```

    The lesson's example script (download below) writes the one-line version of every finding on a host.

## Try it

In the [practice scan console](console.html):

1. Open **Analysis > Vulnerabilities**, **Vulnerability List**, filter **Plugin ID** `42873` and **DNS name contains** `lab-web01`. Open the finding.
2. Read the plugin output first. Which cipher did the scanner see?
3. Read the scores, the CVE, first seen and last seen.
4. Click **Copy one-line summary** and compare it with the line above.

## Example

Three findings, the way they go in a ticket:

```text
LAB-WEB01 | 42873 SWEET32 | High | 443/tcp | offers DES-CBC3-SHA | first seen 210 days ago
    DES-CBC3-SHA     0x00, 0x0A   RSA   RSA    3DES-CBC(168)   SHA1
LAB-WEB01 | 900230 LabZip < 24.07 RCE | High | 445/tcp | 22.01 in C:\Program Files\LabZip\ | first seen 75 days ago
    Path : C:\Program Files\LabZip\   Installed version : 22.01   Fixed version : 24.07
LAB-WEB01 | 104743 TLS 1.0 | Medium | 443/tcp | TLSv1 enabled | first seen 210 days ago
    TLSv1 is enabled and the server supports at least one cipher.
```

## Lab

1. Open plugin 42873 on LAB-WEB01: severity, port, scores, CVE and the plugin output. Which cipher did the scanner see?
2. How many days has it been open? When was it last seen?
3. Open plugin 900230 on LAB-WEB01 and read its path and version. Check them on **Lab servers** (the LabZip line for LAB-WEB01).
4. Filter **Exploit available** = Yes. Which finding has the highest VPR?
5. Find LAB-SQL01's findings in the cumulative view. Why is their "last seen" a warning sign? (Day 3.)
6. In your notes, write three findings as one-line summaries, with the plugin output under each, as you would in a ticket.

## Check yourself

1. What's the most important part of a finding, and why?

    ??? question "Answer"
        The plugin output: it's the evidence of exactly what the scanner saw, which is checked on the server and goes in the ticket.

2. What's the difference between CVSS and VPR?

    ??? question "Answer"
        CVSS is the standard base score for the flaw. VPR is Tenable's rating that also weighs current threat activity, such as exploitation.

3. What does an old "last seen" date tell you?

    ??? question "Answer"
        No recent scan has looked at that finding on that host: it may be fixed, or the host may be out of scope. It isn't current.

4. A finding is on port 445 with a file path. What is it about?

    ??? question "Answer"
        Something installed on the server, found through a credentialed check, not a network service.
