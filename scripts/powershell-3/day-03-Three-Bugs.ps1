<#
    Expert Day 3 lab: three planted bugs. Find each one with the debugger
    (breakpoints and stepping), not by adding Write-Host lines.

    What it should do: for every server in C:\Lab\servers.txt that answers,
    report how many days are left on each certificate, and list the servers
    that didn't answer at the end.
#>
[CmdletBinding()]
param(
    [string]$ServerFile = 'C:\Lab\servers.txt',
    [int]$WarnDays = 60
)

$servers = Get-Content -Path $ServerFile
$offline = @()

foreach ($server in $servers) {
    $ok = Test-Connection -ComputerName $server -Count 1 -Quiet
    if ($ok) {
        $offline += $server
        continue
    }
    $certs = Get-ChildItem -Path Cert:\LocalMachine\My
    foreach ($cert in $certs) {
        $daysLeft = ((Get-Date) - $cert.NotAfter).Days
        [pscustomobject]@{
            Server   = $server
            Subject  = $cert.Subject
            DaysLeft = $daysLeft
            Warn     = $daysLeft -lt $WarnDay
        }
    }
}

"Servers that didn't answer: $($offline -join ', ')"
