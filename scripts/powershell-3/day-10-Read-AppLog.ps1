<#
.SYNOPSIS
    Sorts application log lines into request errors, other errors and
    warnings with switch -Regex, and returns one object for each.

.EXAMPLE
    .\day-10-Read-AppLog.ps1 -Path C:\Lab\WebLogs\app-1218.log -Verbose
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidateScript({ Test-Path -Path $_ -PathType Leaf })]
    [string]$Path
)

$skipped = 0
switch -Regex (Get-Content -Path $Path) {
    # date, time, ERROR Request from <ip> <url> <status> ... code <code>
    '^(?<date>\S+) (?<time>\S+) ERROR Request from (?<ip>[\d.]+) (?<url>\S+) (?<status>\d{3}).*code (?<code>E\d+)' {
        [pscustomobject]@{
            Time   = [datetime]"$($Matches.date) $($Matches.time)"
            Kind   = 'Request error'
            Detail = "$($Matches.url) returned $($Matches.status) ($($Matches.code)) for $($Matches.ip)"
        }
        continue
    }
    # date, time, ERROR <message> Error code <code>
    '^(?<date>\S+) (?<time>\S+) ERROR (?<msg>.+?)\s+Error code (?<code>E\d+)' {
        [pscustomobject]@{
            Time   = [datetime]"$($Matches.date) $($Matches.time)"
            Kind   = 'Error'
            Detail = "$($Matches.msg) ($($Matches.code))"
        }
        continue
    }
    # date, time, WARN <message>
    '^(?<date>\S+) (?<time>\S+) WARN\s+(?<msg>.+)' {
        [pscustomobject]@{
            Time   = [datetime]"$($Matches.date) $($Matches.time)"
            Kind   = 'Warning'
            Detail = $Matches.msg
        }
        continue
    }
    default { $skipped++ }
}
Write-Verbose "$skipped lines matched none of the patterns."
