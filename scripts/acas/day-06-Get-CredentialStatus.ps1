<#
    ACAS Day 6 example: did each host's scan log in?

    For every host in the cumulative results (or in one scan result), reads
    plugin 19506 and reports the Credentialed checks line, plus the reason
    plugins if it didn't log in. Anything other than YES needs fixing before
    its findings can be trusted.
#>
param(
    # Leave out for the cumulative view; give an ID for one scan result
    [string]$ScanResultId
)

. C:\Lab\Scripts\day-02-AcasHelpers.ps1

$query = @{ Filter = @{ pluginID = '19506' } }
if ($ScanResultId) { $query.ScanResultId = $ScanResultId }
$info = Get-AcasVuln @query

foreach ($row in $info) {
    $line = (($row.pluginText -split "`n") -match '^Credentialed checks') -replace '^Credentialed checks\s*:\s*', ''

    # The plugins that explain a failed login, for the same host
    $reasonQuery = @{ Filter = @{ pluginID = '21745,26917'; ip = $row.ip } }
    if ($ScanResultId) { $reasonQuery.ScanResultId = $ScanResultId }
    $reasons = Get-AcasVuln @reasonQuery

    [pscustomobject]@{
        Host         = $row.dnsName
        Credentialed = if ($line -like 'yes*') { 'YES' } else { 'NO' }
        LastSeen     = ConvertFrom-AcasTime $row.lastSeen
        Reason       = ($reasons.pluginID | Sort-Object -Unique) -join ', '
    }
}
