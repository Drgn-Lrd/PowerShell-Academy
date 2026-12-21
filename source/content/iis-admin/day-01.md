# Day 1: How IIS handles a request

**Goal:** follow a request through HTTP.sys, WAS, the worker process, modules and handlers, and use the status code, substatus and Windows error code to tell which step failed.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### The path of a request

When a browser asks `http://lab-web01:8080/reports/`, several parts of Windows and IIS take turns:

1. **HTTP.sys** is a driver in the Windows kernel. It owns the ports (80, 443, 8080), matches the request to a site by its **binding** (IP, port and host name), and puts it in that site's app pool **queue**. It can answer some errors by itself, without IIS ever seeing the request.
2. **WAS** (Windows Process Activation Service) and **W3SVC** (the World Wide Web Publishing Service) read the configuration and start **worker processes** when they're needed.
3. A **worker process**, `w3wp.exe`, runs one **app pool**. It picks the request up from the queue.
4. Inside the worker, **modules** run in order: authentication, authorization, request filtering, URL rewrite, logging and so on. Each can stop the request.
5. One **handler** produces the response: the static file handler for `.htm` and `.png`, ASP.NET for application pages, and so on.

### Which step failed?

The status code says roughly where it went wrong, and the **substatus** and **Windows error code** in the IIS log say exactly:

| You see | Where it failed | Usual cause |
| --- | --- | --- |
| 503 Service Unavailable | HTTP.sys: no worker to give the request to | The app pool is stopped, often disabled by rapid-fail protection after repeated crashes |
| 500.19 | A module reading the configuration | A `web.config` that isn't valid XML, or that uses a section that's locked or not installed |
| 401.x | Authentication | Wrong or missing credentials, or the wrong authentication method |
| 403.x | Authorization or request filtering | No permission, or a blocked file type or verb |
| 404.0 | The handler: no such file | A typo in the link, or a file that wasn't deployed |
| 500.0 | The application | An error in the app's own code |

The log line has all three numbers: `sc-status`, `sc-substatus` and `sc-win32-status`. A 500 with substatus 19 and Windows error 13 means "the configuration data is invalid", which sends you straight to the `web.config`.

### Where to look

- **The IIS log** for the site (`C:\inetpub\logs\LogFiles\W3SVC<site ID>`): one line per request, with the three numbers.
- **The System event log**, source **WAS**: app pools starting, crashing and being disabled.
- **The HTTP.sys error log** (`C:\Windows\System32\LogFiles\HTTPERR`): errors HTTP.sys answered by itself, like 503s when no worker was there. They never reach the site's log.

!!! example "Three ways"
    Finding why a site returns an error:

    - **Click:** browse to the site on the server itself (IIS shows detailed errors to local requests by default), and open IIS Manager > Application Pools to see each pool's state.
    - **Command:** `Invoke-WebRequest` for the status, the IIS log for substatus and Windows error, and `Get-WinEvent` for WAS events.
    - **At scale:** the same checks on every web server, so you see whether one server or all of them have the problem.

!!! abstract "Ticket it"
    The URL, the status with its substatus and Windows error code (`500.19, win32 13`), the log line copied as text, the server name, and the time. "The site is broken" can't be checked; "LabApp on LAB-WEB02 returns 503, LabAppPool stopped after WAS 5002 at 06:14" can.

!!! success "Name it"
    Load-balanced servers often fail differently. Test each server by name (`http://lab-web01:8080/`, `http://lab-web02:8080/`), not just the shared name users type.

!!! warning "Security"
    Detailed error pages show paths, configuration and code. Keep them to local requests only (the default, `DetailedLocalOnly`), and never turn detailed errors on for everyone to debug a production site.

## Try it

Each lab web server's LabApp site:

```powershell
foreach ($server in 'lab-web01', 'lab-web02') {
    try {
        $r = Invoke-WebRequest -Uri "http://$($server):8080/"
        "$server : $($r.StatusCode)"
    }
    catch { "$server : $($_.Exception.Message)" }
}
```

A 503 from LAB-WEB02. Is its app pool running?

```powershell
Invoke-Command -ComputerName LAB-WEB02 -ScriptBlock { Get-IISAppPool | Select-Object -Property Name, State }
```

Why did it stop? WAS wrote it in the System log:

```powershell
Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-WAS' } -ComputerName LAB-WEB02 -MaxEvents 3 |
    Format-List -Property TimeCreated, Id, Message
```

LAB-WEB01's reports page and a missing file:

```powershell
foreach ($path in '/reports/', '/missing.png') {
    try { (Invoke-WebRequest -Uri "http://lab-web01:8080$path").StatusCode }
    catch { "$path : $($_.Exception.Message)" }
}
```

The status codes don't say why. The IIS log does: status, substatus and Windows error code on each line.

```powershell
$log = "C:\inetpub\logs\LogFiles\W3SVC2\u_ex$(Get-Date -Format 'yyMMdd').log"
Get-Content -Path $log | Where-Object { $_ -notlike '#*' } | Select-Object -Last 6
```

Read the log as objects, using the `#Fields` line for the column names:

```powershell
$lines = Get-Content -Path $log
$fields = ($lines | Where-Object { $_ -like '#Fields:*' } | Select-Object -Last 1) -replace '^#Fields:\s*', ''
$lines | Where-Object { $_ -notlike '#*' } |
    ConvertFrom-Csv -Delimiter ' ' -Header ($fields -split ' ') |
    Group-Object -Property 'sc-status', 'sc-substatus', 'sc-win32-status' |
    Select-Object -Property Count, Name
```

## Example script

```powershell
<#
    IIS Day 1 example: which step failed? Status, substatus and Windows error.

    Reads a site's IIS log for today and groups the requests by status,
    substatus and Windows error code, with what each usually means and an
    example URL, worst first. For another server, point -LogRoot at its
    admin share: \\LAB-WEB02\C$\inetpub\logs\LogFiles
#>
param(
    # The site's ID: its logs are in W3SVC<ID>
    [int]$SiteId = 2,

    [datetime]$Date = (Get-Date),

    [string]$LogRoot = 'C:\inetpub\logs\LogFiles'
)

$log = Join-Path -Path $LogRoot -ChildPath "W3SVC$SiteId\u_ex$($Date.ToString('yyMMdd')).log"
if (-not (Test-Path -Path $log)) { throw "No log for site $SiteId on $($Date.ToShortDateString()): $log" }

$lines = Get-Content -Path $log
$fields = ($lines | Where-Object { $_ -like '#Fields:*' } | Select-Object -Last 1) -replace '^#Fields:\s*', ''
$rows = $lines | Where-Object { $_ -notlike '#*' } | ConvertFrom-Csv -Delimiter ' ' -Header ($fields -split ' ')

$meaning = @{
    '200.0'  = 'OK'
    '304.0'  = 'Not modified (the browser had it already)'
    '401.2'  = 'Authentication: no credentials sent, or the wrong method'
    '403.14' = 'Directory listing denied, and no default document'
    '404.0'  = 'Handler: no such file'
    '500.0'  = 'The application threw an error'
    '500.19' = 'Configuration: web.config is invalid or uses a locked section'
    '503.0'  = 'No worker: the app pool is stopped'
}

$rows | Group-Object -Property 'sc-status', 'sc-substatus', 'sc-win32-status' | ForEach-Object {
    $first = $_.Group[0]
    $code = "$($first.'sc-status').$($first.'sc-substatus')"
    [pscustomobject]@{
        Status  = "$code (win32 $($first.'sc-win32-status'))"
        Count   = $_.Count
        Meaning = if ($meaning.ContainsKey($code)) { $meaning[$code] } else { 'Look it up' }
        Example = $first.'cs-uri-stem'
    }
} | Sort-Object -Property Status -Descending
```

## Lab

1. Request LabApp on both web servers. Which one fails, and with what status?
2. Check the app pools on that server, and read its WAS events. What happened, and in what order?
3. On LAB-WEB01, request `/reports/` and `/missing.png`. What does each return?
4. Read today's IIS log for site 2 on LAB-WEB01. What substatus and Windows error code go with each failure?
5. Run the example script (`C:\Lab\Scripts\day-01-Get-StatusSummary.ps1`). Match each line to the step in Read that failed.
6. Run it for LAB-WEB02: `C:\Lab\Scripts\day-01-Get-StatusSummary.ps1 -LogRoot '\\LAB-WEB02\C$\inetpub\logs\LogFiles'`. Why aren't the 503s in its site log? (Think about who answered them.)
7. Write the ticket note for one failure: URL, server, status with substatus and Windows error, the log line, and which step failed.

## Check yourself

1. Which part of Windows answers a request when an app pool is stopped, and what status does it send?

    ??? question "Answer"
        HTTP.sys, with 503 Service Unavailable. The request never reaches a worker process.

2. What does a 500.19 tell you?

    ??? question "Answer"
        A module couldn't read the configuration: usually a web.config that isn't valid XML, or a locked or uninstalled section.

3. Where do you find errors HTTP.sys answered by itself?

    ??? question "Answer"
        In the HTTP.sys error log (C:\Windows\System32\LogFiles\HTTPERR), not the site's IIS log.

4. Which three log fields pin down a failure?

    ??? question "Answer"
        sc-status, sc-substatus and sc-win32-status.
