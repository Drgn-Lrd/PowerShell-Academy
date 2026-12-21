<#
    Sysadmin Day 1 example: the toolbox at scale.

    For every server in the list: does the name resolve, does it answer,
    and are the web and remote-management ports open? One row per server,
    by exact name, ready to paste into a ticket.
#>
$servers = Get-Content -Path C:\Lab\servers.txt

foreach ($server in $servers) {
    $dns = Resolve-DnsName -Name $server -ErrorAction SilentlyContinue
    $ip  = if ($dns) { $dns.IPAddress } else { 'No DNS record' }
    [pscustomobject]@{
        Server = $server
        IP     = $ip
        Web443 = Test-NetConnection -ComputerName $server -Port 443 -InformationLevel Quiet
        WinRM  = Test-NetConnection -ComputerName $server -Port 5985 -InformationLevel Quiet
    }
}
