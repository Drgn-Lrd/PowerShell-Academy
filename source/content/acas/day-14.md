# Day 14: Reports, dashboards and POA&Ms

**Goal:** give managers and system owners the numbers they ask for, built from scan data you can trace, and write a POA&M entry for a finding that can't be fixed yet.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### Who reads what

- **Managers** want the shape: how many open criticals and highs, how old, going up or down, and what's overdue.
- **System owners** want their servers: what's open on each, what to fix first, and what's waiting on them.
- **Assessors** want evidence: which servers were scanned, with credentials, when, and what was found, fixed and accepted, with the reasons.

One report rarely serves all three. Keep each short, and say on it where the numbers came from (the source, the filters and the time).

### Reports and dashboards in the console

**Reporting > Reports** builds a report from a template; when it runs, the result is listed under **Report Results**, to view, download or print. A **dashboard** shows the same kinds of numbers live, on the front page. Use dashboards to watch, and reports (with their run time on them) as evidence.

### The numbers people ask for

- **Open findings by severity**, per server and in total.
- **Age:** how long criticals and highs have been open (discovered), in buckets like 0 to 30, 31 to 60, 61 to 90 and over 90 days.
- **Coverage:** how many servers in the inventory were scanned in the last week, and how many of those were credentialed. This is the number that makes the rest believable. **Run the coverage report first.**
- **Trend:** the same numbers last week and last month. Tenable.sc's dashboards and trend charts do this from its stored data.

Every number should be something you can get again from Tenable.sc with the same report or query.

### POA&M

A **Plan of Action and Milestones** is the record of a weakness that won't be fixed right away: what it is, why it can't be fixed now, what's being done about it meanwhile, who owns it, the steps (milestones) with dates, and when it's expected to be done. Your organization keeps POA&Ms in its own system (often eMASS for DoD systems) with its own fields. The usual ones:

| Field | Example |
| --- | --- |
| Weakness | Plugin 57582, SSL self-signed certificate, LAB-SQL01 port 1433 |
| Source | ACAS scan result 1207 |
| Severity | Medium |
| Point of contact | Database team |
| Resources needed | A certificate from the CA; a maintenance window |
| Mitigation meanwhile | Port 1433 reachable only from the application servers |
| Milestones | Request cert by Jan 5; install in Jan 9 window; re-scan Jan 10 |
| Scheduled completion | Jan 10 |
| Status | Ongoing |

The accept risk rule the ISSM creates in Tenable.sc (Day 13) and the POA&M should point at each other: same finding, same end date.

!!! abstract "Ticket it"
    Attach the report to the review ticket with the time it was run. A POA&M entry names the ticket, and the ticket names the POA&M.

!!! success "Name it"
    A total is only as good as its list. Put the server names in the report, including the ones that weren't scanned or weren't credentialed, so a missing server can't hide in a total.

!!! warning "Security"
    Reports gather a whole network's weaknesses in one file. Mark them as your organization requires, share them only with people who need them, and don't post them anywhere wider.

??? example "Advanced: from the command line (RHEL first)"
    **On RHEL**, the open highs and criticals per server, bucketed by age, from one analysis call (cron it weekly and the trend means something, because it's built the same way every time):

    ```bash
    acas analysis -X POST -H 'Content-Type: application/json' -d '{
      "type": "vuln", "sourceType": "cumulative", "endOffset": 5000,
      "query": { "type": "vuln", "tool": "listvuln",
                 "filters": [ { "filterName": "severity", "operator": "=", "value": "3,4" } ] }
    }' | jq -r --argjson now "$(date +%s)" '
      .response.results | map(. + {age: (($now - (.firstSeen | tonumber)) / 86400 | floor)}) |
      group_by(.dnsName)[] |
      [.[0].dnsName, (map(select(.age <= 30)) | length), (map(select(.age > 30 and .age <= 90)) | length),
       (map(select(.age > 90)) | length), length] | @tsv'
    ```

    **On Windows**, the same counts into an HTML page:

    ```powershell
    . C:\Lab\Scripts\day-02-AcasHelpers.ps1
    Get-AcasVuln -Tool sumip |
        Select-Object -Property dnsName, ip, severityCritical, severityHigh, severityMedium |
        ConvertTo-Html -Title 'Open findings by server' | Set-Content -Path "C:\Lab\ACAS\Exports\report-$(Get-Date -Format yyyyMMdd).html"
    ```

    The lesson's example script (download below) builds the whole one-page report.

## Try it

In the [practice scan console](console.html):

1. Open **Reporting > Reports** and run **Scan coverage**. Which server wasn't scanned in the last week, and which list is it missing from?
2. Run **Open findings by server**. Read the **Logged in** column.
3. Run **Critical and high by age**.
4. Open **Report Results** and reopen one. Try **Download CSV**.

## Example

What you'd tell a manager, in two sentences:

```text
LAB-WEB01 and LAB-WEB02 have 3 open high findings between them, 2 of them over 90 days old (the
3DES cipher), and LAB-SQL01 hadn't been scanned for 37 days because of a stale address, now fixed.
The LabZip finding on LAB-WEB01 waits for the app vendor's release in about 4 weeks, with a POA&M.
```

## Lab

1. Run **Scan coverage**. Which server wasn't scanned in the last week, and why? (Day 3.) What does that do to the other reports' totals?
2. Run **Open findings by server**. Which server has the most highs and criticals?
3. Run **Critical and high by age**. How many are over 90 days old?
4. Fix the coverage gap: the asset list (Day 3), then launch the weekly scan and wait for it to finish.
5. Run **Scan coverage** and **Open findings by server** again. What changed?
6. Read the LabReports app owner's note (**Lab servers › Messages**) and write a POA&M entry for LAB-WEB01's LabZip finding in your notes, with every field from the table in Read.
7. In your notes, say in two sentences, as you would to a manager, what the reports show.

## Check yourself

1. Why is coverage the number that makes the others believable?

    ??? question "Answer"
        Totals only count servers that were scanned with credentials. A server that wasn't scanned adds nothing to the totals, which makes them look better than they are.

2. Name four fields of a POA&M entry.

    ??? question "Answer"
        Any four: the weakness, source, severity, point of contact, resources needed, mitigation meanwhile, milestones, scheduled completion, status.

3. Why say on a report how the numbers were made?

    ??? question "Answer"
        So anyone can run the same report and get the same numbers, and so last week's and this week's can be compared.

4. How should a Tenable.sc accept risk rule and a POA&M relate?

    ??? question "Answer"
        They describe the same finding with the same end date, and each points to the other (and to the ticket).
