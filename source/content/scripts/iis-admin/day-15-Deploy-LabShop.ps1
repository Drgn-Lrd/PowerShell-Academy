<#
    IIS Day 15 reference solution: LabShop from its data file to two working servers.

    For each server in the file: copies the package, builds the pool and the
    https-only site with that server's certificate, adds the hardening, then
    checks every file by hash and requests the site over https. Safe to run
    again: it only creates what's missing. Use -WhatIf to see the plan.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [string]$Path = 'C:\Lab\IIS\LabShop.psd1'
)

$cfg = Import-PowerShellDataFile -Path $Path
function Get-FolderHash([string]$Folder) {
    if (-not (Test-Path -Path $Folder)) { return }
    $root = (Get-Item -Path $Folder).FullName
    Get-ChildItem -Path $Folder -Recurse -File | ForEach-Object {
        [pscustomobject]@{ RelativePath = $_.FullName.Substring($root.Length).TrimStart('\'); Hash = (Get-FileHash -Path $_.FullName).Hash }
    }
}
$want = Get-FolderHash -Folder $cfg.Package
Write-Host "Package $($cfg.Package): $(@($want).Count) files"

foreach ($server in $cfg.Servers) {
    $thumb = $cfg.Certificates[$server]
    $share = "\\$server\C$" + $cfg.Site.PhysicalPath.Substring(2)
    if ($PSCmdlet.ShouldProcess($server, "Build and deploy $($cfg.Site.Name)")) {
        # 1. The content, so the site has something to serve when it starts.
        New-Item -Path $share -ItemType Directory -Force | Out-Null
        Copy-Item -Path "$($cfg.Package)\*" -Destination $share -Recurse -Force

        # 2. Pool, site, certificate and hardening, on the server itself.
        Invoke-Command -ComputerName $server -ArgumentList $cfg, $thumb -ScriptBlock {
            param($Cfg, $Thumb)
            $pool = $Cfg.AppPool
            $site = $Cfg.Site
            $poolPath = "IIS:\AppPools\$($pool.Name)"
            if (-not (Get-ChildItem -Path Cert:\LocalMachine\My | Where-Object -Property Thumbprint -eq $Thumb)) {
                throw "$env:COMPUTERNAME has no certificate $Thumb in Cert:\LocalMachine\My"
            }
            if (-not (Test-Path -Path $poolPath)) { New-WebAppPool -Name $pool.Name | Out-Null }
            Set-ItemProperty -Path $poolPath -Name managedRuntimeVersion -Value $pool.ManagedRuntimeVersion
            Set-ItemProperty -Path $poolPath -Name startMode -Value $pool.StartMode
            Set-ItemProperty -Path $poolPath -Name processModel.idleTimeout -Value $pool.IdleTimeout
            if (-not (Test-Path -Path "IIS:\Sites\$($site.Name)")) {
                New-Website -Name $site.Name -Port $site.HttpsPort -Ssl -PhysicalPath $site.PhysicalPath -ApplicationPool $pool.Name | Out-Null
            }
            $binding = Get-WebBinding -Name $site.Name -Protocol https
            if ($binding.certificateHash -ne $Thumb) { $binding.AddSslCertificate($Thumb, 'My') }
            # Hardening (Day 7): no X-Powered-By or Server header, and HSTS for this site.
            Remove-WebConfigurationProperty -PSPath MACHINE/WEBROOT/APPHOST -Filter system.webServer/httpProtocol/customHeaders -Name . -AtElement @{ name = 'X-Powered-By' }
            Set-WebConfigurationProperty -PSPath MACHINE/WEBROOT/APPHOST -Filter system.webServer/security/requestFiltering -Name removeServerHeader -Value True
            $headers = (Get-WebConfiguration -PSPath MACHINE/WEBROOT/APPHOST -Location $site.Name -Filter system.webServer/httpProtocol/customHeaders/add).name
            if ($headers -notcontains 'Strict-Transport-Security') {
                Add-WebConfigurationProperty -PSPath MACHINE/WEBROOT/APPHOST -Location $site.Name -Filter system.webServer/httpProtocol/customHeaders -Name . -Value @{ name = 'Strict-Transport-Security'; value = 'max-age=31536000' }
            }
        }
    }

    # 3. Verify: every file by hash, then the site itself.
    $have = @(Get-FolderHash -Folder $share)
    $diff = if ($have.Count) { Compare-Object -ReferenceObject $want -DifferenceObject $have -Property RelativePath, Hash } else { $want }
    $url = "https://$($server.ToLower()).lab.local:$($cfg.Site.HttpsPort)/health.txt"
    try { $r = Invoke-WebRequest -Uri $url -UseBasicParsing; $status = $r.StatusCode; $hsts = [bool]$r.Headers['Strict-Transport-Security'] }
    catch { $status = $_.Exception.Message; $hsts = $false }
    [pscustomobject]@{
        Server  = $server
        Files   = if (-not $diff) { 'MATCH' } else { "$(@($diff).Count) DIFFERENT" }
        Https   = $status
        Hsts    = $hsts
        Result  = if (-not $diff -and $status -eq 200 -and $hsts) { 'PASS' } else { 'FAIL' }
    }
}
