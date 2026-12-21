<#
    Day 3 example: a script with a planted bug, for practising with the debugger.

    It should report only the .log files in C:\Lab\Logs older than 30 days,
    with their age. It reports every log file, even new ones. Why?

    Try: set a breakpoint on the "foreach" line (F9 in the ISE, or
    Set-PSBreakpoint -Line), run it, and check $cutoff and $files.
#>
[CmdletBinding()]
param(
    [int]$Days = 30
)

$cutoff = (Get-Date).AddDays($Days)
Write-Debug "Cutoff: $cutoff"

$files = Get-ChildItem -Path C:\Lab\Logs -Filter *.log
Write-Debug "Found $($files.Count) log files"

foreach ($file in $files) {
    if ($file.LastWriteTime -lt $cutoff) {
        [pscustomobject]@{
            Name    = $file.Name
            AgeDays = ((Get-Date) - $file.LastWriteTime).Days
        }
    }
}
