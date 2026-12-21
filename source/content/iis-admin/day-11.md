# Day 11: Failed Request Tracing and deeper troubleshooting

**Goal:** capture a Failed Request Trace for an error the logs can't explain, read it to find the module that failed, use the Windows events IIS and ASP.NET write, and know when (and how safely) to ask for a memory dump.

**Time:** about 20 minutes reading, 35 minutes lab.

## Read

### When the log isn't enough

The IIS log (Day 10) says a request got `500 0 0`. It doesn't say why. The detailed error page says more, but only to someone browsing on the server itself (`errorMode="DetailedLocalOnly"`, Day 7), and many errors never get that far. **Failed Request Tracing** (FREB, from its old name) records every step one request takes through IIS: each module, each notification, every header and status change, with timings. When a rule matches, IIS writes the whole story to an XML file.

### Two switches, then a rule

1. **The feature:** the Tracing role service (`Web-Http-Tracing`). Check it with `Get-WindowsFeature`.
2. **The site's switch:** `traceFailedRequestsLogging` on the site in applicationHost.config: `enabled`, the `directory` (default `%SystemDrive%\inetpub\logs\FailedReqLogFiles`), and `maxLogFiles` (default 50, the oldest are deleted).
3. **A rule:** under `system.webServer/tracing/traceFailedRequests` for the site. A rule has a **path** (`*`, `*.aspx`, `report.aspx`), what counts as failed (**status codes** like `500-599` or `401.3`, and/or **time taken** like `00:00:10` for slow requests), and which **providers and areas** to trace (WWW Server, ASP.NET, ISAPI Extension, at a verbosity).

Nothing is written until all three are in place and a request matches the rule.

### Reading a trace

Traces land in `...\FailedReqLogFiles\W3SVC<site ID>\fr000001.xml`, one file per failed request. On the server, opening one in a browser uses `freb.xsl` to show a readable page. From PowerShell, read it as XML: `failedRequest` holds the URL, status and time taken, and each `Event` has an `Opcode` (what happened) and `Data` items (the details).

The event that matters most is **`MODULE_SET_RESPONSE_ERROR_STATUS`**. Its data says:

| Data | Tells you |
| --- | --- |
| `ModuleName` | Which module set the error: IIS's own (`IIS Web Core`, `StaticFileModule`, `UrlRewriteModule`) or the app's |
| `Notification` | Which stage of the pipeline it was in |
| `HttpStatus`, `HttpSubStatus` | The status it set (`500.19`, `401.3`) |
| `ErrorCode` | The Windows error behind it, like `0x80070005` (access denied) |
| `ConfigExceptionInfo` | For configuration errors: the file, the line and the problem |

The pipeline stages, in order: `BEGIN_REQUEST`, `AUTHENTICATE_REQUEST`, `AUTHORIZE_REQUEST`, `RESOLVE_REQUEST_CACHE`, `MAP_REQUEST_HANDLER`, `EXECUTE_REQUEST_HANDLER`, `LOG_REQUEST`, `END_REQUEST`. A failure in `AUTHENTICATE_REQUEST` is a login problem; in `EXECUTE_REQUEST_HANDLER` it's the page or handler itself; in `BEGIN_REQUEST` it's often configuration or a module the app added.

### The events IIS and ASP.NET write

| Log | Source and ID | Means |
| --- | --- | --- |
| System | WAS 5002 | An app pool was disabled after too many worker crashes (rapid-fail protection, Day 3) |
| System | WAS 5011, 5009 | A worker process stopped talking to WAS, or ended unexpectedly |
| System | WAS 5021, 5059 | An app pool's identity is wrong or its password expired |
| Application | ASP.NET 4.0.30319.0, 1309 | An unhandled exception in an ASP.NET app: the exception type, message and stack |
| Application | Application Error 1000, Windows Error Reporting 1001 | A process crashed (look for `w3wp.exe`) |
| Application | .NET Runtime 1026 | A .NET process ended because of an unhandled exception |

The trace says *where* a request failed; the Application log often says *why* in the app's own words. Read both.

### Worker process dumps

When `w3wp.exe` crashes or hangs, the app team or vendor may ask for a **memory dump**: a snapshot of the process's memory to debug later. Know three things:

- **When:** repeated crashes (WAS 5011, Application Error 1000 on `w3wp.exe`) or hangs (requests stuck, CPU flat or pegged) that the logs and traces can't explain.
- **How:** with an approved tool, usually ProcDump or the Debug Diagnostic Tool, set to catch the crash or take a dump during the hang. Your team's procedure says which.
- **Care:** a dump holds everything in the process's memory: connection strings, tokens, users' data. It's sensitive data. Store it where your policy says, send it only through approved channels, and delete it when the case closes.

```{.powershell .no-try}
# On the server, with ProcDump from the approved tools share: a full dump of the LabApp pool's worker when it crashes
procdump.exe -accepteula -ma -e -w w3wp.exe D:\Dumps
```

### Turn it off afterwards

Tracing costs CPU and disk on every request it checks, and traces hold full URLs, query strings and headers. Turn the site's switch off when you have what you need, and remove the trace files under the same rules as logs.

!!! example "Three ways"
    Capturing a trace for a 500:

    - **Click:** IIS Manager > the site > **Failed Request Tracing Rules** > **Add**, then **Actions** > **Edit Site Tracing** > **Enable**.
    - **Command:** `Set-WebConfigurationProperty` for the site's switch and `Add-WebConfigurationProperty` for the rule, on one server.
    - **At scale:** turn the same rule on for every server behind the load balancer, then today's example script reads the newest trace on each and lists the failing module side by side.

!!! abstract "Ticket it"
    For an error you traced: the URL, the servers, the rule you added (path, status codes) and when you turned it off, the trace file names, the failing module and stage from the trace, the event log entry, the cause and the fix, and a request after the fix.

!!! success "Name it"
    Behind a load balancer, a failing request may only fail on one server. Trace on every server by name, and say which ones failed and which didn't.

!!! info "Automate it"
    Reading `fr*.xml` files by hand is slow on more than one server. A few lines of PowerShell pull the failing event out of each trace and show every server in one table.

!!! warning "Security"
    Traces and dumps hold URLs, headers, cookies and memory contents. Turn tracing off when you're done, keep the files only as long as your log policy allows, and never copy a dump outside the approved locations.

## Try it

The legacy report page on the Default Web Site fails, and the client only sees a generic 500:

```powershell
try { Invoke-WebRequest -Uri http://lab-web01/legacy/report.aspx -UseBasicParsing } catch { $_.Exception.Message }
Get-WindowsFeature -Name Web-Http-Tracing
```

Turn on tracing for the site, with a rule for 500 to 599 on `.aspx` pages:

```powershell
$site = 'Default Web Site'
Set-WebConfigurationProperty -PSPath MACHINE/WEBROOT/APPHOST -Filter "system.applicationHost/sites/site[@name='$site']/traceFailedRequestsLogging" -Name enabled -Value True
Add-WebConfigurationProperty -PSPath MACHINE/WEBROOT/APPHOST -Location $site -Filter system.webServer/tracing/traceFailedRequests -Name '.' -Value @{ path = '*.aspx' }
Add-WebConfigurationProperty -PSPath MACHINE/WEBROOT/APPHOST -Location $site -Filter "system.webServer/tracing/traceFailedRequests/add[@path='*.aspx']/traceAreas" -Name '.' -Value @{ provider = 'WWW Server'; areas = 'Authentication,Security,Filter,StaticFile,Compression,Cache,RequestNotifications,Module,Rewrite'; verbosity = 'Verbose' }
Set-WebConfigurationProperty -PSPath MACHINE/WEBROOT/APPHOST -Location $site -Filter "system.webServer/tracing/traceFailedRequests/add[@path='*.aspx']/failureDefinitions" -Name statusCodes -Value '500-599'
```

Request the page again, then find and read the newest trace:

```powershell
try { Invoke-WebRequest -Uri http://lab-web01/legacy/report.aspx -UseBasicParsing } catch { $_.Exception.Message }
$file = Get-ChildItem -Path C:\inetpub\logs\FailedReqLogFiles\W3SVC1 -Filter 'fr*.xml' | Sort-Object -Property LastWriteTime | Select-Object -Last 1
[xml]$trace = Get-Content -Path $file.FullName
$trace.failedRequest | Select-Object -Property url, statusCode, timeTaken
$trace.failedRequest.Event | ForEach-Object { $_.RenderingInfo.Opcode }
```

The event that set the error:

```powershell
$fail = $trace.failedRequest.Event | Where-Object { $_.RenderingInfo.Opcode -eq 'MODULE_SET_RESPONSE_ERROR_STATUS' }
$fail.EventData.Data | ForEach-Object { '{0,-20} {1}' -f $_.Name, $_.'#text' }
```

The module isn't one of IIS's. Who added it, and what does the app say went wrong?

```powershell
Get-Content -Path C:\inetpub\wwwroot\legacy\web.config
(Get-WinEvent -FilterHashtable @{ LogName = 'Application'; Id = 1309 } -MaxEvents 1).Message
```

## Example script

```powershell
<#
    IIS Day 11 example: the newest Failed Request Traces from every web server, side by side.

    For each server, reads the newest trace files for a site and pulls out the
    URL, status, time taken, and the module, stage and error code from the
    event that set the error.
#>
param(
    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02'),
    [int]$SiteId = 1,
    [int]$Newest = 1
)

foreach ($server in $ComputerName) {
    $folder = "\\$server\C$\inetpub\logs\FailedReqLogFiles\W3SVC$SiteId"
    if (-not (Test-Path -Path $folder)) {
        Write-Warning "$server : no traces for site $SiteId (is tracing on, and has a request matched a rule?)"
        continue
    }
    $files = Get-ChildItem -Path $folder -Filter 'fr*.xml' | Sort-Object -Property LastWriteTime -Descending | Select-Object -First $Newest
    foreach ($file in $files) {
        [xml]$trace = Get-Content -Path $file.FullName
        $fail = $trace.failedRequest.Event | Where-Object { $_.RenderingInfo.Opcode -eq 'MODULE_SET_RESPONSE_ERROR_STATUS' } | Select-Object -First 1
        $data = @{}
        if ($fail) { foreach ($d in $fail.EventData.Data) { $data[$d.Name] = $d.'#text' } }
        [pscustomobject]@{
            Server       = $server
            Trace        = $file.Name
            Written      = $file.LastWriteTime
            Url          = $trace.failedRequest.url
            Status       = $trace.failedRequest.statusCode
            TimeTakenMs  = $trace.failedRequest.timeTaken
            Module       = $data['ModuleName']
            Stage        = $data['Notification']
            ErrorCode    = $data['ErrorCode']
            ConfigError  = $data['ConfigExceptionInfo']
        }
    }
}
```

## Lab

1. Request `http://lab-web01/legacy/report.aspx`. What does the client get? What would the IIS log line show for it?
2. Check that the Tracing feature is installed on LAB-WEB01 and LAB-WEB02.
3. Turn on tracing for the Default Web Site, with a rule for 500 to 599 on `*.aspx`.
4. Request the page again and find the trace file. How many events are in it?
5. Read the failing event. Which module set the 500, and in which stage? Is it one of IIS's modules?
6. Read the legacy folder's `web.config` and the newest Application log event 1309. What is the module trying to do, and why does it fail?
7. Run the example script (`C:\Lab\Scripts\day-11-Get-FailedRequestTrace.ps1`) for LAB-WEB01, site 1.
8. The app team confirms the module needs `D:\LegacyAudit`. Create it on LAB-WEB01 and request the page again. (On a real server, also give the app pool's identity Modify rights on the folder, as in the note under Read.)
9. Turn the site's tracing switch off again, and say why.
10. Write the ticket note: the URL, the rule and trace, the module and stage, the event, the cause, the fix, the request after, and that LAB-WEB02 needs the same folder in the same change.

## Check yourself

1. Which three things must be in place before IIS writes a trace?

    ??? question "Answer"
        The Tracing feature installed, the site's tracing switch on, and a rule that matches the request (path, and status code or time taken).

2. In a trace, which event tells you who set the error, and which two data items say where?

    ??? question "Answer"
        MODULE_SET_RESPONSE_ERROR_STATUS. ModuleName says which module, and Notification says which stage of the pipeline.

3. The trace names an app's own module and the error code is 0x0. Where do you look next?

    ??? question "Answer"
        At the Application log (ASP.NET event 1309 or the app's own log), which has the exception and message in the app's words.

4. Why are memory dumps handled as sensitive data?

    ??? question "Answer"
        They hold everything in the process's memory, including connection strings, tokens and users' data.
