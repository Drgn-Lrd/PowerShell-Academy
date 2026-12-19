<#
    Sysadmin Day 6 example: start a cause-and-effect note from evidence.

    Reads a timeline file (CSV with Time, Source, Server, What), sorts it,
    and writes a text file with the timeline plus the five headings a
    closing note needs. You fill in the headings; the script gets the
    order and the sources right.
#>
param(
    [Parameter(Mandatory)]
    [string]$TimelinePath,

    [string]$Ticket = 'TICKET',

    [string]$OutFolder = 'C:\Lab\Notes'
)

$rows = Import-Csv -Path $TimelinePath | Sort-Object -Property Time

# One line per event: time, source in brackets, what happened.
$timeline = foreach ($row in $rows) {
    '{0}  [{1}] {2}: {3}' -f $row.Time, $row.Source, $row.Server, $row.What
}

$servers = ($rows.Server | Sort-Object -Unique) -join ', '

$note = @"
Cause and effect for $Ticket
Servers: $servers

Timeline (server local time)
$($timeline -join "`r`n")

What changed:
What it caused:
Effect (who, what, how long):
Fix (exact change, servers by name):
Prevention (check, monitor or process step, with its ticket):
"@

$outFile = Join-Path -Path $OutFolder -ChildPath "$Ticket-cause-and-effect.txt"
Set-Content -Path $outFile -Value $note
Write-Output "Wrote $outFile"
Get-Content -Path $outFile
