<#
.SYNOPSIS
    The same morning report as Get-SlowReport.ps1, rewritten to be fast:
    one ping each, one set of CIM sessions, filtering at the source, and no
    += on arrays.

.EXAMPLE
    Measure-Command { .\day-13-Get-FastReport.ps1 }
#>
[CmdletBinding()]
param(
    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02', 'LAB-SQL01'),
    [string]$LogPath = 'C:\Lab\WebLogs\iis'
)

# One ping each, up front.
$up = foreach ($name in $ComputerName) {
    if (Test-Connection -ComputerName $name -Count 1 -Quiet) { $name } else { Write-Warning "$name didn't answer a ping." }
}

# One CIM session per server, reused for every query, and filters that run on the server.
$sessions = New-CimSession -ComputerName $up
try {
    $os      = Get-CimInstance -CimSession $sessions -ClassName Win32_OperatingSystem
    $stopped = Get-CimInstance -CimSession $sessions -Query "SELECT Name FROM Win32_Service WHERE StartMode = 'Auto' AND State <> 'Running'"
    $disks   = Get-CimInstance -CimSession $sessions -ClassName Win32_LogicalDisk -Filter 'DriveType = 3'

    # foreach collects the objects: no += needed.
    $report = foreach ($name in $up) {
        [pscustomobject]@{
            Server      = $name
            LastBoot    = ($os | Where-Object PSComputerName -eq $name).LastBootUpTime
            StoppedAuto = (($stopped | Where-Object PSComputerName -eq $name).Name) -join ', '
            Disks       = (($disks | Where-Object PSComputerName -eq $name).DeviceID) -join ', '
        }
    }
} finally {
    $sessions | Remove-CimSession
}

# Select-String reads and filters the files in one go.
$errors = Select-String -Path (Join-Path -Path $LogPath -ChildPath '*.log') -Pattern ' 500 \d+ \d+ \d+$'

$report
"Server errors in the logs: $(@($errors).Count)"
