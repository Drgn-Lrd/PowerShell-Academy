<#
    ACAS Day 15 reference: status of every server against one plugin (one notice).

    For each server in the inventory: its address now, the newest scan that
    covered it, whether that scan was credentialed, and whether the plugin
    is open. Only a recent, credentialed scan can say NOT AFFECTED; anything
    else is UNKNOWN. Run it before the fix and after the re-scans.
#>
param(
    [string]$PluginId = '900230',
    [string]$InventoryPath = 'C:\Lab\ACAS\inventory.csv',

    # A scan older than this doesn't count as current
    [int]$MaxAgeDays = 7
)

. C:\Lab\Scripts\day-02-AcasHelpers.ps1

$info = Get-AcasVuln -Filter @{ pluginID = '19506' }
$open = Get-AcasVuln -Filter @{ pluginID = $PluginId }
$accepted = Get-AcasVuln -Filter @{ pluginID = $PluginId; acceptRiskStatus = 'accepted' }

foreach ($server in (Import-Csv -Path $InventoryPath).Name) {
    $ip = (Resolve-DnsName -Name $server).IPAddress
    $scan = $info | Where-Object ip -eq $ip | Select-Object -First 1
    $current = $scan -and ((Get-Date) - (ConvertFrom-AcasTime $scan.lastSeen)).Days -le $MaxAgeDays
    $cred = $scan -and $scan.pluginText -match 'Credentialed checks : yes'

    $status = if ($open | Where-Object ip -eq $ip) { 'AFFECTED' }
              elseif ($accepted | Where-Object ip -eq $ip) { 'AFFECTED (risk accepted)' }
              elseif ($current -and $cred) { 'NOT AFFECTED' }
              else { 'UNKNOWN' }

    [pscustomobject]@{
        Server = $server
        IP     = $ip
        Scan   = if ($scan) { (ConvertFrom-AcasTime $scan.lastSeen).ToString('yyyy-MM-dd') } else { 'never' }
        Status = if ($status -eq 'UNKNOWN') { "UNKNOWN ($(if (-not $scan -or -not $current) { 'no current scan' } else { 'not credentialed' }))" } else { $status }
    }
}
