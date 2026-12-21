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
