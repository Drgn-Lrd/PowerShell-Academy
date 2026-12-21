<#
    Sysadmin Day 13 example: what certificate does each server's site serve?

    For each server: the https binding's thumbprint, the certificate's
    subject and days left, and whether any of the app's config files still
    point at a different thumbprint. It changes nothing.
#>
param(
    [string]$SiteName = 'LabApp',

    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02'),

    # Where the app keeps config files that might hold a thumbprint.
    [string]$ConfigFolder = 'C:\inetpub\LabApp'
)

Invoke-Command -ComputerName $ComputerName -ArgumentList $SiteName, $ConfigFolder -ScriptBlock {
    param($Site, $Folder)

    $binding = Get-WebBinding -Name $Site -Protocol https
    $cert = Get-ChildItem -Path Cert:\LocalMachine\My | Where-Object Thumbprint -eq $binding.certificateHash

    # Any 40-character hex value in the config files that isn't the bound one.
    $stale = Get-ChildItem -Path $Folder -Recurse -File -Include *.json, *.config |
        Select-String -Pattern '[0-9A-Fa-f]{40}' -AllMatches |
        Where-Object { $_.Matches.Value -notcontains $binding.certificateHash } |
        ForEach-Object { Split-Path -Path $_.Path -Leaf }

    [pscustomobject]@{
        Server   = $env:COMPUTERNAME
        Subject  = $cert.Subject
        DaysLeft = ($cert.NotAfter - (Get-Date)).Days
        Config   = if ($stale) { 'Old thumbprint in: ' + ($stale -join ', ') } else { 'Matches the binding' }
    }
} | Select-Object -Property Server, Subject, DaysLeft, Config
