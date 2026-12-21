# Day 2: Finding your way around Tenable.sc

**Goal:** find scan results and findings in Tenable.sc, know the difference between cumulative and individual results, and ask the analysis API the same questions the console answers.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### The parts of the console you'll use

- **Dashboards** are the front page: charts and tables built from the data you can see. Handy for a quick look, but a dashboard is a summary, not evidence.
- **Scans > Scan Results** lists every scan that ran, with its status, when it ran and how many hosts it scanned. Open one to see what that one scan found.
- **Analysis > Vulnerabilities** is where you'll spend your time. Pick a **tool** (a way of grouping the findings) and add **filters** to narrow them down.

### Analysis tools

The same findings can be grouped different ways:

| Console tool | API tool | One row per |
| --- | --- | --- |
| Vulnerability Summary | `sumid` | plugin, with how many hosts have it |
| IP Summary | `sumip` | host, with counts by severity |
| Vulnerability List | `listvuln` | plugin and host |
| Vulnerability Detail List | `vulndetails` | plugin and host, with the plugin output and solution |

Start wide (IP Summary or Vulnerability Summary) and narrow down to the detail.

### Cumulative or individual

- **Cumulative** is the current picture: for each host, what its most recent scans found. This is what you look at day to day.
- **Individual** is one scan result on its own: exactly what that scan found, no more. This is what you use to prove a fix (Day 12): "scan result 1207, run after the fix, doesn't have plugin 42873 on LAB-WEB01."

Tenable.sc also has a **mitigated** view: findings that were there and aren't anymore.

### Active and passive

Active scan results come from a Nessus scanner logging in to or probing the server. Passive results come from Nessus Network Monitor listening to traffic. They show up in the same console, marked by where they came from. This course works with active scans.

### The analysis API

The console's **Analysis** page is one API call: a `POST` to `/rest/analysis` with a JSON body that says the type (`vuln`), the source (`cumulative` or `individual`), the tool and the filters:

```{.powershell .no-try}
$body = @{
    type       = 'vuln'
    sourceType = 'cumulative'
    query      = @{
        type    = 'vuln'
        tool    = 'sumip'
        filters = @()
    }
} | ConvertTo-Json -Depth 6
```

Two details catch everyone:

- **`ConvertTo-Json -Depth`**: the default depth is 2, and the filters sit deeper than that. Without `-Depth 6` the filters are flattened into text and the API rejects them.
- **Fields:** list requests like `/rest/scanResult` return only `id`, `name` and `description` unless you ask for more with `?fields=`.

Typing the header, the body and the wrapper every time gets old fast, so today's example script turns them into two functions you'll use for the rest of the course.

!!! example "Three ways"
    The five worst findings on one server:

    - **Click:** Analysis > Vulnerabilities, tool **Vulnerability List**, filter **DNS Name** = `lab-web01.lab.local`, sort by severity.
    - **Command:** the same filter in a `POST /rest/analysis` body, then `Select-Object -First 5`.
    - **At scale:** the same query in a loop over every server on your list, saved as a CSV for the ticket.

!!! abstract "Ticket it"
    When you quote a finding, say whether it came from the cumulative view or from one scan result, and give that result's ID. Cumulative data changes every time a scan runs; a scan result doesn't.

!!! success "Name it"
    Filter by the server's DNS name or IP, never by "the web servers". A filter you can't read back as a list of names can't be checked.

!!! info "Automate it"
    Once the query is a function, "what does ACAS say about LAB-WEB02?" is one line that gives the same answer every time, instead of five clicks that depend on who's clicking.

!!! warning "Security"
    Dot-sourcing a helper script runs it in your session. Only dot-source scripts you've read, from a folder only admins can write to.

## Try it

The scan results, newest first, with the fields you need:

```powershell
$headers = @{ 'x-apikey' = (Get-Secret -Name LabAcasApiKey -AsPlainText) }
$results = (Invoke-RestMethod -Uri 'https://lab-acas/rest/scanResult?fields=name,status,startTime,scannedIPs' -Headers $headers).response.usable
$results | Select-Object -First 3 -Property id, name, status, scannedIPs
```

The IP Summary: one row per host, with counts by severity:

```powershell
$body = @{
    type       = 'vuln'
    sourceType = 'cumulative'
    query      = @{ type = 'vuln'; tool = 'sumip'; filters = @() }
} | ConvertTo-Json -Depth 6
$answer = Invoke-RestMethod -Uri 'https://lab-acas/rest/analysis' -Method Post -Headers $headers -Body $body -ContentType 'application/json'
$answer.response.results | Format-Table -Property dnsName, ip, severityCritical, severityHigh, severityMedium, severityInfo -AutoSize
```

Now the detail for one server, worst first. A filter has a name, an operator and a value:

```powershell
$body = @{
    type       = 'vuln'
    sourceType = 'cumulative'
    query      = @{
        type    = 'vuln'
        tool    = 'vulndetails'
        filters = @( @{ filterName = 'dnsName'; operator = '='; value = 'lab-web01.lab.local' } )
    }
} | ConvertTo-Json -Depth 6
$rows = (Invoke-RestMethod -Uri 'https://lab-acas/rest/analysis' -Method Post -Headers $headers -Body $body -ContentType 'application/json').response.results
$rows | Select-Object -First 5 -Property pluginID, pluginName, @{ Name = 'Severity'; Expression = { $_.severity.name } }, port
```

Load the example script's functions, and ask the same thing in one line:

```powershell
. C:\Lab\Scripts\day-02-AcasHelpers.ps1
Get-AcasVuln -Filter @{ dnsName = 'lab-web01.lab.local' } |
    Select-Object -First 5 -Property pluginID, pluginName, @{ Name = 'Severity'; Expression = { $_.severity.name } }, port
```

## Example script

```powershell
<#
    ACAS Day 2 example: helper functions for the Tenable.sc REST API.

    Dot-source this file to load them:   . C:\Lab\Scripts\day-02-AcasHelpers.ps1

    Invoke-AcasApi      one request, with the key header and the JSON body done for you
    Get-AcasVuln        an analysis query (cumulative, or one scan result)
    ConvertFrom-AcasTime  Unix seconds to a readable date
#>

function Invoke-AcasApi {
    param(
        # The part after /rest/, like 'scanResult?fields=name,status'
        [Parameter(Mandatory)]
        [string]$Path,

        [ValidateSet('GET', 'POST', 'PATCH', 'DELETE')]
        [string]$Method = 'GET',

        # A hashtable; it's turned into JSON here
        [object]$Body
    )
    $headers = @{ 'x-apikey' = (Get-Secret -Name LabAcasApiKey -AsPlainText) }
    $params = @{ Uri = "https://lab-acas/rest/$Path"; Method = $Method; Headers = $headers }
    if ($Body) {
        $params.Body = $Body | ConvertTo-Json -Depth 6
        $params.ContentType = 'application/json'
    }
    # Every answer is wrapped; hand back just the response part
    (Invoke-RestMethod @params).response
}

function Get-AcasVuln {
    param(
        # Filters as name = value, like @{ severity = '3,4'; dnsName = 'lab-web01.lab.local' }
        [hashtable]$Filter = @{},

        [ValidateSet('vulndetails', 'listvuln', 'sumid', 'sumip')]
        [string]$Tool = 'vulndetails',

        # Give a scan result ID to see only that scan; leave it out for cumulative
        [string]$ScanResultId
    )
    $filters = foreach ($name in $Filter.Keys) {
        @{ filterName = $name; operator = '='; value = [string]$Filter[$name] }
    }
    $body = @{
        type        = 'vuln'
        sourceType  = 'cumulative'
        startOffset = 0
        endOffset   = 1000
        query       = @{ type = 'vuln'; tool = $Tool; filters = @($filters) }
    }
    if ($ScanResultId) {
        $body.sourceType = 'individual'
        $body.scanID = $ScanResultId
        $body.view = 'all'
    }
    (Invoke-AcasApi -Path analysis -Method POST -Body $body).results
}

function ConvertFrom-AcasTime {
    param([Parameter(Mandatory)][string]$UnixTime)
    [DateTimeOffset]::FromUnixTimeSeconds([int64]$UnixTime).LocalDateTime
}
```

## Lab

1. List the scan results. What's the ID of the newest one, and how many hosts did it scan?
2. Run the IP Summary. Which host has the most high and critical findings?
3. Show the five most severe findings on LAB-WEB01, with the raw `Invoke-RestMethod` call.
4. Load the helpers from `C:\Lab\Scripts\day-02-AcasHelpers.ps1`, and repeat step 3 with `Get-AcasVuln`.
5. Use `Get-AcasVuln -Tool sumid` to see the Vulnerability Summary. Which plugin is on the most hosts?
6. Look at the newest scan result on its own: `Get-AcasVuln -ScanResultId <id>`. Is LAB-SQL01 in it?
7. Look at LAB-SQL01 in the cumulative view, and turn its `lastSeen` into a date with `ConvertFrom-AcasTime`. When was it last scanned? Keep the answer: Day 3 explains it.

## Check yourself

1. When do you use the cumulative view, and when one scan result?

    ??? question "Answer"
        Cumulative for the current picture of each host. One scan result (individual) to show exactly what a particular scan found, such as proof after a fix.

2. Why does the analysis body need `ConvertTo-Json -Depth 6`?

    ??? question "Answer"
        The filters sit deeper than the default depth of 2, so without it they're flattened to text and the API rejects the request.

3. What does a list request like `/rest/scanResult` return if you don't ask for fields?

    ??? question "Answer"
        Only the ID, name and description of each item.

4. Which analysis tool gives one row per host with counts by severity?

    ??? question "Answer"
        IP Summary, `sumip` in the API.
