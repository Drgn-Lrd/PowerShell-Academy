# Day 9: Filters and the analysis tools

**Goal:** narrow a long list of findings to the ones a question is about, with filters and the right analysis tool, and export them for a ticket.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### Start with the question

Every analysis starts with a question, and the question picks the filters:

| Question | Filter in Analysis > Vulnerabilities |
| --- | --- |
| What's critical or high? | **Severity**: Critical, High |
| What's been open more than 30 days? | **Vulnerability discovered**: more than 30 days ago |
| What's stale? | **Vulnerability last observed**: more than 14 days ago |
| What can be exploited? | **Exploit available**: Yes |
| Where is this one plugin? | **Plugin ID** |
| What's on this server? | **DNS name** or **IP address** |
| What does this notice cover? | **Cross reference** (IAVA) or CVE |

Combine them: "critical and high, open more than 30 days, on the web servers" is three filters. Then click **Apply**, and read the filter line to check you got what you meant.

### Then pick the tool

- **IP Summary** for "which servers are worst?"
- **Vulnerability Summary** for "which problems are most widespread?" Fix one widespread plugin and many hosts get better at once.
- **Vulnerability List** or **Vulnerability Detail List** for "show me each one," with evidence.

### First seen or last seen?

A common mistake is to filter on last observed when you mean discovered. "Open more than 30 days" for a finding that's still open is about **discovered** (first seen). An old **last observed** means **stale**: no recent scan looked.

### Export

The console exports any analysis view (CSV, and PDF in the real console). **Export CSV** exports exactly what the current tool and filters show. Name exports with the date and what they hold, keep them with the ticket, and remember they're sensitive (Day 1).

!!! abstract "Ticket it"
    Attach the export, and write the filters you used in the note: "Cumulative, severity Critical and High, discovered more than 30 days ago, run Dec 19 at 9:15." Someone else should be able to run the same query and get the same answer.

!!! success "Name it"
    An export is a list of host names and findings. Use it as the ticket's checklist: one line per host and plugin, ticked off as each is fixed and verified.

!!! warning "Security"
    Exports leave Tenable.sc's access controls behind. Store them only where the same people can see them (the ticket, an approved share), and delete working copies when the ticket closes.

??? example "Advanced: from the command line (RHEL first)"
    In the API, date filters take a range of days: `30:all` on `firstSeen` means discovered 30 or more days ago; `0:7` on `lastSeen` means seen in the past week. Severity is a list of IDs: 4 Critical, 3 High, 2 Medium, 1 Low, 0 Info.

    **On RHEL**, the overdue list as a dated CSV, the same every week (a `cron` job or a systemd timer can run it):

    ```bash
    out="acas-overdue-$(date +%Y%m%d-%H%M).csv"
    acas analysis -X POST -H 'Content-Type: application/json' -d '{
      "type": "vuln", "sourceType": "cumulative", "startOffset": 0, "endOffset": 5000,
      "query": { "type": "vuln", "tool": "vulndetails", "filters": [
        { "filterName": "severity",  "operator": "=", "value": "3,4" },
        { "filterName": "firstSeen", "operator": "=", "value": "30:all" } ] }
    }' | jq -r '["DNS Name","IP","Plugin ID","Plugin Name","Severity","First Seen"],
        (.response.results[] | [.dnsName, .ip, .pluginID, .pluginName, .severity.name, (.firstSeen | tonumber | todate)]) | @csv' > "$out"
    chmod 600 "$out"; echo "wrote $out"
    ```

    **On Windows**, with the Day 2 helpers and `Export-Csv`:

    ```powershell
    . C:\Lab\Scripts\day-02-AcasHelpers.ps1
    Get-AcasVuln -Filter @{ severity = '3,4'; firstSeen = '30:all' } |
        Select-Object -Property dnsName, ip, pluginID, pluginName, @{ Name = 'Severity'; Expression = { $_.severity.name } } |
        Export-Csv -Path "C:\Lab\ACAS\Exports\overdue-$(Get-Date -Format yyyyMMdd-HHmm).csv" -NoTypeInformation
    ```

    The lesson's example script (download below) adds the age and marks findings that aren't current.

## Try it

In the [practice scan console](console.html), **Analysis > Vulnerabilities**:

1. Tick **Critical** and **High** under Severity and click **Apply**. Read the filter line.
2. Set **Vulnerability discovered** to **More than** `30` days ago and **Apply**. What's left?
3. Switch between the tools with the same filters on. What does each one answer?
4. Click **Export CSV**. The file downloads, and the message tells you its name and row count.

## Example

The ticket note that goes with the export:

```text
Overdue findings export: acas-vulndetails-20261225-0915.csv (7 rows)
Source: cumulative. Filters: Severity Critical, High; discovered more than 30 days ago;
not accepted. Tool: Vulnerability Detail List. Run Dec 25, 2026 09:15 by lab.test.
Note: LAB-SQL01's 4 rows (2 of them failed compliance checks) are at its old address and
last seen 37 days ago: not current (Day 3).
```

## Lab

1. List every critical and high finding. How many are there, and on which hosts?
2. Narrow it to the ones discovered more than 30 days ago. Which is the oldest?
3. Clear the filters and find the findings last observed more than 14 days ago. Why are they stale? (Day 3.)
4. Run the Vulnerability Summary for medium and up. Which plugin would fix the most hosts at once?
5. Export the overdue list (critical and high, discovered more than 30 days ago) as a CSV.
6. Write the ticket note for the export in your notes: the filters, the time you ran it, and the file name.

## Check yourself

1. You want findings that have been open more than 30 days. Discovered or last observed?

    ??? question "Answer"
        Discovered (first seen) more than 30 days ago. An old last observed means stale, not overdue.

2. Which tool answers "which problem is on the most hosts?"

    ??? question "Answer"
        The Vulnerability Summary.

3. What does an export hold?

    ??? question "Answer"
        Exactly what the current tool and filters show, so write the filters down with it.

4. Why write the filters in the ticket note?

    ??? question "Answer"
        So someone else can run the same query and get the same answer.
