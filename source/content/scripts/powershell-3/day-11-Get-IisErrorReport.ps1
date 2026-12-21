<#
.SYNOPSIS
    Reads IIS W3C log files and reports the URLs with the most errors,
    with how many errors, which status codes, and the slowest time.

.DESCRIPTION
    Each request line is matched against a pattern built from the column
    shapes. Lines that don't fit are counted and reported with -Verbose,
    rather than being turned into wrong values.

.EXAMPLE
    .\day-11-Get-IisErrorReport.ps1 -Path C:\Lab\WebLogs\iis -Top 5 -Verbose
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidateScript({ Test-Path -Path $_ -PathType Container })]
    [string]$Path,

    [int]$Top = 10,

    [ValidateRange(400, 599)]
    [int]$MinStatus = 500
)

# date time s-ip cs-method cs-uri-stem cs-uri-query s-port cs-username c-ip cs(User-Agent) cs(Referer) sc-status sc-substatus sc-win32-status time-taken
$pattern = '^(?<date>\S+) (?<time>\S+) (?<server>[\d.]+) (?<method>[A-Z]+) (?<url>\S+) \S+ \d+ \S+ (?<client>[\d.]+) \S+ \S+ (?<status>\d{3}) \d+ \d+ (?<ms>\d+)$'

$bad = 0
$requests = foreach ($file in Get-ChildItem -Path $Path -Filter *.log) {
    foreach ($line in Get-Content -Path $file.FullName) {
        if ($line.StartsWith('#')) { continue }
        if ($line -match $pattern) {
            [pscustomobject]@{
                Log    = $file.Name
                Url    = $Matches.url
                Status = [int]$Matches.status
                Ms     = [int]$Matches.ms
            }
        } else {
            $bad++
        }
    }
}
Write-Verbose "$($requests.Count) requests read, $bad lines didn't match the pattern."

$requests | Where-Object Status -ge $MinStatus | Group-Object -Property Url | ForEach-Object {
    [pscustomobject]@{
        Url      = $_.Name
        Errors   = $_.Count
        Statuses = ($_.Group.Status | Sort-Object -Unique) -join ', '
        Logs     = ($_.Group.Log | Sort-Object -Unique) -join ', '
        SlowMs   = ($_.Group.Ms | Measure-Object -Maximum).Maximum
    }
} | Sort-Object -Property Errors -Descending | Select-Object -First $Top
