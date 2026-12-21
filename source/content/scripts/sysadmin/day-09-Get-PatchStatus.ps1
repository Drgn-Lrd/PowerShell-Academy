<#
    Sysadmin Day 9 example: a patch status report, one row per server.

    For each server: the newest update and when it was installed, the last
    restart, and whether any of the three reboot-pending signs is set.
    Run it before and after the patch window and attach both CSV files.
#>
param(
    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02', 'LAB-SQL01'),

    [string]$OutFile = "C:\Lab\Notes\patch-status-$(Get-Date -Format 'yyyy-MM-dd_HHmm').csv"
)

$rows = foreach ($server in $ComputerName) {
    try {
        Invoke-Command -ComputerName $server -ErrorAction Stop -ScriptBlock {
            $newest = Get-HotFix | Sort-Object -Property InstalledOn -Descending | Select-Object -First 1
            $cv = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion'
            $pending = (Test-Path -Path "$cv\Component Based Servicing\RebootPending") -or
                       (Test-Path -Path "$cv\WindowsUpdate\Auto Update\RebootRequired")
            $boot = (Get-CimInstance -ClassName Win32_OperatingSystem).LastBootUpTime

            [pscustomobject]@{
                Server        = $env:COMPUTERNAME
                NewestUpdate  = $newest.HotFixID
                InstalledOn   = $newest.InstalledOn
                LastBoot      = $boot
                RebootPending = $pending -or ($boot -lt $newest.InstalledOn)
            }
        }
    }
    catch {
        [pscustomobject]@{ Server = $server; NewestUpdate = 'NOT REACHED'; InstalledOn = $null; LastBoot = $null; RebootPending = $null }
    }
}

$rows | Select-Object -Property Server, NewestUpdate, InstalledOn, LastBoot, RebootPending |
    Export-Csv -Path $OutFile -NoTypeInformation
$rows | Format-Table -Property Server, NewestUpdate, InstalledOn, LastBoot, RebootPending -AutoSize
Write-Output "Saved $OutFile"
