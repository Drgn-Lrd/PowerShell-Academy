<#
.SYNOPSIS
    Checks the certificates on a list of servers and reports any that need attention.

.DESCRIPTION
    Runs Get-CertReport (below) on every server in -ServerFile, and shows the
    certificates that are Expired or inside -WarnDays, plus any server that
    couldn't be reached. Changes nothing.

.PARAMETER ServerFile
    A text file with one exact server name per line.

.PARAMETER WarnDays
    How many days ahead counts as Warning. 1 to 365. The default is 60.

.EXAMPLE
    .\day-19-Get-CertAttention.ps1
    Checks every server in C:\Lab\servers.txt with a 60-day warning.

.EXAMPLE
    .\day-19-Get-CertAttention.ps1 -WarnDays 30 | Export-Csv C:\Lab\Reports\attention.csv -NoTypeInformation
    Saves the certificates needing attention in the next 30 days to a CSV.

.NOTES
    Day 19 example: the same job as the messy sample, rewritten to be read cold.
#>
[CmdletBinding()]
param(
    [ValidateScript({ Test-Path -Path $_ -PathType Leaf })]
    [string]$ServerFile = 'C:\Lab\servers.txt',

    [ValidateRange(1, 365)]
    [int]$WarnDays = 60
)

#region Functions
function Get-CertReport {
    <#
    .SYNOPSIS
        Lists this computer's certificates with their days left and a state.
    .PARAMETER WarnDays
        How many days ahead counts as Warning.
    .EXAMPLE
        Get-CertReport -WarnDays 60
    #>
    param([int]$WarnDays = 60)
    foreach ($cert in Get-ChildItem -Path Cert:\LocalMachine\My) {
        $daysLeft = ($cert.NotAfter - (Get-Date)).Days
        [pscustomobject]@{
            Subject  = $cert.Subject
            DaysLeft = $daysLeft
            State    = if ($daysLeft -lt 0) { 'Expired' } elseif ($daysLeft -le $WarnDays) { 'Warning' } else { 'OK' }
        }
    }
}
#endregion

#region Main
# Trim and skip blanks: the list is often pasted from a spreadsheet.
$servers = Get-Content -Path $ServerFile | ForEach-Object { $_.Trim() } | Where-Object { $_ }

# Send the function's code to each server, so it runs there, not here.
$remote = @{
    ComputerName  = $servers
    ScriptBlock   = ${function:Get-CertReport}
    ArgumentList  = $WarnDays
    ErrorAction   = 'SilentlyContinue'
    ErrorVariable = 'unreachable'
}
$results = Invoke-Command @remote

$results | Where-Object State -ne 'OK' |
    Select-Object -Property PSComputerName, Subject, DaysLeft, State

foreach ($err in $unreachable) {
    [pscustomobject]@{ PSComputerName = $err.TargetObject; Subject = '(not reached)'; DaysLeft = $null; State = 'Unknown' }
}
#endregion
