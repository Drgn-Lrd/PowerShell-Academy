<#
    Sysadmin Day 20 reference: check (and with -Fix, repair) LabApp's
    database setting on every web server.

    For each server: the database name in appsettings.json, the app pool
    state and the HTTP status of the site. With -Fix it backs the file up,
    corrects the setting, starts the pool and checks the site again.
    Supports -WhatIf, so the change can be previewed per server.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02'),

    [string]$ExpectedDatabase = 'LabApp',

    [switch]$Fix
)

$path = 'C:\inetpub\LabApp\appsettings.json'

foreach ($server in $ComputerName) {
    $before = Invoke-Command -ComputerName $server -ArgumentList $path -ScriptBlock {
        param($Path)
        [pscustomobject]@{
            Database = (Get-Content -Path $Path -Raw | ConvertFrom-Json).Database.Name
            Pool     = (Get-WebAppPoolState -Name LabAppPool).Value
        }
    }

    if ($Fix -and $before.Database -ne $ExpectedDatabase) {
        if ($PSCmdlet.ShouldProcess($server, "Set Database.Name to '$ExpectedDatabase' in $path and start LabAppPool")) {
            Invoke-Command -ComputerName $server -ArgumentList $path, $ExpectedDatabase -ScriptBlock {
                param($Path, $Name)
                Copy-Item -Path $Path -Destination "$Path.before-fix" -Force
                $settings = Get-Content -Path $Path -Raw | ConvertFrom-Json
                $settings.Database.Name = $Name
                $settings | ConvertTo-Json -Depth 5 | Set-Content -Path $Path
                Start-WebAppPool -Name LabAppPool
            }
        }
    }

    try {
        $status = (Invoke-WebRequest -Uri "http://$($server):8080/" -UseBasicParsing).StatusCode
    }
    catch {
        $status = $_.Exception.Message
    }

    $after = Invoke-Command -ComputerName $server -ArgumentList $path -ScriptBlock {
        param($Path)
        [pscustomobject]@{
            Database = (Get-Content -Path $Path -Raw | ConvertFrom-Json).Database.Name
            Pool     = (Get-WebAppPoolState -Name LabAppPool).Value
        }
    }

    [pscustomobject]@{
        Server   = $server
        Database = $after.Database
        Pool     = $after.Pool
        Http     = "$status"
    }
}
