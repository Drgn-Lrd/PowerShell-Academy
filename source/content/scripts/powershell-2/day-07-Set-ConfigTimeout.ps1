<#
    Day 7 example: change one setting in a config file and log it.

    Changes the Timeout value in a config file, and writes a log line with
    the value read before the change and the value read back after it.
    Run it with -WhatIf first to see what it would do.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [ValidateScript({ Test-Path -Path $_ -PathType Leaf })]
    [string]$Path = 'C:\Lab\Config\web2.config',

    [ValidateRange(5, 300)]
    [int]$Timeout = 45,

    [string]$LogPath = 'C:\Lab\Logs\changes.log'
)

function Write-Log {
    param([string]$Message, [string]$Level = 'INFO')
    $line = '{0}  {1,-6}  {2}  {3}  {4}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Level, $env:USERNAME, $env:COMPUTERNAME, $Message
    Add-Content -Path $LogPath -Value $line
}

$pattern = 'key="Timeout" value="(\d+)"'
$name    = Split-Path -Path $Path -Leaf

# 1. Read the value as it is now.
$hit = Select-String -Path $Path -Pattern $pattern
if (-not $hit) {
    Write-Log -Level FAILED -Message "${name}: no Timeout setting found, nothing changed"
    throw "$name has no Timeout setting. Nothing was changed."
}
$before = $hit.Matches[0].Groups[1].Value

if ($before -eq "$Timeout") {
    Write-Log -Message "${name}: Timeout is already $Timeout, nothing to do"
    "Timeout is already $Timeout in $name."
    return
}

# 2. Change it, unless this is a -WhatIf run.
if ($PSCmdlet.ShouldProcess($Path, "Set Timeout from $before to $Timeout")) {
    (Get-Content -Path $Path) -replace $pattern, "key=""Timeout"" value=""$Timeout""" | Set-Content -Path $Path

    # 3. Read it back, and log what is really there now.
    $after = (Select-String -Path $Path -Pattern $pattern).Matches[0].Groups[1].Value
    if ($after -eq "$Timeout") {
        Write-Log -Level CHANGE -Message "${name}: Timeout $before -> $after"
        "Changed Timeout in $name from $before to $after. Logged in $LogPath."
    } else {
        Write-Log -Level FAILED -Message "${name}: Timeout should be $Timeout but reads $after"
        Write-Warning "Timeout in $name reads $after after the change. Check the file."
    }
}
