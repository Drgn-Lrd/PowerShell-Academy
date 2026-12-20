<#
    IIS Day 7 example: check five hardening items on each web server.

    Prints one line per server and item with PASS or FAIL and the value found.
    Items are read where users go (the LabApp site and its reports folder),
    so a folder's web.config can't hide a failure.
#>
param([string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02'))

Invoke-Command -ComputerName $ComputerName -ScriptBlock {
    $apphost = 'MACHINE/WEBROOT/APPHOST'
    $checks = @(
        @{ Item = 'Directory browsing off (reports)'; Expected = $false
           Get = { (Get-WebConfigurationProperty -PSPath $apphost -Location 'LabApp/reports' -Filter system.webServer/directoryBrowse -Name enabled).Value } }
        @{ Item = 'Detailed errors local only (reports)'; Expected = 'DetailedLocalOnly'
           Get = { (Get-WebConfigurationProperty -PSPath 'IIS:\Sites\LabApp\reports' -Filter system.webServer/httpErrors -Name errorMode).Value } }
        @{ Item = 'Server header removed'; Expected = $true
           Get = { (Get-WebConfigurationProperty -PSPath $apphost -Filter system.webServer/security/requestFiltering -Name removeServerHeader).Value } }
        @{ Item = 'No X-Powered-By header'; Expected = $false
           Get = { [bool](Get-WebConfigurationProperty -PSPath $apphost -Location 'LabApp' -Filter system.webServer/httpProtocol/customHeaders -Name . |
                          Where-Object { $_.name -eq 'X-Powered-By' }) } }
        @{ Item = 'Request size limited'; Expected = $true
           Get = { (Get-WebConfigurationProperty -PSPath $apphost -Filter system.webServer/security/requestFiltering/requestLimits -Name maxAllowedContentLength).Value -le 30000000 } }
    )
    foreach ($check in $checks) {
        try { $found = & $check.Get } catch { $found = "ERROR: $($_.Exception.Message)" }
        [pscustomobject]@{
            Server = $env:COMPUTERNAME
            Item   = $check.Item
            Found  = $found
            Result = if ($found -eq $check.Expected) { 'PASS' } else { 'FAIL' }
        }
    }
} | Select-Object -Property Server, Item, Found, Result
