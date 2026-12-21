<#
    ACAS Day 3 example: compare an asset list with the server inventory.

    For every server in the inventory: its address now (from DNS), and whether
    the asset list has it. Then every address in the list that matches no
    inventory server. Run it after every build or rebuild, and before scans.
#>
param(
    [string]$InventoryPath = 'C:\Lab\ACAS\inventory.csv',

    # The asset list the scan uses
    [string]$AssetId = '11'
)

. C:\Lab\Scripts\day-02-AcasHelpers.ps1

$list = Invoke-AcasApi -Path "asset/$($AssetId)?fields=name,type,definedIPs,definedDNSNames"
$listed = @($list.definedIPs -split ',') + @($list.definedDNSNames -split ',') | Where-Object { $_ }

$current = @()
foreach ($server in Import-Csv -Path $InventoryPath) {
    $ip = (Resolve-DnsName -Name $server.Name -ErrorAction SilentlyContinue).IPAddress
    $current += $ip
    $dns = "$($server.Name).lab.local".ToLower()
    [pscustomobject]@{
        Server = $server.Name
        IPNow  = $ip
        Status = if ($listed -contains $ip -or $listed -contains $dns) { 'OK' } else { 'MISSING' }
    }
}

# Addresses in the list that no inventory server has now
foreach ($entry in $listed) {
    if ($entry -match '^\d+\.\d+\.\d+\.\d+$' -and $current -notcontains $entry) {
        [pscustomobject]@{ Server = '(none)'; IPNow = $entry; Status = 'STALE' }
    }
}
