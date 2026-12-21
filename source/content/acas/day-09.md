# Day 9: Filters and the analysis tools

**Goal:** narrow thousands of findings to the ones a question is about, with filters and the right analysis tool, and export them for a ticket.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### Start with the question

Every analysis starts with a question, and the question picks the filters:

| Question | Filters |
| --- | --- |
| What's critical or high? | Severity = Critical, High |
| What's been open more than 30 days? | First seen: older than 30 days |
| What's current? | Last seen: within the last 7 days |
| What can be exploited? | Exploit available = Yes |
| Where is this one plugin? | Plugin ID |
| What's on this server? | DNS name or IP address |
| What does this notice cover? | Cross reference (IAVA) or CVE |

Combine them: "critical and high, open more than 30 days, on the web servers" is three filters.

### Then pick the tool

- **IP Summary** (`sumip`) for "which servers are worst?"
- **Vulnerability Summary** (`sumid`) for "which problems are most widespread?" Fix one widespread plugin and many hosts get better at once.
- **Vulnerability List / Detail** (`listvuln`, `vulndetails`) for "show me each one," with evidence.

### Date filters

In the API, date filters take a range of days: `0:7` means last seen within the past 7 days, `30:all` means first seen 30 or more days ago. In the console it's the same idea in a picker.

A common mistake is to filter on last seen when you mean first seen. "Older than 30 days" for a finding that's still open is about **first seen**. "Old" last seen means **stale**.

### Export

The console exports any analysis to CSV or PDF. With the API you build the CSV yourself with `Export-Csv`, choosing the columns, which makes it the same every time. Name exports with the date and what they hold, keep them with the ticket, and remember they're sensitive (Day 1).

!!! example "Three ways"
    Critical and high findings open more than 30 days:

    - **Click:** Analysis > Vulnerabilities, filters **Severity** = Critical, High and **Vulnerability Discovered** = more than 30 days ago, then Export.
    - **Command:** `Get-AcasVuln -Filter @{ severity = '3,4'; firstSeen = '30:all' }` and `Export-Csv`.
    - **At scale:** today's example script, run on a schedule, writes the same dated CSV every week for the review meeting.

!!! abstract "Ticket it"
    Attach the export, and write the filters you used in the note: "Cumulative, severity Critical and High, first seen 30 or more days ago, run Dec 19 at 9:15." Someone else should be able to run the same query and get the same answer.

!!! success "Name it"
    An export is a list of host names and findings. Use it as the ticket's checklist: one line per host and plugin, ticked off as each is fixed and verified.

!!! info "Automate it"
    The weekly "what's overdue" list is the same filters every week. As a script it takes seconds and never forgets a filter.

!!! warning "Security"
    Exports leave Tenable.sc's access controls behind. Store them only where the same people can see them (the ticket, an approved share), and delete working copies when the ticket closes.

## Try it

```powershell
. C:\Lab\Scripts\day-02-AcasHelpers.ps1
```

Critical and high, everywhere:

```powershell
Get-AcasVuln -Filter @{ severity = '3,4' } |
    Select-Object -Property dnsName, pluginID, pluginName, @{ Name = 'Severity'; Expression = { $_.severity.name } }
```

Now only the ones open 30 days or more:

```powershell
Get-AcasVuln -Filter @{ severity = '3,4'; firstSeen = '30:all' } |
    Select-Object -Property dnsName, pluginID, @{ Name = 'Days'; Expression = { ((Get-Date) - (ConvertFrom-AcasTime $_.firstSeen)).Days } }
```

And which hosts haven't been seen in two weeks (stale):

```powershell
Get-AcasVuln -Tool sumip -Filter @{ lastSeen = '14:all' } | Select-Object -Property dnsName, ip
```

The most widespread problems:

```powershell
Get-AcasVuln -Tool sumid -Filter @{ severity = '2,3,4' } |
    Select-Object -Property pluginID, name, @{ Name = 'Severity'; Expression = { $_.severity.name } }, hostTotal
```

Export the overdue list:

```powershell
$file = "C:\Lab\ACAS\Exports\overdue-high-$(Get-Date -Format 'yyyy-MM-dd').csv"
Get-AcasVuln -Filter @{ severity = '3,4'; firstSeen = '30:all' } |
    Select-Object -Property dnsName, ip, pluginID, pluginName, @{ Name = 'Severity'; Expression = { $_.severity.name } }, port, solution |
    Export-Csv -Path $file -NoTypeInformation
Import-Csv -Path $file | Select-Object -Property dnsName, pluginID, Severity
```

## Example script

```powershell
<#
    ACAS Day 9 example: export findings open longer than a limit.

    Writes a dated CSV of findings at or above a severity that were first
    seen more than -Days ago, with the age in days and whether the host's
    last scan is current. Prints a short summary by host.
#>
param(
    [int]$Days = 30,

    # 3 = High and Critical
    [ValidateRange(1, 4)]
    [int]$MinSeverity = 3,

    [string]$Folder = 'C:\Lab\ACAS\Exports'
)

. C:\Lab\Scripts\day-02-AcasHelpers.ps1

$rows = Get-AcasVuln -Filter @{ severity = ($MinSeverity..4) -join ','; firstSeen = "$($Days):all" }

$report = foreach ($f in $rows) {
    $lastSeen = ConvertFrom-AcasTime $f.lastSeen
    [pscustomobject]@{
        Host      = $f.dnsName
        IP        = $f.ip
        Plugin    = $f.pluginID
        Name      = $f.pluginName
        Severity  = $f.severity.name
        DaysOpen  = ((Get-Date) - (ConvertFrom-AcasTime $f.firstSeen)).Days
        LastSeen  = $lastSeen.ToString('yyyy-MM-dd')
        Current   = ((Get-Date) - $lastSeen).Days -le 8
        Solution  = $f.solution
    }
}

$file = Join-Path -Path $Folder -ChildPath "open-over-$Days-days-$(Get-Date -Format 'yyyy-MM-dd').csv"
$report | Export-Csv -Path $file -NoTypeInformation
"Saved $(@($report).Count) findings to $file"
$report | Group-Object -Property Host | Select-Object -Property Name, Count
```

## Lab

1. List every critical and high finding. How many are there, and on which hosts?
2. Narrow it to the ones first seen 30 or more days ago. Which is the oldest?
3. Find the hosts whose last scan is more than 14 days old. Why is that host stale? (Day 3.)
4. Run the Vulnerability Summary for medium and up. Which plugin would fix the most hosts at once?
5. Export the overdue list to a dated CSV and read it back.
6. Run the example script (`C:\Lab\Scripts\day-09-Export-AgedFindings.ps1`). Which findings does it mark as not current?
7. Write the ticket note for the export: the filters, the time you ran it, and the file name.

## Check yourself

1. You want findings that have been open more than 30 days. First seen or last seen?

    ??? question "Answer"
        First seen, 30 or more days ago. An old last seen means stale, not overdue.

2. Which tool answers "which problem is on the most hosts?"

    ??? question "Answer"
        Vulnerability Summary, `sumid` in the API.

3. What does the date filter `0:7` on last seen mean?

    ??? question "Answer"
        Last seen within the past 7 days: current results.

4. Why write the filters in the ticket note?

    ??? question "Answer"
        So someone else can run the same query and get the same answer.
