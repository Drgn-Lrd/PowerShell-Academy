<#
    ACAS Day 14 example: a one-page HTML report of open findings.

    For every server in the inventory: scanned in the last week or not,
    credentialed or not, open findings by severity, and the oldest open high
    or critical. Saves a dated HTML file and says where the numbers came from.
#>
param(
    [string]$InventoryPath = 'C:\Lab\ACAS\inventory.csv',
    [string]$Folder = 'C:\Lab\ACAS\Exports'
)

. C:\Lab\Scripts\day-02-AcasHelpers.ps1

$info = Get-AcasVuln -Filter @{ pluginID = '19506' }
$high = Get-AcasVuln -Filter @{ severity = '3,4' }
$summary = Get-AcasVuln -Tool sumip

$rows = foreach ($server in (Import-Csv -Path $InventoryPath).Name) {
    $ip = (Resolve-DnsName -Name $server).IPAddress
    $scan = $info | Where-Object ip -eq $ip
    $counts = $summary | Where-Object ip -eq $ip
    $oldest = $high | Where-Object ip -eq $ip | ForEach-Object { ((Get-Date) - (ConvertFrom-AcasTime $_.firstSeen)).Days } | Measure-Object -Maximum
    [pscustomobject]@{
        Server        = $server
        'Scanned (7d)' = if ($scan -and ((Get-Date) - (ConvertFrom-AcasTime $scan.lastSeen)).Days -le 7) { 'Yes' } else { 'NO' }
        Credentialed  = if ($scan -and $scan.pluginText -match 'Credentialed checks : yes') { 'Yes' } else { 'NO' }
        Critical      = [int]$counts.severityCritical
        High          = [int]$counts.severityHigh
        Medium        = [int]$counts.severityMedium
        'Oldest high (days)' = [int]$oldest.Maximum
    }
}

$file = Join-Path -Path $Folder -ChildPath "acas-summary-$(Get-Date -Format 'yyyy-MM-dd').html"
$rows | ConvertTo-Html -Title 'ACAS summary' -PreContent "<h1>Open findings by server</h1><p>Cumulative data from the lab Tenable.sc, run $(Get-Date -Format 'yyyy-MM-dd HH:mm') by $env:USERNAME.</p>" |
    Set-Content -Path $file
"Saved $file"
$rows | Format-Table -AutoSize
