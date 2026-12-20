<#
    ACAS Day 5 example: is each server ready for a credentialed scan?

    For every server: does TCP 445 answer, can the C$ share be reached, and
    what state is Remote Registry in. READY means a credentialed scan should
    be able to log in and read the registry. Attach the output to the ticket.
#>
param(
    [string[]]$ComputerName = (Import-Csv -Path C:\Lab\ACAS\inventory.csv).Name
)

foreach ($server in $ComputerName) {
    $smb = (Test-NetConnection -ComputerName $server -Port 445).TcpTestSucceeded
    $share = Test-Path -Path "\\$server\C$"
    $rr = Get-Service -Name RemoteRegistry -ComputerName $server -ErrorAction SilentlyContinue

    # The scan can use Remote Registry if it's running, or if it's allowed to start it
    $rrOk = $rr -and ($rr.Status -eq 'Running')

    $problems = @()
    if (-not $smb) { $problems += 'port 445 closed' }
    if (-not $share) { $problems += 'C$ not reachable' }
    if (-not $rr) { $problems += 'Remote Registry not found' }
    elseif (-not $rrOk) { $problems += "Remote Registry $($rr.Status), $($rr.StartType)" }

    [pscustomobject]@{
        Server = $server
        Ready  = if ($problems) { 'NO' } else { 'READY' }
        Why    = $problems -join '; '
    }
}
