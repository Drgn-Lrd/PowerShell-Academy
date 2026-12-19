<#
    Sysadmin Day 4 example: a change that collects its own evidence.

    Checks a service before and after a restart and writes everything
    a ticket needs into one dated folder: before.csv, after.csv and
    a log of each step. Attach the folder's files to the ticket.
#>
param(
    [string]$ServiceName = 'Spooler',
    [string]$EvidenceRoot = 'C:\Lab\Notes'
)

$server = $env:COMPUTERNAME
$stamp  = Get-Date -Format 'yyyy-MM-dd_HHmm'
$folder = Join-Path -Path $EvidenceRoot -ChildPath "$server-$ServiceName-$stamp"
New-Item -Path $folder -ItemType Directory -Force | Out-Null
$log = Join-Path -Path $folder -ChildPath 'log.txt'

function Write-Log {
    param([string]$Message)
    $line = "$(Get-Date -Format 'HH:mm:ss')  $Message"
    Add-Content -Path $log -Value $line
    $line
}

Write-Log "Start, on $server as $(whoami)"
Get-Service -Name $ServiceName | Select-Object -Property Name, Status, StartType |
    Export-Csv -Path (Join-Path $folder 'before.csv') -NoTypeInformation
Write-Log "Saved before.csv"

Restart-Service -Name $ServiceName
Write-Log "Restarted $ServiceName"

Get-Service -Name $ServiceName | Select-Object -Property Name, Status, StartType |
    Export-Csv -Path (Join-Path $folder 'after.csv') -NoTypeInformation
Write-Log "Saved after.csv. Evidence is in $folder"

Get-ChildItem -Path $folder | Select-Object -Property Name, Length
