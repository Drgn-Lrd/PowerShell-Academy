# Day 2: Finding your way around Tenable.sc

**Goal:** find scan results and findings in the console, use the four analysis tools, and know the difference between the cumulative view and one scan result.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### Where you'll spend your time

- **Dashboards** are the front page: charts and tables built from the data you can see. Handy for a quick look, but a dashboard is a summary, not evidence.
- **Scans > Scan Results** lists every scan that ran, with its status, when it ran and how many hosts it scanned. Open one to see what that one scan found.
- **Analysis > Vulnerabilities** is where you'll spend most of your time. Pick a **tool** (a way of grouping the findings) and add **filters** to narrow them down.

### The analysis tools

The same findings can be grouped different ways. The tool list is above the results:

| Tool | One row per | Use it to |
| --- | --- | --- |
| **IP Summary** | host, with counts by severity | see which servers are worst |
| **Vulnerability Summary** | plugin, with how many hosts have it | see which problem is most widespread |
| **Vulnerability List** | plugin and host | list exactly what's on a server |
| **Vulnerability Detail List** | plugin and host, with the plugin output and solution | read the evidence |

Start wide (IP Summary or Vulnerability Summary) and narrow down. Clicking a row in a summary drills in: click a host in the IP Summary and you get the Vulnerability List for that host; click a finding and you get its detail.

### Cumulative or individual

The **source** picker above the tools says which data you're looking at:

- **Cumulative** is the current picture: for each address, what its most recent scans found. This is what you look at day to day.
- **One scan result** (an "individual" view) is exactly what that one scan found, no more. This is what you use to prove a fix (Day 12): "scan result 1207, run after the fix, doesn't have plugin 42873 on LAB-WEB01."

Tenable.sc also has a **mitigated** view: findings that were there and aren't anymore.

### Active and passive

Active scan results come from a Nessus scanner logging in to or probing the server. Passive results come from Nessus Network Monitor listening to traffic. They show up in the same console, marked by where they came from. This course works with active scans.

### Read the filter line

Every analysis view has filters, and the same tool with different filters answers a different question. Before you quote a number, read the line that says which filters are on. One that's easy to miss: by default the view leaves out **accepted risks** (Day 13).

!!! abstract "Ticket it"
    When you quote a finding, say whether it came from the cumulative view or from one scan result, and give that result's ID. Cumulative data changes every time a scan runs; a scan result doesn't.

!!! success "Name it"
    Filter by the server's DNS name or IP, never by "the web servers". A filter you can't read back as a list of names can't be checked.

!!! warning "Security"
    A dashboard someone else built may filter things out. For anything that goes in a ticket or a report, build the view yourself and write down its filters.

??? example "Advanced: from the command line (RHEL first)"
    The whole Analysis page is one API call: a `POST` to `/rest/analysis` with a JSON body that says the type (`vuln`), the source (`cumulative` or `individual`), the tool and the filters. The tools have short names in the API: `sumip` (IP Summary), `sumid` (Vulnerability Summary), `listvuln` (Vulnerability List) and `vulndetails` (Vulnerability Detail List).

    **On RHEL**, with Day 1's `acas` function:

    ```bash
    # IP Summary: one row per host
    acas analysis -X POST -H 'Content-Type: application/json' -d '{
      "type": "vuln", "sourceType": "cumulative",
      "query": { "type": "vuln", "tool": "sumip", "filters": [] }
    }' | jq -r '.response.results[] | [.dnsName, .ip, .severityCritical, .severityHigh, .severityMedium] | @tsv'

    # The five worst findings on LAB-WEB01
    acas analysis -X POST -H 'Content-Type: application/json' -d '{
      "type": "vuln", "sourceType": "cumulative", "startOffset": 0, "endOffset": 5,
      "query": { "type": "vuln", "tool": "vulndetails",
                 "filters": [ { "filterName": "dnsName", "operator": "=", "value": "lab-web01.lab.local" } ] }
    }' | jq -r '.response.results[] | [.pluginID, .severity.name, .port, .pluginName] | @tsv'
    ```

    List requests like `/rest/scanResult` return only `id`, `name` and `description` unless you ask for more with `?fields=`.

    **On Windows**, the same with PowerShell. The filters sit deeper than `ConvertTo-Json`'s default depth of 2, so always add `-Depth 6`:

    ```powershell
    $headers = @{ 'x-apikey' = (Get-Secret -Name LabAcasApiKey -AsPlainText) }
    $body = @{
        type = 'vuln'; sourceType = 'cumulative'
        query = @{ type = 'vuln'; tool = 'sumip'; filters = @() }
    } | ConvertTo-Json -Depth 6
    (Invoke-RestMethod -Uri 'https://lab-acas/rest/analysis' -Method Post -Headers $headers -Body $body -ContentType 'application/json').response.results |
        Format-Table -Property dnsName, ip, severityCritical, severityHigh, severityMedium -AutoSize
    ```

    The lesson's example script (download below) wraps the header, the body and the wrapper in two PowerShell functions, `Invoke-AcasApi` and `Get-AcasVuln`, that the later Advanced boxes use.

## Try it

In the [practice scan console](console.html):

1. Open **Analysis > Vulnerabilities**. It starts on the **IP Summary** with the **Cumulative** source.
2. Click the row for **10.10.20.21**. You're now in the **Vulnerability List**, filtered to that address. Read the filter line above the table.
3. Click the top finding to open its detail. Read the **Plugin output**, then **Back to the list**.
4. Click **Clear filters**, then the **Vulnerability Summary** tool. Which plugin is on the most hosts?
5. Change the **Source** to the newest scan result. How many hosts are in it?

## Example

Starting wide and narrowing down, the way you'd answer "what's wrong with LAB-WEB01?":

```text
IP Summary (cumulative)   -> 10.10.20.21: 0 critical, 2 high, 1 medium
Click the row             -> Vulnerability List, IP 10.10.20.21: 900230, 42873, 104743 ...
Click 42873               -> detail: DES-CBC3-SHA offered on 443/tcp, first seen 210 days ago
Quote it as               -> cumulative view, last seen in scan result 1205
```

## Lab

1. Open **Scans > Scan Results**. What's the ID of the newest result, and how many hosts did it scan?
2. Run the **IP Summary** on the cumulative data. Which host has the most high and critical findings?
3. Drill into LAB-WEB01 (10.10.20.21) and open its most severe finding.
4. Use the **Vulnerability Summary**. Which plugin is on the most hosts?
5. Switch the source to the newest scan result on its own. Is LAB-SQL01 in it?
6. Back on the cumulative data, find LAB-SQL01's last seen date in the IP Summary. Keep the answer: Day 3 explains it.

## Check yourself

1. When do you use the cumulative view, and when one scan result?

    ??? question "Answer"
        Cumulative for the current picture of each host. One scan result to show exactly what a particular scan found, such as proof after a fix.

2. Which analysis tool gives one row per host with counts by severity?

    ??? question "Answer"
        The IP Summary.

3. Which tool shows the plugin output?

    ??? question "Answer"
        The Vulnerability Detail List, or the detail of one finding opened from the Vulnerability List.

4. What does the analysis view leave out by default that you should know about before quoting a count?

    ??? question "Answer"
        Accepted risks. Read the filter line before you quote a number.
