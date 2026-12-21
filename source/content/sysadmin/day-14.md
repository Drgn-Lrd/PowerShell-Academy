# Day 14: IIS troubleshooting

**Goal:** read IIS logs and HTTP status codes to find what's failing, know when Failed Request Tracing helps, and choose between recycling an app pool and running iisreset.

**Time:** about 20 minutes reading, 30 minutes lab.

## Read

### Status codes tell you where to look

Every request IIS answers gets a status code, and for errors a **substatus** that narrows it down. The ones you'll see most:

| Code | Means | Look at |
| --- | --- | --- |
| 200 | OK | Nothing to fix |
| 301, 302 | Redirect | Usually fine; loops are a config problem |
| 401 | Not authenticated (401.1 bad login, 401.2 no allowed method) | Authentication settings, the user's account |
| 403 | Forbidden (403.14 no default document and no directory browsing) | Permissions, default document |
| 404 | Not found (404.0 missing file, 404.3 no handler for the file type) | The path, the folder, MIME types |
| 500 | Server error (**500.19 config error**, 500.0 the app threw an error) | web.config, the app's own logs |
| 502, 503 | Bad gateway, **service unavailable** (503 often means the app pool is stopped) | The app pool state, System log events 5002 and 5011 |

A **500.19** is IIS saying "I couldn't read the configuration for this folder": usually a mistyped or broken web.config, sometimes a setting the server doesn't have the module for.

### IIS logs

Each site logs every request to `C:\inetpub\logs\LogFiles\W3SVC<site ID>\u_exYYMMDD.log` (W3SVC2 is site ID 2). The format is **W3C**: header lines starting with `#`, then one line per request, fields separated by spaces, in the order the `#Fields:` line lists them:

```{.powershell .no-try}
#Fields: date time s-ip cs-method cs-uri-stem cs-uri-query s-port cs-username c-ip cs(User-Agent) cs(Referer) sc-status sc-substatus sc-win32-status time-taken
```

`sc-status` and `sc-substatus` are the status code and substatus; `cs-uri-stem` is the page asked for; `time-taken` is in milliseconds. Times are in **UTC** by default, not the server's local time: remember that when you build a timeline (Day 6).

Two ways to read them in PowerShell:

```{.powershell .no-try}
Select-String -Path $log -Pattern ' 500 '                       # quick: lines with a 500
Get-Content $log | Where-Object { $_ -notmatch '^#' } |
    ConvertFrom-Csv -Delimiter ' ' -Header date, time, sip, method, uri, query, port, user, cip, agent, referer, status, substatus, win32, taken
```

The second gives objects, so you can group and count: "which page, which status, how many times".

### Failed Request Tracing (FREB)

When the log says *that* a request failed but not *why*, **Failed Request Tracing** records everything IIS did for matching requests: every module, every setting read, the exact error. It needs the **Tracing** role service (`Web-Http-Tracing`, Day 7). In IIS Manager: the site > **Failed Request Tracing Rules** > Add (for example, status code 500), then enable tracing for the site. The traces land as XML files in `C:\inetpub\logs\FailedReqLogFiles`. Turn it off when you're done: it writes a lot.

### Recycle the pool, or iisreset?

- **Recycle an app pool** (`Restart-WebAppPool`, or Recycle in IIS Manager) starts fresh worker processes for that pool. Other sites keep running, and IIS finishes requests in progress first. This is usually the right move after a config change or a stuck app.
- **iisreset** stops and starts all of IIS on the server: every site goes down for a moment and requests in progress are cut off. Keep it for when IIS itself is stuck, or a change needs it, and say so in the ticket.
- A **stopped** pool (503 errors) needs `Start-WebAppPool`, and first a look at *why* it stopped (Day 20).

A config mistake doesn't need either: fix the web.config and IIS picks the change up on the next request.

!!! abstract "Ticket it"
    Paste the log lines that show the error (status, substatus, page and time, as text), the cause, the exact fix, and the request that proves it now returns 200. Say whether you recycled a pool or reset IIS, and why.

!!! success "Name it"
    Check every server in the group. The broken web.config on one web server and the good one on the other is a common pattern: comparing them by name is often the fastest fix.

!!! warning "Security"
    `errorMode="Detailed"` shows full error pages (with paths and config) to anyone. It's useful on a lab server and while you troubleshoot, but production should show detailed errors only to local requests. Turn tracing off when you're done.

## Try it

Users say the reports page on LAB-WEB01 fails. What does it return?

```powershell
try { Invoke-WebRequest -Uri http://lab-web01:8080/reports/ -UseBasicParsing }
catch { $_.Exception.Message }
```

Find today's log for LabApp (site ID 2) and the failing lines:

```powershell
$log = Get-ChildItem -Path C:\inetpub\logs\LogFiles\W3SVC2 | Sort-Object -Property LastWriteTime | Select-Object -Last 1
$log.Name
Select-String -Path $log.FullName -Pattern ' 500 '
```

Turn the log into objects and count the errors by page and substatus:

```powershell
$rows = Get-Content -Path $log.FullName | Where-Object { $_ -notmatch '^#' } |
    ConvertFrom-Csv -Delimiter ' ' -Header date, time, sip, method, uri, query, port, user, cip, agent, referer, status, substatus, win32, taken
$rows | Where-Object status -ne 200 | Group-Object -Property status, substatus, uri | Select-Object -Property Count, Name
```

A 500.19 is a configuration error. Does the reports folder's web.config even load as XML?

```powershell
[xml](Get-Content -Path C:\inetpub\LabApp\reports\web.config -Raw)
```

The same page works on LAB-WEB02. Compare the two files:

```powershell
Compare-Object -ReferenceObject (Get-Content -Path C:\inetpub\LabApp\reports\web.config) -DifferenceObject (Get-Content -Path \\LAB-WEB02\C$\inetpub\LabApp\reports\web.config)
```

## Example script

```powershell
<#
    Sysadmin Day 14 example: summarize the errors in an IIS log.

    Reads the newest log for a site (by site ID), keeps the requests that
    didn't return 2xx or 3xx, and counts them by status, substatus and
    page. Paste the result into the ticket as text.
#>
param(
    [int]$SiteId = 2,

    [string]$LogRoot = 'C:\inetpub\logs\LogFiles'
)

$folder = Join-Path -Path $LogRoot -ChildPath "W3SVC$SiteId"
$log = Get-ChildItem -Path $folder -Filter *.log | Sort-Object -Property LastWriteTime | Select-Object -Last 1

# The #Fields: line lists the columns, so read it instead of assuming.
$fieldsLine = Get-Content -Path $log.FullName | Where-Object { $_ -like '#Fields:*' } | Select-Object -First 1
$header = $fieldsLine.Substring(9).Trim() -split ' '

$errors = Get-Content -Path $log.FullName | Where-Object { $_ -notmatch '^#' } |
    ConvertFrom-Csv -Delimiter ' ' -Header $header |
    Where-Object { [int]$_.'sc-status' -ge 400 }

Write-Output "Log: $($log.FullName), $($errors.Count) error requests"
$errors | Group-Object -Property 'sc-status', 'sc-substatus', 'cs-uri-stem' |
    Sort-Object -Property Count -Descending |
    Select-Object -Property Count, Name
```

!!! example "Three ways"
    Finding why a page fails:

    - **Click:** open the log in a text editor, the detailed error page in a browser on the server, and Failed Request Tracing in IIS Manager.
    - **Command:** `Select-String` for the status code, `[xml]` to test a web.config, `Compare-Object` against a working server.
    - **At scale:** a log summary like the example, run on every web server, to see whether one server or all of them are failing.

!!! info "Automate it"
    The error summary, run every morning on each web server and saved, shows a new 500 or 404 pattern on the day it starts, often before users report it.

## Lab

1. Run the first **Try it** block. What status does the reports page return?
2. Find the failing lines in the log. What are the status and substatus, and which pages fail?
3. Run the grouping block. How many requests failed, and which page fails most?
4. Load the web.config as XML. What does the error say is wrong?
5. Compare it with LAB-WEB02's. What's the one difference?
6. Fix it: keep a copy, copy the good file from LAB-WEB02, test the XML, and check the page:

    ```powershell
    Copy-Item -Path C:\inetpub\LabApp\reports\web.config -Destination C:\inetpub\LabApp\reports\web.config.bad
    Copy-Item -Path \\LAB-WEB02\C$\inetpub\LabApp\reports\web.config -Destination C:\inetpub\LabApp\reports\web.config
    [xml](Get-Content -Path C:\inetpub\LabApp\reports\web.config -Raw) | Out-Null
    (Invoke-WebRequest -Uri http://lab-web01:8080/reports/ -UseBasicParsing).StatusCode
    ```

7. Run the example script (`C:\Lab\Scripts\day-14-Get-IisErrorSummary.ps1`). Did the fix need a recycle or an iisreset? Why not?
8. Write the ticket note: log lines, cause, fix, proof, and the server.

## Check yourself

1. What does a 500.19 mean, and where do you look first?

    ??? question "Answer"
        IIS couldn't read the configuration for that folder. Look at the web.config files for the site and that folder.

2. What does a 503 usually mean on IIS?

    ??? question "Answer"
        The app pool is stopped (often disabled after repeated failures). Check its state and the System log for events 5002 and 5011.

3. What time zone are IIS log times in by default?

    ??? question "Answer"
        UTC, not the server's local time.

4. When is recycling a pool better than iisreset?

    ??? question "Answer"
        Almost always: it restarts only that pool's worker processes, finishes requests in progress, and leaves other sites alone. iisreset stops all of IIS.
