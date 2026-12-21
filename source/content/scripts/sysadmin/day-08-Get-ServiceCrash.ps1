<#
    Sysadmin Day 8 example: why does this service keep stopping?

    For each server: the service's state, then its crash events from the
    System log and the latest error events from the Application log in the
    last day, one row each, so the ticket gets the event IDs and text.
#>
param(
    [Parameter(Mandatory)]
    [string]$ServiceName,

    # The source name the program uses in the Application log, if different.
    [string]$ProviderName = $ServiceName,

    [string[]]$ComputerName = @('LAB-WEB01'),

    [int]$Hours = 24
)

$since = (Get-Date).AddHours(-$Hours)

foreach ($server in $ComputerName) {
    $svc = Get-Service -Name $ServiceName -ComputerName $server -ErrorAction SilentlyContinue
    [pscustomobject]@{ Server = $server; Time = Get-Date; Source = 'Service'; Id = ''; Message = "State: $($svc.Status), start type: $($svc.StartType)" }

    # Crashes and failed starts recorded by the Service Control Manager.
    Get-WinEvent -ComputerName $server -ErrorAction SilentlyContinue -FilterHashtable @{
        LogName = 'System'; Id = 7031, 7034, 7000, 7023, 7024; StartTime = $since
    } | ForEach-Object {
        [pscustomobject]@{ Server = $server; Time = $_.TimeCreated; Source = $_.ProviderName; Id = $_.Id; Message = $_.Message }
    }

    # The program's own errors usually say why.
    Get-WinEvent -ComputerName $server -ErrorAction SilentlyContinue -FilterHashtable @{
        LogName = 'Application'; ProviderName = $ProviderName; Level = 2; StartTime = $since
    } | ForEach-Object {
        [pscustomobject]@{ Server = $server; Time = $_.TimeCreated; Source = $_.ProviderName; Id = $_.Id; Message = $_.Message }
    }
}
