<#
    ACAS Day 8 example: one line per finding, the way an assessor reads it.

    For one host: every finding at or above a severity, as
    host | plugin | severity | port | evidence | age, worst first.
    The evidence is the first useful line of the plugin output.
#>
param(
    [Parameter(Mandatory)]
    [string]$ComputerName,

    # 1 = Low and up, 2 = Medium and up, 3 = High and up
    [ValidateRange(0, 4)]
    [int]$MinSeverity = 2
)

. C:\Lab\Scripts\day-02-AcasHelpers.ps1

$dns = "$ComputerName.lab.local".ToLower()
$levels = ($MinSeverity..4) -join ','

foreach ($f in Get-AcasVuln -Filter @{ dnsName = $dns; severity = $levels }) {
    # The first line of output that says something, trimmed
    $evidence = ($f.pluginText -split "`n" | Where-Object { $_.Trim() -and $_ -notmatch '^\s*-+\s*$' } | Select-Object -Last 1).Trim()
    $age = ((Get-Date) - (ConvertFrom-AcasTime $f.firstSeen)).Days
    '{0} | {1} {2} | {3} | {4}/{5} | {6} | first seen {7} days ago' -f $ComputerName, $f.pluginID, $f.pluginName, $f.severity.name, $f.port, $f.protocol.ToLower(), $evidence, $age
}
