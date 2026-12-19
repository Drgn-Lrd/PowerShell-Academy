<#
    Sysadmin Day 12 example: an IIS inventory of every web server.

    One row per binding: server, site, binding, and the app pool with its
    state. Run it on all web servers to check they match, and
    paste it into the ticket after any IIS change.
#>
param(
    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02')
)

Invoke-Command -ComputerName $ComputerName -ScriptBlock {
    $pools = @{}
    foreach ($pool in Get-IISAppPool) { $pools[$pool.Name] = $pool.State }

    foreach ($site in Get-IISSite) {
        $poolName = Get-ItemProperty -Path "IIS:\Sites\$($site.Name)" -Name applicationPool
        foreach ($binding in Get-WebBinding -Name $site.Name) {
            [pscustomobject]@{
                Server    = $env:COMPUTERNAME
                Site      = $site.Name
                State     = $site.State
                Binding   = "$($binding.protocol) $($binding.bindingInformation)"
                Folder    = $site.PhysicalPath
                AppPool   = "$poolName ($($pools[$poolName]))"
            }
        }
    }
} | Select-Object -Property Server, Site, Binding, AppPool
