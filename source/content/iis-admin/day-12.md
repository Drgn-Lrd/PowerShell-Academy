# Day 12: Performance

**Goal:** read the counters that show where a site's time goes, tell a slow app from a busy server, and check that compression and caching do their part.

**Time:** about 20 minutes reading, 30 minutes lab.

## Read

### Where a request waits

A request can be slow in four places, and each has its own counters:

1. **The queue:** HTTP.sys (the kernel driver in front of IIS) holds requests in a queue per app pool until a worker takes them. A stopped pool, or one that can't keep up, shows up here.
2. **The worker:** `w3wp.exe` runs the requests on threads. If every thread is busy, new requests wait.
3. **The app:** the code itself, and especially what it waits on: the database, another web service, a file share.
4. **The server:** CPU, memory and disk shared by everything on the box.

### The counters that matter

| Counter | Tells you |
| --- | --- |
| `\Processor(_Total)\% Processor Time` | How busy the CPU is. Sustained over 80% is a busy server |
| `\System\Processor Queue Length` | Threads waiting for a CPU. More than 2 per core for a while means CPU is the limit |
| `\Memory\Available MBytes` | Free memory. Low and falling means paging, and everything slows |
| `\Web Service(_Total)\Current Connections` | Open connections to IIS right now |
| `\Web Service(_Total)\Total Method Requests/sec` | Requests per second: the load |
| `\HTTP Service Request Queues(<pool>)\CurrentQueueSize` | Requests waiting in HTTP.sys for a worker |
| `\HTTP Service Request Queues(<pool>)\RejectedRequests` | Requests HTTP.sys turned away (503), for example because the pool is stopped |
| `\W3SVC_W3WP(_Total)\Active Requests` | Requests the workers are running now |
| `\ASP.NET\Requests Queued` | ASP.NET requests waiting for a thread |
| `\ASP.NET\Request Execution Time` | Milliseconds the last request took to run |

Counter names with brackets have **instances**: `_Total`, or one per site, pool or CPU. `(*)` gets them all. `Get-Counter -ListSet <name>` lists what a counter set has.

### A slow app or a busy server?

The question that decides who fixes it:

- **Busy server:** CPU high, processor queue long, requests per second high. More servers, faster servers, or less work per request (compression costs CPU too).
- **Slow app:** CPU low, but requests take seconds (`Request Execution Time` high), requests pile up (`Requests Queued`, `Active Requests`), and requests per second stay low. The app is **waiting** on something: usually the database (blocking, slow queries) or another service. More web servers won't help; the app team and the DBA will.

Always take a **baseline** at a normal time first. "Request Execution Time is 9,000 ms" means something only next to "it's 40 ms on a normal morning".

### Compression

IIS can gzip responses so fewer bytes cross the network:

- **Static compression** (`Web-Stat-Compression`, installed with IIS): CSS, JavaScript, HTML files. Compressed once and cached on disk, so it's cheap. Files smaller than 2,700 bytes aren't compressed (`minFileSizeForComp`): it isn't worth it.
- **Dynamic compression** (`Web-Dyn-Compression`, not installed by default): pages the app builds for each request. Costs CPU on every request, so turn it on only after checking CPU headroom, and with the app team.

A client asks for compression with `Accept-Encoding: gzip`; a compressed response comes back with `Content-Encoding: gzip`. That's how you test it.

### Caching

- **Client caching:** a `Cache-Control: max-age=<seconds>` header on static files (`system.webServer/staticContent/clientCache`) lets browsers keep a copy instead of asking again. Good for style sheets and images; set it per folder.
- **Output caching:** IIS keeps a copy of a dynamic page (`system.webServer/caching`) and serves it without running the app. Powerful, but a wrong rule can show one user another user's page. Only with the app team, and only for pages that are the same for everyone.

!!! example "Three ways"
    Watching a site's counters:

    - **Click:** Performance Monitor (`perfmon`), add the counters, and watch the graph.
    - **Command:** `Get-Counter` with a list of counters, `-SampleInterval` and `-MaxSamples`, on one server.
    - **At scale:** today's example script samples the same counters on every web server, averages them, and says whether each looks like a busy server or an app that's waiting.

!!! abstract "Ticket it"
    For a performance complaint: the servers, the time window, the baseline and the sample under load (with the counter names), your conclusion (busy server or waiting app) and what points to it, and who the next step belongs to.

!!! success "Name it"
    Sample every server behind the load balancer by name. One server with a long queue and the rest idle points at that server (or the balancer); all of them waiting points at the app or the database.

!!! info "Automate it"
    A counter sample is a few lines. Run it on a schedule at quiet times and keep the results, and you always have a baseline to compare with when someone says "it's slow".

!!! warning "Security"
    Never add servers, turn on dynamic compression or output caching, or change queue limits on a production server without a change request. Output caching can leak one user's page to another if the rule is wrong.

## Try it

What the ASP.NET counter set has, and a first reading:

```powershell
Get-Counter -ListSet 'ASP.NET' | Select-Object -ExpandProperty Paths
Get-Counter -Counter '\Processor(_Total)\% Processor Time', '\ASP.NET\Requests Queued', '\Web Service(_Total)\Current Connections'
```

A baseline: three samples, five seconds apart, averaged:

```powershell
$counters = '\Processor(_Total)\% Processor Time', '\ASP.NET\Requests Queued', '\ASP.NET\Request Execution Time', '\W3SVC_W3WP(_Total)\Active Requests', '\Web Service(_Total)\Total Method Requests/sec'
$base = Get-Counter -Counter $counters -SampleInterval 5 -MaxSamples 3
$base.CounterSamples | Group-Object -Property Path | ForEach-Object {
    [pscustomobject]@{ Counter = $_.Name; Average = [math]::Round(($_.Group | Measure-Object -Property CookedValue -Average).Average, 1) }
}
```

LAB-WEB02's queue for LabAppPool. What do rejected requests mean here?

```powershell
(Get-Counter -ComputerName LAB-WEB02 -Counter '\HTTP Service Request Queues(*)\RejectedRequests').CounterSamples | Select-Object -Property InstanceName, CookedValue
```

Compression: a big style sheet and a small one, asking for gzip:

```powershell
foreach ($file in 'site.css', 'print.css') {
    $r = Invoke-WebRequest -Uri "http://lab-web01/styles/$file" -Headers @{ 'Accept-Encoding' = 'gzip' } -UseBasicParsing
    '{0,-10} Content-Encoding: {1}' -f $file, $r.Headers['Content-Encoding']
}
Get-WindowsFeature -Name Web-Stat-Compression, Web-Dyn-Compression
```

## Example script

```powershell
<#
    IIS Day 12 example: busy server or waiting app?

    Samples CPU, the processor queue, ASP.NET queueing and execution time, and
    active requests on each web server, averages them, and gives a verdict.
#>
param(
    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02'),
    [int]$SampleInterval = 5,
    [int]$MaxSamples = 3
)

$counters = @(
    '\Processor(_Total)\% Processor Time'
    '\System\Processor Queue Length'
    '\ASP.NET\Requests Queued'
    '\ASP.NET\Request Execution Time'
    '\W3SVC_W3WP(_Total)\Active Requests'
    '\Web Service(_Total)\Total Method Requests/sec'
)

foreach ($server in $ComputerName) {
    try {
        $samples = (Get-Counter -ComputerName $server -Counter $counters -SampleInterval $SampleInterval -MaxSamples $MaxSamples -ErrorAction Stop).CounterSamples
    } catch {
        Write-Warning "$server : $($_.Exception.Message)"
        continue
    }
    $avg = @{}
    foreach ($group in $samples | Group-Object -Property { ($_.Path -split '\\')[-1] }) {
        $avg[$group.Name] = [math]::Round(($group.Group | Measure-Object -Property CookedValue -Average).Average, 1)
    }
    $verdict = if ($avg['% processor time'] -gt 80 -or $avg['processor queue length'] -gt 8) { 'BUSY SERVER: CPU is the limit' }
        elseif ($avg['requests queued'] -gt 0 -and $avg['request execution time'] -gt 2000) { 'WAITING APP: requests queue while CPU is free' }
        else { 'OK' }
    [pscustomobject]@{
        Server        = $server
        CpuPercent    = $avg['% processor time']
        CpuQueue      = $avg['processor queue length']
        Queued        = $avg['requests queued']
        ExecutionMs   = $avg['request execution time']
        Active        = $avg['active requests']
        RequestsSec   = $avg['total method requests/sec']
        Verdict       = $verdict
    }
}
```

## Lab

1. List the counters in the `Web Service` and `HTTP Service Request Queues` sets on LAB-WEB01.
2. Take a baseline on LAB-WEB01: three samples, five seconds apart. Write down the averages.
3. Start the test load: `C:\Lab\Scripts\Start-TestLoad.ps1`. Check it's running with `Get-Job`.
4. While it runs, run the example script (`C:\Lab\Scripts\day-12-Get-IisPerformance.ps1`) for LAB-WEB01. What's the verdict, and which numbers point to it?
5. The app waits on something. Read `\SQLServer:General Statistics\Processes blocked` on LAB-SQL01 while the load runs. Whose problem is it now, and which SQL course day covers it?
6. Read LAB-WEB02's rejected requests for LabAppPool. What's causing them? (Day 1's typo, still not fixed there.)
7. Check compression for `site.css` and `print.css`. Why is only one compressed? Is dynamic compression installed?
8. Give the style sheets a week of client caching: `Set-WebConfigurationProperty -PSPath MACHINE/WEBROOT/APPHOST -Location 'Default Web Site/styles' -Filter system.webServer/staticContent/clientCache -Name cacheControlMode -Value UseMaxAge`, then `cacheControlMaxAge` to `7.00:00:00`. Check the `Cache-Control` header.
9. Wait for the load to finish (`Wait-Job`, then `Receive-Job`) and take the baseline again.
10. Write the ticket note: baseline and load numbers, the verdict, the SQL finding handed to the DBA team, and the caching change.

## Check yourself

1. CPU is at 12%, but requests take 9 seconds and ASP.NET requests are queued. Busy server or waiting app?

    ??? question "Answer"
        A waiting app: the threads are busy waiting on something (often the database), not using the CPU. More web servers won't help.

2. What does a growing RejectedRequests count for an app pool's queue usually mean?

    ??? question "Answer"
        HTTP.sys is turning requests away with 503, for example because the pool is stopped or its queue is full.

3. Why isn't a 900-byte CSS file compressed?

    ??? question "Answer"
        IIS skips files under 2,700 bytes (minFileSizeForComp): compressing them isn't worth it.

4. Why does output caching need the app team?

    ??? question "Answer"
        A wrong rule can serve one user's page to another. Only pages that are the same for everyone should be cached.
