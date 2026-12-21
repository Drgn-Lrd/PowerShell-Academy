<#
    Sysadmin Day 18 example: disk check for an alert, before and after.

    For each server: percent used on C:, free GB, and the size of the IIS
    log folders and how much of that is older than the retention limit.
    Run it before the fix and after, and paste both into the ticket.
#>
param(
    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02'),

    [int]$RetentionDays = 30
)

Invoke-Command -ComputerName $ComputerName -ArgumentList $RetentionDays -ScriptBlock {
    param($Days)
    $drive = Get-PSDrive -Name C
    $logs = Get-ChildItem -Path C:\inetpub\logs\LogFiles -Recurse -File -ErrorAction SilentlyContinue
    $old = $logs | Where-Object LastWriteTime -lt (Get-Date).AddDays(-$Days)

    [pscustomobject]@{
        Server   = $env:COMPUTERNAME
        PctUsed  = [math]::Round($drive.Used / ($drive.Used + $drive.Free) * 100)
        LogsGB   = [math]::Round(($logs | Measure-Object -Property Length -Sum).Sum / 1GB, 1)
        OldLogGB = [math]::Round(($old | Measure-Object -Property Length -Sum).Sum / 1GB, 1)
    }
} | Select-Object -Property Server, PctUsed, LogsGB, OldLogGB
