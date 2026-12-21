<#
    ACAS Day 9 example: export findings open longer than a limit.

    Writes a dated CSV of findings at or above a severity that were first
    seen more than -Days ago, with the age in days and whether the host's
    last scan is current. Prints a short summary by host.
#>
param(
    [int]$Days = 30,

    # 3 = High and Critical
    [ValidateRange(1, 4)]
    [int]$MinSeverity = 3,

    [string]$Folder = 'C:\Lab\ACAS\Exports'
)

. C:\Lab\Scripts\day-02-AcasHelpers.ps1

$rows = Get-AcasVuln -Filter @{ severity = ($MinSeverity..4) -join ','; firstSeen = "$($Days):all" }

$report = foreach ($f in $rows) {
    $lastSeen = ConvertFrom-AcasTime $f.lastSeen
    [pscustomobject]@{
        Host      = $f.dnsName
        IP        = $f.ip
        Plugin    = $f.pluginID
        Name      = $f.pluginName
        Severity  = $f.severity.name
        DaysOpen  = ((Get-Date) - (ConvertFrom-AcasTime $f.firstSeen)).Days
        LastSeen  = $lastSeen.ToString('yyyy-MM-dd')
        Current   = ((Get-Date) - $lastSeen).Days -le 8
        Solution  = $f.solution
    }
}

$file = Join-Path -Path $Folder -ChildPath "open-over-$Days-days-$(Get-Date -Format 'yyyy-MM-dd').csv"
$report | Export-Csv -Path $file -NoTypeInformation
"Saved $(@($report).Count) findings to $file"
$report | Group-Object -Property Host | Select-Object -Property Name, Count
