<#
    ACAS Day 4 example: one table of every scan and what it does.

    For each scan: its policy, the asset lists it targets (and the hosts in
    them), whether it has credentials, and its schedule. Attach the output to
    a scope review or a request for a new scan.
#>
. C:\Lab\Scripts\day-02-AcasHelpers.ps1

$scans = (Invoke-AcasApi -Path 'scan?fields=name,policy,assets,ipList,credentials,schedule').usable

foreach ($scan in $scans) {
    # The hosts in each asset list the scan targets
    $hosts = foreach ($asset in $scan.assets) {
        $list = Invoke-AcasApi -Path "asset/$($asset.id)?fields=definedIPs,definedDNSNames"
        $list.definedIPs, $list.definedDNSNames | Where-Object { $_ }
    }
    [pscustomobject]@{
        Scan        = "$($scan.id) $($scan.name)"
        Policy      = $scan.policy.name
        Hosts       = (@($hosts) + @($scan.ipList) | Where-Object { $_ }) -join ','
        Credentials = if ($scan.credentials) { $scan.credentials.name -join ', ' } else { 'NONE' }
        Schedule    = if ($scan.schedule.repeatRule) { $scan.schedule.repeatRule } else { 'on demand' }
    }
}
