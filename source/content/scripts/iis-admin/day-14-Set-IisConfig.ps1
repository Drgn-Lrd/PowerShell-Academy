<#
    IIS Day 14 example: apply a data file of IIS settings to every server it names, or report drift.

    Reads the .psd1 file, then on each server compares each pool and site
    setting with the file. -ReportOnly (or -WhatIf) only reports: OK or DRIFT.
    Without it, the script changes only what differs and says CHANGED.
    Running it twice in a row changes nothing the second time.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [string]$Path = 'C:\Lab\IIS\LabApp.psd1',
    [switch]$ReportOnly
)

$config = Import-PowerShellDataFile -Path $Path
$apply = (-not $ReportOnly) -and $PSCmdlet.ShouldProcess(($config.Servers -join ', '), "Apply $(Split-Path -Path $Path -Leaf)")

foreach ($server in $config.Servers) {
    Invoke-Command -ComputerName $server -ArgumentList $config, $apply -ScriptBlock {
        param($Config, $Apply)
        function Test-Setting($Item, $Setting, $Want, $Have, [scriptblock]$Fix) {
            if ([string]$Want -eq [string]$Have) { $action = 'OK' }
            elseif ($Apply) { & $Fix; $action = 'CHANGED' }
            else { $action = 'DRIFT' }
            [pscustomobject]@{ Server = $env:COMPUTERNAME; Item = $Item; Setting = $Setting; Want = $Want; Have = $Have; Action = $action }
        }
        foreach ($pool in $Config.AppPools) {
            $path = "IIS:\AppPools\$($pool.Name)"
            if (-not (Test-Path -Path $path)) {
                if ($Apply) { New-WebAppPool -Name $pool.Name | Out-Null; $made = 'CREATED' } else { $made = 'MISSING' }
                [pscustomobject]@{ Server = $env:COMPUTERNAME; Item = "Pool $($pool.Name)"; Setting = 'Exists'; Want = 'Yes'; Have = 'No'; Action = $made }
                if (-not $Apply) { continue }
            }
            $p = Get-ItemProperty -Path $path
            Test-Setting "Pool $($pool.Name)" 'Runtime' $pool.ManagedRuntimeVersion $p.managedRuntimeVersion { Set-ItemProperty -Path $path -Name managedRuntimeVersion -Value $pool.ManagedRuntimeVersion }
            Test-Setting "Pool $($pool.Name)" 'StartMode' $pool.StartMode $p.startMode { Set-ItemProperty -Path $path -Name startMode -Value $pool.StartMode }
            Test-Setting "Pool $($pool.Name)" 'IdleTimeout' $pool.IdleTimeout $p.processModel.idleTimeout { Set-ItemProperty -Path $path -Name processModel.idleTimeout -Value $pool.IdleTimeout }
            Test-Setting "Pool $($pool.Name)" 'RecycleTime' $pool.RecycleTime $p.recycling.periodicRestart.time { Set-ItemProperty -Path $path -Name recycling.periodicRestart.time -Value $pool.RecycleTime }
        }
        foreach ($site in $Config.Sites) {
            $s = Get-Website -Name $site.Name
            if (-not $s) {
                [pscustomobject]@{ Server = $env:COMPUTERNAME; Item = "Site $($site.Name)"; Setting = 'Exists'; Want = 'Yes'; Have = 'No'; Action = 'MISSING (build it first)' }
                continue
            }
            Test-Setting "Site $($site.Name)" 'Path' $site.PhysicalPath $s.PhysicalPath { Set-ItemProperty -Path "IIS:\Sites\$($site.Name)" -Name physicalPath -Value $site.PhysicalPath }
            Test-Setting "Site $($site.Name)" 'Pool' $site.AppPool $s.ApplicationPool { Set-ItemProperty -Path "IIS:\Sites\$($site.Name)" -Name applicationPool -Value $site.AppPool }
            $http = [bool](Get-WebBinding -Name $site.Name -Protocol http -Port $site.HttpPort)
            Test-Setting "Site $($site.Name)" 'HttpBinding' "*:$($site.HttpPort):" $(if ($http) { "*:$($site.HttpPort):" } else { 'none' }) { New-WebBinding -Name $site.Name -Protocol http -Port $site.HttpPort }
        }
    }
}
