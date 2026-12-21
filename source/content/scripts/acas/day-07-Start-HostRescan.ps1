<#
    ACAS Day 7 example: re-scan the servers you fixed, and wait for the results.

    For each server: finds its address, creates an on-demand scan of just
    that address with the credentialed policy, launches it, and waits until
    the result is finished. Hands back the scan result IDs for the ticket.
#>
param(
    [Parameter(Mandatory)]
    [string[]]$ComputerName,

    [string]$PolicyId = '21',
    [string]$CredentialId = '41',

    # How long to wait for each scan before giving up
    [int]$TimeoutMinutes = 120
)

. C:\Lab\Scripts\day-02-AcasHelpers.ps1

foreach ($server in $ComputerName) {
    $ip = (Resolve-DnsName -Name $server).IPAddress
    $scan = Invoke-AcasApi -Path scan -Method POST -Body @{
        name        = "Re-scan $server ($(Get-Date -Format 'yyyy-MM-dd'))"
        type        = 'policy'
        policy      = @{ id = $PolicyId }
        credentials = @( @{ id = $CredentialId } )
        ipList      = $ip
        repository  = @{ id = '1' }
        schedule    = @{ type = 'template' }
    }
    $resultId = (Invoke-AcasApi -Path "scan/$($scan.id)/launch" -Method POST).scanResult.id

    # Wait for the scan to finish; never read results from a scan that's still running
    $deadline = (Get-Date).AddMinutes($TimeoutMinutes)
    do {
        Start-Sleep -Seconds 30
        $result = Invoke-AcasApi -Path "scanResult/$($resultId)?fields=status,scannedIPs,finishTime"
    } until ($result.status -in 'Completed', 'Error', 'Partial' -or (Get-Date) -gt $deadline)

    [pscustomobject]@{
        Server     = $server
        IP         = $ip
        ScanResult = $resultId
        Status     = $result.status
        Scanned    = $result.scannedIPs
    }
}
