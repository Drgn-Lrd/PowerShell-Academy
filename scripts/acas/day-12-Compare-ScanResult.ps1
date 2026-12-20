<#
    ACAS Day 12 example: compare two scan results for one host, by plugin.

    For every plugin at or above a severity in either result: was it there
    before, is it there after, and so FIXED, STILL OPEN or NEW. Checks first
    that the after scan scanned the host with credentials, because a finding
    missing from a scan that couldn't see it isn't fixed.
#>
param(
    [Parameter(Mandatory)][string]$BeforeId,
    [Parameter(Mandatory)][string]$AfterId,
    [Parameter(Mandatory)][string]$ComputerName,

    [ValidateRange(0, 4)]
    [int]$MinSeverity = 2
)

. C:\Lab\Scripts\day-02-AcasHelpers.ps1

$dns = "$ComputerName.lab.local".ToLower()
$levels = ($MinSeverity..4) -join ','

# Is the after scan good enough to prove anything?
$info = Get-AcasVuln -ScanResultId $AfterId -Filter @{ pluginID = '19506'; dnsName = $dns }
if (-not $info) { throw "Scan result $AfterId didn't scan $ComputerName. Nothing can be called fixed." }
if ($info.pluginText -notmatch 'Credentialed checks : yes') { Write-Warning "Scan result $AfterId wasn't credentialed for $ComputerName. Findings that need credentials can't be called fixed." }

$was = @(Get-AcasVuln -ScanResultId $BeforeId -Filter @{ dnsName = $dns; severity = $levels })
$now = @(Get-AcasVuln -ScanResultId $AfterId -Filter @{ dnsName = $dns; severity = $levels })

$plugins = @($was.pluginID) + @($now.pluginID) | Where-Object { $_ } | Sort-Object -Unique
foreach ($id in $plugins) {
    $before = $was | Where-Object pluginID -eq $id | Select-Object -First 1
    $after = $now | Where-Object pluginID -eq $id | Select-Object -First 1
    [pscustomobject]@{
        Plugin = $id
        Name   = if ($before) { $before.pluginName } else { $after.pluginName }
        Status = if ($before -and -not $after) { 'FIXED' } elseif ($before) { 'STILL OPEN' } else { 'NEW' }
    }
}
