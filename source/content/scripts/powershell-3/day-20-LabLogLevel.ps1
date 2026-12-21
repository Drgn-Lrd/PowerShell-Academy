<#
.SYNOPSIS
    LabLogLevel: read and change the LabApp log level on named servers, with
    a dry run, backup, verification, automatic rollback and event log entries.

.DESCRIPTION
    Dot-source this file to try the functions, or save it as
    LabLogLevel\LabLogLevel.psm1 in a module folder.

    Event IDs (source LabTools, Application log):
      1100 change started   1101 change verified
      1102 rolled back      1103 rollback FAILED - needs a person

    Change history:
      1.0.0  2026-12-20  First version.
#>

#region Read
function Get-LabLogLevel {
    <#
    .SYNOPSIS
        Shows the LabApp default log level on each named server.
    .DESCRIPTION
        Reads Logging.LogLevel.Default from appsettings.json. Read-only.
        Servers that can't be reached get a row with Reached set to False.
    .PARAMETER ComputerName
        The servers to check, by exact name.
    .PARAMETER ConfigPath
        Where appsettings.json is on each server.
    .EXAMPLE
        Get-LabLogLevel -ComputerName LAB-WEB01, LAB-WEB02
        The log level on both web servers.
    .OUTPUTS
        PSCustomObject with Server, Reached, Level and Detail.
    .LINK
        Set-LabLogLevel
    #>
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][string[]]$ComputerName,
        [string]$ConfigPath = 'C:\Lab\Config\appsettings.json'
    )
    foreach ($name in $ComputerName) {
        try {
            $level = Invoke-Command -ComputerName $name -ErrorAction Stop -ScriptBlock {
                (Get-Content -Path $using:ConfigPath -Raw | ConvertFrom-Json).Logging.LogLevel.Default
            }
            [pscustomobject]@{ Server = $name; Reached = $true; Level = "$level"; Detail = '' }
        } catch {
            [pscustomobject]@{ Server = $name; Reached = $false; Level = ''; Detail = $_.Exception.Message }
        }
    }
}
#endregion

#region Change
function Set-LabLogLevel {
    <#
    .SYNOPSIS
        Changes the LabApp default log level on each named server, safely.
    .DESCRIPTION
        For each server: checks the file, skips it if the level is already
        right, backs the file up, changes the level, recycles LabAppPool,
        reads the level back, and restores the backup if anything fails.
        Writes events 1100-1103 (source LabTools). Never stops the whole run
        because one server failed.
    .PARAMETER ComputerName
        The servers to change, by exact name.
    .PARAMETER Level
        The new default log level. Debug is for troubleshooting only:
        set it back to Warning when you're done.
    .PARAMETER ConfigPath
        Where appsettings.json is on each server.
    .EXAMPLE
        Set-LabLogLevel -ComputerName LAB-WEB01, LAB-WEB02 -Level Debug -WhatIf
        Shows what would change, and changes nothing.
    .EXAMPLE
        Set-LabLogLevel -ComputerName LAB-WEB01 -Level Warning
        Puts LAB-WEB01 back to the normal level after troubleshooting.
    .OUTPUTS
        PSCustomObject with Server, Old, New and Result, one per server.
    .LINK
        Get-LabLogLevel
    #>
    [CmdletBinding(SupportsShouldProcess, ConfirmImpact = 'Medium')]
    param(
        [Parameter(Mandatory)][string[]]$ComputerName,
        [Parameter(Mandatory)][ValidateSet('Debug', 'Information', 'Warning', 'Error')][string]$Level,
        [string]$ConfigPath = 'C:\Lab\Config\appsettings.json'
    )
    foreach ($name in $ComputerName) {
        $row = [pscustomobject]@{ Server = $name; Old = ''; New = $Level; Result = '' }
        try {
            $old = (Get-LabLogLevel -ComputerName $name -ConfigPath $ConfigPath)
            if (-not $old.Reached) { $row.Result = "Not reached: $($old.Detail)"; $row; continue }
            $row.Old = $old.Level
            if ($old.Level -eq $Level) { $row.Result = 'No change needed'; $row; continue }
            if (-not $PSCmdlet.ShouldProcess("$name $ConfigPath", "Set log level from $($old.Level) to $Level")) { $row.Result = 'Preview only'; $row; continue }

            $row.Result = Invoke-Command -ComputerName $name -ErrorAction Stop -ScriptBlock {
                $path = $using:ConfigPath; $new = $using:Level
                function Write-Change([int]$Id, [string]$Type, [string]$Msg) {
                    try { Write-EventLog -LogName Application -Source LabTools -EventId $Id -EntryType $Type -Message $Msg -ErrorAction Stop } catch { }
                }
                $backup = "$path.$((Get-Date).ToString('yyyyMMdd-HHmmss')).bak"
                Copy-Item -Path $path -Destination $backup
                Write-Change 1100 Information "Log level change started on ${env:COMPUTERNAME}: $new. Backup $backup"
                try {
                    $cfg = Get-Content -Path $path -Raw | ConvertFrom-Json
                    $cfg.Logging.LogLevel.Default = $new
                    $cfg | ConvertTo-Json -Depth 10 | Set-Content -Path $path
                    Restart-WebAppPool -Name LabAppPool -ErrorAction Stop
                    $check = (Get-Content -Path $path -Raw | ConvertFrom-Json).Logging.LogLevel.Default
                    if ($check -ne $new) { throw "Read back '$check', expected '$new'." }
                    Write-Change 1101 Information "Log level verified on ${env:COMPUTERNAME}: $new"
                    'Changed and verified'
                } catch {
                    $reason = $_.Exception.Message
                    Copy-Item -Path $backup -Destination $path -Force
                    try { Restart-WebAppPool -Name LabAppPool -ErrorAction Stop } catch { }
                    if ((Get-FileHash -Path $path).Hash -eq (Get-FileHash -Path $backup).Hash) {
                        Write-Change 1102 Warning "Rolled back on ${env:COMPUTERNAME}: $reason"
                        "Rolled back: $reason"
                    } else {
                        Write-Change 1103 Error "ROLLBACK FAILED on ${env:COMPUTERNAME}: $reason. Restore $backup by hand."
                        "ROLLBACK FAILED: restore $backup by hand"
                    }
                }
            }
        } catch {
            $row.Result = "Failed: $($_.Exception.Message)"
        }
        $row
    }
}
#endregion
