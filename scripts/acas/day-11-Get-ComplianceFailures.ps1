<#
    ACAS Day 11 example: failed compliance checks, by server.

    Lists every failed check with the server (and the address it was scanned
    at), the check, the remote value and the policy value, from the cumulative
    results or one scan result. Use it as the checklist for the fix ticket.
    In the cumulative view, results for an old address stay until they age out.
#>
param(
    [string]$ScanResultId
)

. C:\Lab\Scripts\day-02-AcasHelpers.ps1

$query = @{ Filter = @{ pluginID = '21156'; severity = '3,4' } }
if ($ScanResultId) { $query.ScanResultId = $ScanResultId }

foreach ($row in Get-AcasVuln @query) {
    $lines = $row.pluginText -split "`n"
    # -match on an array hands back an array; [string] turns the one line into text
    [pscustomobject]@{
        Server = '{0} ({1})' -f $row.dnsName.Split('.')[0].ToUpper(), $row.ip
        Check  = $row.pluginName.Split(':')[0]
        Remote = [string](($lines -match '^Remote value:') -replace '^Remote value:\s*', '')
        Policy = [string](($lines -match '^Policy value:') -replace '^Policy value:\s*', '')
    }
}
