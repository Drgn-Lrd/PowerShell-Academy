# Day 10: Logging and log analysis

**Goal:** know what each W3C log field tells you, set logging the way investigations and assessors need it, and answer real questions (slowest pages, busiest clients, errors by URL) from many servers' logs at once.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### The W3C fields

Each IIS log starts with a `#Fields:` line that names the columns, in order. The lab servers log these:

| Field | Means |
| --- | --- |
| `date`, `time` | When the request **finished**, in **UTC** by default |
| `s-ip`, `s-port` | The server's address and the site's port |
| `cs-method`, `cs-uri-stem`, `cs-uri-query` | `GET`, the path, and the query string |
| `cs-username` | The authenticated user, or `-` for anonymous |
| `c-ip` | The client's address (behind a load balancer or proxy, often the balancer's) |
| `cs(User-Agent)`, `cs(Referer)` | The browser or tool, and the page that linked here |
| `sc-status`, `sc-substatus`, `sc-win32-status` | The result (Day 1) |
| `time-taken` | Milliseconds from first byte received to last byte sent |

Read the `#Fields:` line every time rather than assuming the order: a server with different settings writes different columns, and the line can change partway through a file.

### UTC, rollover and custom fields

- **UTC:** IIS writes `date` and `time` in UTC, whatever the server's time zone. Convert before you compare with an event log or a user's report ("about 9 AM" Eastern is 14:00 UTC in winter).
- **Rollover:** a new file each day by default (`u_exYYMMDD.log`), rolled over at midnight UTC unless `localTimeRollover` is on.
- **Custom fields:** behind a load balancer, `c-ip` is the balancer. Add a custom field for the `X-Forwarded-For` header to see the real client.
- **Retention:** logs grow without limit. Keep them as long as your policy says (the cleanup script from Beginner Day 18 does this) and no longer, and keep copies somewhere central if investigations need them.

### Questions at scale

A log line becomes an object with `ConvertFrom-Csv -Delimiter ' ' -Header <the field names>`, once you drop the `#` lines. After that, every question is `Group-Object`, `Measure-Object` and `Sort-Object`:

- **Slowest pages:** group by `cs-uri-stem`, average `time-taken`, sort descending.
- **Busiest clients:** group by `c-ip`, sort by count.
- **Errors by URL:** filter `sc-status -ge 500`, group by path.

For two servers, read both servers' logs into one list and add a `Server` property to each line, so every answer can say which server.

### Big logs

`Get-Content` on a 2 GB log is slow and uses a lot of memory. For big files read with `Get-Content -ReadCount 1000`, filter early with `Select-String` before converting, or use Log Parser on your own machine. The method is the same; only the tool changes.

!!! example "Three ways"
    Finding the slowest pages:

    - **Click:** open the log in a text editor and search for big numbers at the end of lines. Fine for one line, useless for a day.
    - **Command:** `ConvertFrom-Csv`, then `Group-Object` and `Measure-Object -Average` on `time-taken`, for one file.
    - **At scale:** today's example script, which reads a day's logs from every web server and reports the top pages and clients with the server name on each line.

!!! abstract "Ticket it"
    Answer a performance or traffic question with the files you read (server, site, date), the time range in UTC and local time, and the result table. "The export page averages 6 seconds on both servers, from yesterday's logs" is a finding someone can act on.

!!! success "Name it"
    Read every server behind the load balancer, by name. A slow page that only shows on one server points at that server; one that shows on both points at the app.

!!! warning "Security"
    Logs hold client addresses, user names and sometimes query strings with personal or sensitive data. Copy them only where they're allowed to go, and don't paste log lines into tools outside the approved ones.

## Try it

Two days ago's log for LabApp on LAB-WEB01: the fields and the first lines.

```powershell
$file = "C:\inetpub\logs\LogFiles\W3SVC2\u_ex$((Get-Date).AddDays(-2).ToString('yyMMdd')).log"
$lines = Get-Content -Path $file
$lines | Select-Object -First 6
```

Turn it into objects, using the `#Fields:` line for the names:

```powershell
$fields = ($lines | Where-Object { $_ -like '#Fields:*' } | Select-Object -Last 1) -replace '^#Fields:\s*', '' -split ' '
$log = $lines | Where-Object { $_ -notlike '#*' } | ConvertFrom-Csv -Delimiter ' ' -Header $fields
$log.Count
$log | Select-Object -First 2 -Property time, cs-uri-stem, c-ip, sc-status, time-taken
```

Slowest pages, by average time taken:

```powershell
$log | Group-Object -Property cs-uri-stem | ForEach-Object {
    [pscustomobject]@{
        Page      = $_.Name
        Requests  = $_.Count
        AverageMs = [math]::Round(($_.Group | Measure-Object -Property time-taken -Average).Average)
    }
} | Sort-Object -Property AverageMs -Descending | Select-Object -First 5
```

Busiest clients:

```powershell
$log | Group-Object -Property c-ip | Sort-Object -Property Count -Descending | Select-Object -First 3 -Property Count, Name
```

## Example script

```powershell
<#
    IIS Day 10 example: one day's LabApp logs from every web server, as one report.

    Reads each server's log for the day through the admin share, adds the server
    name to every line, and prints the slowest pages, the busiest clients and
    the errors by URL.
#>
param(
    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02'),
    [datetime]$Date = (Get-Date).AddDays(-2),
    [int]$Top = 5
)

$all = foreach ($server in $ComputerName) {
    $file = "\\$server\C$\inetpub\logs\LogFiles\W3SVC2\u_ex$($Date.ToString('yyMMdd')).log"
    if (-not (Test-Path -Path $file)) { Write-Warning "$server : no log for $($Date.ToString('yyyy-MM-dd'))"; continue }
    $lines = Get-Content -Path $file
    $fields = ($lines | Where-Object { $_ -like '#Fields:*' } | Select-Object -Last 1) -replace '^#Fields:\s*', '' -split ' '
    $lines | Where-Object { $_ -notlike '#*' } | ConvertFrom-Csv -Delimiter ' ' -Header $fields |
        Select-Object -Property @{ Name = 'Server'; Expression = { $server } }, *
}

"Requests read: $(@($all).Count) from $($ComputerName -join ', ')"
''
'Slowest pages (average ms):'
$all | Group-Object -Property cs-uri-stem | ForEach-Object {
    [pscustomobject]@{ Page = $_.Name; Requests = $_.Count; AverageMs = [math]::Round(($_.Group | Measure-Object -Property time-taken -Average).Average) }
} | Sort-Object -Property AverageMs -Descending | Select-Object -First $Top | Format-Table -AutoSize

'Busiest clients:'
$all | Group-Object -Property c-ip | Sort-Object -Property Count -Descending | Select-Object -First $Top -Property Count, Name | Format-Table -AutoSize

'Errors (500 and up) by server and page:'
$all | Where-Object { [int]$_.'sc-status' -ge 500 } | Group-Object -Property Server, cs-uri-stem | Select-Object -Property Count, Name | Format-Table -AutoSize
```

## Lab

1. Read the first lines of two days ago's LabApp log on LAB-WEB01. Which field is the time taken, and in what unit?
2. Turn the log into objects with the `#Fields:` line. How many requests?
3. Find the five slowest pages. Which one stands out, and by how much?
4. Find the busiest clients. What would you check about the top one?
5. The first request in the log has a `time` in UTC. What was the local time on the server?
6. Run the example script (`C:\Lab\Scripts\day-10-Get-LogReport.ps1`) for both servers. Is the slow page slow on both? What does that tell you?
7. Read LabApp's log settings: `Get-WebConfigurationProperty -PSPath MACHINE/WEBROOT/APPHOST -Filter system.applicationHost/sites/siteDefaults/logFile -Name logExtFileFlags`. Are any fields your STIG requires missing?
8. Write the ticket note for the slow page: the files read, the time range, and the table, ready for the app team.

## Check yourself

1. What time zone are IIS log times in by default?

    ??? question "Answer"
        UTC, whatever the server's own time zone.

2. Why read the `#Fields:` line instead of assuming the column order?

    ??? question "Answer"
        Servers with different settings write different columns, and the line can change within a file.

3. Behind a load balancer, why might every request show the same `c-ip`?

    ??? question "Answer"
        It's the balancer's address. Log the X-Forwarded-For header in a custom field to see the real client.

4. A page is slow on both servers. Where do you look next?

    ??? question "Answer"
        At the app or what it depends on (like the database), since both servers show it.
