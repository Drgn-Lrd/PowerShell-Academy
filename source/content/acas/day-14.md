# Day 14: Reports, dashboards and POA&Ms

**Goal:** give managers and system owners the numbers they ask for, built from scan data you can trace, and write a POA&M entry for a finding that can't be fixed yet.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### Who reads what

- **Managers** want the shape: how many open criticals and highs, how old, going up or down, and what's overdue.
- **System owners** want their servers: what's open on each, what to fix first, and what's waiting on them.
- **Assessors** want evidence: which servers were scanned, with credentials, when, and what was found, fixed and accepted, with the reasons.

One report rarely serves all three. Keep each short, and say on it where the numbers came from (the query and the time).

### The numbers people ask for

- **Open findings by severity**, per server and in total.
- **Age:** how long criticals and highs have been open (first seen), in buckets like 0 to 30, 31 to 90, over 90 days.
- **Coverage:** how many servers in the inventory were scanned in the last week, and how many of those were credentialed. This is the number that makes the rest believable.
- **Trend:** the same numbers last week and last month. Tenable.sc's dashboards and trend charts do this from its stored data.

Every number should be something you can get again from Tenable.sc with the same query.

### POA&M

A **Plan of Action and Milestones** is the record of a weakness that won't be fixed right away: what it is, why it can't be fixed now, what's being done about it meanwhile, who owns it, the steps (milestones) with dates, and when it's expected to be done. Your organization keeps POA&Ms in its own system (often eMASS for DoD systems) with its own fields. The usual ones:

| Field | Example |
| --- | --- |
| Weakness | Plugin 57582, SSL self-signed certificate, LAB-SQL01 port 1433 |
| Source | ACAS scan result 1207 |
| Severity | Medium |
| Point of contact | Database team |
| Resources needed | A certificate from the CA; a maintenance window |
| Mitigation meanwhile | Port 1433 reachable only from the web servers |
| Milestones | Request cert by Jan 5; install in Jan 9 window; re-scan Jan 10 |
| Scheduled completion | Jan 10 |
| Status | Ongoing |

The accept risk rule the ISSM creates in Tenable.sc (Day 13) and the POA&M should point at each other: same finding, same end date.

!!! example "Three ways"
    A one-page summary of open findings by server:

    - **Click:** Tenable.sc **Reporting**, from a report template, or a dashboard's IP Summary and age components, exported as PDF.
    - **Command:** `Get-AcasVuln -Tool sumip` and the age of each high and critical finding, into `ConvertTo-Html`.
    - **At scale:** today's example script on a schedule, saved with the date in the name, so every week's report is built the same way.

!!! abstract "Ticket it"
    Attach the report to the review ticket with the time it was run. A POA&M entry names the ticket, and the ticket names the POA&M.

!!! success "Name it"
    A total is only as good as its list. Put the server names in the report, including the ones that weren't scanned or weren't credentialed, so a missing server can't hide in a total.

!!! info "Automate it"
    A weekly report built by hand differs a little every week. Built by a script, it's comparable week to week, and the trend means something.

!!! warning "Security"
    Reports gather a whole network's weaknesses in one file. Mark them as your organization requires, share them only with people who need them, and don't post them anywhere wider.

## Try it

```powershell
. C:\Lab\Scripts\day-02-AcasHelpers.ps1
```

Open findings by server:

```powershell
Get-AcasVuln -Tool sumip |
    Select-Object -Property dnsName, severityCritical, severityHigh, severityMedium
```

The age of every high and critical, in buckets:

```powershell
Get-AcasVuln -Filter @{ severity = '3,4' } |
    ForEach-Object {
        $days = ((Get-Date) - (ConvertFrom-AcasTime $_.firstSeen)).Days
        [pscustomobject]@{ Host = $_.dnsName; Plugin = $_.pluginID; Days = $days; Bucket = if ($days -le 30) { '0-30' } elseif ($days -le 90) { '31-90' } else { 'over 90' } }
    } | Group-Object -Property Bucket | Select-Object -Property Name, Count
```

Coverage: every server in the inventory, scanned in the last week, with credentials?

```powershell
$info = Get-AcasVuln -Filter @{ pluginID = '19506' }
foreach ($server in (Import-Csv -Path C:\Lab\ACAS\inventory.csv).Name) {
    $ip = (Resolve-DnsName -Name $server).IPAddress
    $row = $info | Where-Object ip -eq $ip
    [pscustomobject]@{
        Server       = $server
        ScannedWeek  = [bool]($row -and ((Get-Date) - (ConvertFrom-AcasTime $row.lastSeen)).Days -le 7)
        Credentialed = [bool]($row -and $row.pluginText -match 'Credentialed checks : yes')
    }
}
```

## Example script

```powershell
<#
    ACAS Day 14 example: a one-page HTML report of open findings.

    For every server in the inventory: scanned in the last week or not,
    credentialed or not, open findings by severity, and the oldest open high
    or critical. Saves a dated HTML file and says where the numbers came from.
#>
param(
    [string]$InventoryPath = 'C:\Lab\ACAS\inventory.csv',
    [string]$Folder = 'C:\Lab\ACAS\Exports'
)

. C:\Lab\Scripts\day-02-AcasHelpers.ps1

$info = Get-AcasVuln -Filter @{ pluginID = '19506' }
$high = Get-AcasVuln -Filter @{ severity = '3,4' }
$summary = Get-AcasVuln -Tool sumip

$rows = foreach ($server in (Import-Csv -Path $InventoryPath).Name) {
    $ip = (Resolve-DnsName -Name $server).IPAddress
    $scan = $info | Where-Object ip -eq $ip
    $counts = $summary | Where-Object ip -eq $ip
    $oldest = $high | Where-Object ip -eq $ip | ForEach-Object { ((Get-Date) - (ConvertFrom-AcasTime $_.firstSeen)).Days } | Measure-Object -Maximum
    [pscustomobject]@{
        Server        = $server
        'Scanned (7d)' = if ($scan -and ((Get-Date) - (ConvertFrom-AcasTime $scan.lastSeen)).Days -le 7) { 'Yes' } else { 'NO' }
        Credentialed  = if ($scan -and $scan.pluginText -match 'Credentialed checks : yes') { 'Yes' } else { 'NO' }
        Critical      = [int]$counts.severityCritical
        High          = [int]$counts.severityHigh
        Medium        = [int]$counts.severityMedium
        'Oldest high (days)' = [int]$oldest.Maximum
    }
}

$file = Join-Path -Path $Folder -ChildPath "acas-summary-$(Get-Date -Format 'yyyy-MM-dd').html"
$rows | ConvertTo-Html -Title 'ACAS summary' -PreContent "<h1>Open findings by server</h1><p>Cumulative data from the lab Tenable.sc, run $(Get-Date -Format 'yyyy-MM-dd HH:mm') by $env:USERNAME.</p>" |
    Set-Content -Path $file
"Saved $file"
$rows | Format-Table -AutoSize
```

## Lab

1. Show open findings by server. Which server has the most highs and criticals?
2. Bucket the highs and criticals by age. How many are over 90 days old?
3. Check coverage for every inventory server. Which one wasn't scanned in the last week, and why? (Day 3.) What does that do to the totals?
4. Run the example script (`C:\Lab\Scripts\day-14-New-FindingReport.ps1`) and read the HTML file it saved.
5. Fix the coverage gap (Day 3's asset list fix, then the weekly scan), and run the report again. What changed?
6. Write a POA&M entry for LAB-WEB01's LabZip finding, using the table in Read: the app owner's note is in `C:\Lab\ACAS\Notes\labzip-owner.txt`.
7. Say in two sentences, as you would to a manager, what the report shows.

## Check yourself

1. Why is coverage the number that makes the others believable?

    ??? question "Answer"
        Totals only count servers that were scanned with credentials. A server that wasn't scanned adds nothing to the totals, which makes them look better than they are.

2. Name four fields of a POA&M entry.

    ??? question "Answer"
        Any four: the weakness, source, severity, point of contact, resources needed, mitigation meanwhile, milestones, scheduled completion, status.

3. Why say on a report how the numbers were made?

    ??? question "Answer"
        So anyone can run the same query and get the same numbers, and so last week's and this week's can be compared.

4. How should a Tenable.sc accept risk rule and a POA&M relate?

    ??? question "Answer"
        They describe the same finding with the same end date, and each points to the other (and to the ticket).
