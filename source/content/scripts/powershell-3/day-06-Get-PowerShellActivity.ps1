<#
.SYNOPSIS
    Lists the PowerShell script blocks recorded on this server in the last
    few hours, with the suspicious ones first.

.DESCRIPTION
    Reads event 4104 from the PowerShell Operational log. Warnings (level 3)
    are script blocks PowerShell itself flagged as suspicious. Each result
    shows who ran it and the first line of the code.

.EXAMPLE
    .\day-06-Get-PowerShellActivity.ps1 -Hours 72
#>
[CmdletBinding()]
param(
    [ValidateRange(1, 720)]
    [int]$Hours = 24
)

$filter = @{
    LogName   = 'Microsoft-Windows-PowerShell/Operational'
    Id        = 4104
    StartTime = (Get-Date).AddHours(-$Hours)
}
$events = Get-WinEvent -FilterHashtable $filter -ErrorAction SilentlyContinue
if (-not $events) {
    Write-Warning "No script blocks recorded in the last $Hours hours. Is script block logging turned on?"
    return
}

$events | ForEach-Object {
    # The message starts with a fixed phrase, then the code itself.
    $code = $_.Message -replace '^Creating Scriptblock text \(\d+ of \d+\):\s*', ''
    $code = ($code -split 'ScriptBlock ID:')[0].Trim()
    [pscustomobject]@{
        Time       = $_.TimeCreated
        User       = $_.UserId
        Suspicious = ($_.Level -eq 3)
        Code       = if ($code.Length -gt 80) { $code.Substring(0, 80) + '...' } else { $code }
    }
} | Sort-Object -Property @{ Expression = 'Suspicious'; Descending = $true }, @{ Expression = 'Time'; Descending = $true }
