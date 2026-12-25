# Day 6: Proving the scan was credentialed

**Goal:** read plugin 19506 and the authentication plugins to prove whether each host's scan logged in, and catch the host whose scan looks clean because it couldn't.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### The trap

Look at two servers in the same scan. One has twelve findings, the other has four. The second one looks better. If the second one's scan couldn't log in, it's the other way round: you know almost nothing about it, and the four findings are only what it showed to the network.

So before you read any result, check that the scan logged in. Every time.

### Plugin 19506: Nessus Scan Information

Every scan reports plugin 19506 for every host it scanned. Its output describes the scan itself: the policy, the scanner, the port range, how long it took, and the line that matters most:

```{.text .no-try}
Credentialed checks : yes, as 'LAB\svc-acas-scan' via SMB
```

or

```{.text .no-try}
Credentialed checks : no
```

That one line, per host, is your proof. In the console: **Analysis > Vulnerabilities**, **Vulnerability Detail List**, filter **Plugin ID** `19506`, and read it for each host.

### The plugins that explain why

Tenable has plugins that say how authentication went. A few you'll see on Windows:

| Plugin | Name | What it means |
| --- | --- | --- |
| 117887 | OS Security Patch Assessment Available | It logged in and could check patches. Good. |
| 21745 | OS Security Patch Assessment Failed | It couldn't check patches; the output says why. |
| 26917 | Microsoft Windows SMB Registry : Nessus Cannot Access the Windows Registry | It logged in over SMB but couldn't read the registry (often Remote Registry). |
| 10394 | Microsoft Windows SMB Log In Possible | SMB login worked with the account given. |

Tenable.sc also has filters and dashboard components for authentication success and failure; use whichever your organization's dashboards show. The plugins are the evidence underneath them. A scan result's page also lists each host it scanned, which in the practice console includes a **Credentialed** column read from 19506.

### Make it a habit

1. After a scan, check 19506 for every host in it.
2. Any host with `Credentialed checks : no`, or with 21745: find out why (Day 5), get it fixed, and re-scan.
3. Only then read its findings.

And when someone asks "is LAB-WEB02 clean?", the honest answer for an uncredentialed host is "we don't know yet".

!!! abstract "Ticket it"
    For each host: the scan result ID, the Credentialed checks line from 19506 (copied as text), and if it was "no", the reason from 21745 or 26917 and what was changed.

!!! success "Name it"
    "The scan was credentialed" is a claim about every host in it. Prove it host by host, by name.

!!! warning "Security"
    The 19506 output names the scan account. That's fine in a ticket; it doesn't hold the password. Never paste anything from the credential settings themselves.

??? example "Advanced: from the command line (RHEL first)"
    **On RHEL**, the Credentialed checks line for every host, picked out of 19506's output with `jq`:

    ```bash
    acas analysis -X POST -H 'Content-Type: application/json' -d '{
      "type": "vuln", "sourceType": "cumulative",
      "query": { "type": "vuln", "tool": "vulndetails",
                 "filters": [ { "filterName": "pluginID", "operator": "=", "value": "19506" } ] }
    }' | jq -r '.response.results[] |
        [.dnsName, (.pluginText | split("\n")[] | select(startswith("Credentialed checks")))] | @tsv'
    ```

    Run that after every scan and you can't miss a host that didn't log in.

    **On Windows**, with the Day 2 helpers:

    ```powershell
    . C:\Lab\Scripts\day-02-AcasHelpers.ps1
    foreach ($row in Get-AcasVuln -Filter @{ pluginID = '19506' }) {
        "$($row.dnsName): $(($row.pluginText -split "`n") -match '^Credentialed checks')"
    }
    ```

    The lesson's example script (download below) does it for one scan result and marks each host YES or NO.

## Try it

In the [practice scan console](console.html):

1. Open **Analysis > Vulnerabilities**, choose **Vulnerability Detail List**, and filter **Plugin ID** `19506`. Read the Credentialed checks line for each host.
2. Switch to the **IP Summary** with no filters. Which host looks cleanest? Is it?
3. Open **Scans > Scan Results**, open the newest result, and read the **Credentialed** column.

## Example

The before and after, the way it goes in the ticket:

```text
Before: scan result 1205 (2 days ago)
  LAB-WEB01  Credentialed checks : yes, as 'LAB\svc-acas-scan' via SMB
  LAB-WEB02  Credentialed checks : no   (26917: Could not connect to \winreg)
Fix: LAB-WEB02 Remote Registry Disabled -> Automatic, Running (Day 5)
After: scan result 1206, weekly scan 31 run on demand
  LAB-WEB01, LAB-WEB02, LAB-SQL01  Credentialed checks : yes
  New on LAB-WEB02 now that it logs in: 900230 LabZip < 24.07 (High)
```

## Lab

1. Read plugin 19506 for every host. Which host's scan didn't log in?
2. Read plugins 21745 and 26917 for that host. What's the reason, in one line?
3. Compare the IP Summary for the hosts. Why is "LAB-WEB02 has the fewest findings" the wrong conclusion?
4. Get the cause fixed: on **Lab servers**, set LAB-WEB02's Remote Registry to Automatic and start it (Day 5).
5. Launch the weekly scan (ID 31) from **Scans > Active Scans**, and wait for it to finish.
6. Open the new scan result. Is every host credentialed now?
7. Look at LAB-WEB02's findings in the new result. What showed up that wasn't visible before?
8. Write the ticket note in your notes: the scan result before and after, the Credentialed checks line for each host, the cause and fix, and the findings that only appeared once the scan could log in.

## Check yourself

1. Which plugin tells you whether a host's scan was credentialed, and which line do you read?

    ??? question "Answer"
        Plugin 19506, Nessus Scan Information: the "Credentialed checks" line.

2. What does plugin 26917 usually point to?

    ??? question "Answer"
        The scan logged in over SMB but couldn't read the registry, often because Remote Registry is disabled or not running.

3. A host shows fewer findings than the others. What do you check first?

    ??? question "Answer"
        Whether its scan was credentialed. A scan that didn't log in sees much less.

4. What's the honest answer about an uncredentialed host's security?

    ??? question "Answer"
        That it's unknown until a credentialed scan succeeds.
