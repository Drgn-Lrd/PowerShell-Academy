<#
.SYNOPSIS
    Runs a health check against each named server using background jobs,
    with no more than -Throttle jobs running at once, and returns one row
    per server including the ones that failed.

.EXAMPLE
    .\day-14-Invoke-ParallelCheck.ps1 -ComputerName LAB-WEB01, LAB-WEB02, LAB-SQL01, LAB-FAKE99 -Throttle 2
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [string[]]$ComputerName,

    [ValidateRange(1, 16)]
    [int]$Throttle = 4
)

$check = {
    param($name)
    $up = Test-Connection -ComputerName $name -Count 1 -Quiet
    $w3svc = if ($up) { (Get-Service -ComputerName $name -Name W3SVC -ErrorAction SilentlyContinue).Status } else { $null }
    [pscustomobject]@{ Server = $name; Ping = $up; W3SVC = "$w3svc" }
}

$jobs = foreach ($name in $ComputerName) {
    # Wait while the limit is reached.
    while (@(Get-Job -State Running).Count -ge $Throttle) {
        Start-Sleep -Milliseconds 200
    }
    Write-Verbose "Starting check for $name"
    Start-Job -Name "Check-$name" -ScriptBlock $check -ArgumentList $name
}

$jobs | Wait-Job | Out-Null
foreach ($job in $jobs) {
    $result = Receive-Job -Job $job -ErrorAction SilentlyContinue -ErrorVariable jobErrors
    if ($job.State -eq 'Failed' -or -not $result) {
        [pscustomobject]@{ Server = $job.Name -replace '^Check-', ''; Ping = $false; W3SVC = "Job failed: $jobErrors" }
    } else {
        $result | Select-Object -Property Server, Ping, W3SVC
    }
}
$jobs | Remove-Job
