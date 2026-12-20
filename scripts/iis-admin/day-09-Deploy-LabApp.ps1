<#
    IIS Day 9 example: mirror a package to each web server and prove it matches.

    For each server: backs up the site folder, stops the app pool, copies the
    package in, removes files that aren't in the package (except per-server
    files), starts the pool, requests the site, and compares every file by hash.
    Use -WhatIf to see what it would do first.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [string]$Package = 'C:\Lab\Deploy\LabApp-2.5',
    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02'),
    [string[]]$KeepFiles = @('appsettings.json')
)

function Get-SiteHash([string]$Path) {
    $root = (Get-Item -Path $Path).FullName
    Get-ChildItem -Path $Path -Recurse -File | Where-Object { $KeepFiles -notcontains $_.Name } | ForEach-Object {
        [pscustomobject]@{ RelativePath = $_.FullName.Substring($root.Length).TrimStart('\'); Hash = (Get-FileHash -Path $_.FullName).Hash }
    }
}

$want = Get-SiteHash $Package
foreach ($server in $ComputerName) {
    $site = "\\$server\C$\inetpub\LabApp"
    if ($PSCmdlet.ShouldProcess($server, "Deploy $(Split-Path $Package -Leaf)")) {
        New-Item -Path "\\$server\C$\Lab\Backup" -ItemType Directory -Force | Out-Null
        Copy-Item -Path $site -Destination "\\$server\C$\Lab\Backup\LabApp-$(Get-Date -Format yyyyMMdd-HHmm)" -Recurse
        Invoke-Command -ComputerName $server -ScriptBlock { Stop-WebAppPool -Name LabAppPool }
        Copy-Item -Path "$Package\*" -Destination $site -Recurse -Force
        $extra = Compare-Object -ReferenceObject $want.RelativePath -DifferenceObject (Get-SiteHash $site).RelativePath |
            Where-Object SideIndicator -eq '=>'
        foreach ($e in $extra) { Remove-Item -Path (Join-Path -Path $site -ChildPath $e.InputObject) }
        Invoke-Command -ComputerName $server -ScriptBlock { Start-WebAppPool -Name LabAppPool }
    }
    $diff = Compare-Object -ReferenceObject $want -DifferenceObject (Get-SiteHash $site) -Property RelativePath, Hash
    try { $status = (Invoke-WebRequest -Uri "http://$($server):8080/").StatusCode } catch { $status = $_.Exception.Message }
    [pscustomobject]@{
        Server      = $server
        Status      = $status
        Differences = @($diff).Count
        Result      = if (-not $diff) { 'MATCHES PACKAGE' } else { 'DIFFERENT' }
    }
}
