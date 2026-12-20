<#
.SYNOPSIS
    Changes one top-level setting in appsettings.json with a maintenance-
    window check, a backup, a retried app pool restart, verification, and
    automatic rollback, writing each outcome to the event log.

.DESCRIPTION
    Event IDs (source LabTools, Application log):
      1000 change started   1001 change verified
      1002 rolled back      1003 rollback FAILED - needs a person
    Register the source once per server first:
      New-EventLog -LogName Application -Source LabTools

.EXAMPLE
    .\day-17-Set-AppSettingSafely.ps1 -Name Port -Value 8443 -IgnoreWindow -Confirm:$false
#>
[CmdletBinding(SupportsShouldProcess, ConfirmImpact = 'High')]
param(
    [string]$Path = 'C:\Lab\Config\appsettings.json',
    [Parameter(Mandatory)][ValidateSet('Server', 'Port', 'AllowedHosts')][string]$Name,
    [Parameter(Mandatory)][string]$Value,
    [string]$AppPool = 'LabAppPool',
    [switch]$IgnoreWindow
)

function Write-ChangeEvent([int]$Id, [string]$Type, [string]$Message) {
    try { Write-EventLog -LogName Application -Source LabTools -EventId $Id -EntryType $Type -Message $Message -ErrorAction Stop }
    catch { Write-Warning "Couldn't write event $Id ($($_.Exception.Message)). Message was: $Message" }
}

function Invoke-WithRetry([scriptblock]$ScriptBlock, [int]$MaxAttempts = 3) {
    for ($attempt = 1; $attempt -le $MaxAttempts; $attempt++) {
        try { return (& $ScriptBlock) }
        catch {
            Write-Warning "Attempt $attempt of $MaxAttempts failed: $($_.Exception.Message)"
            if ($attempt -eq $MaxAttempts) { throw }
            Start-Sleep -Seconds (2 * $attempt)
        }
    }
}

function Test-Setting([string]$File) {
    # Valid JSON, the value is what we asked for, and the port (if changed) is a real port number.
    try { $cfg = Get-Content -Path $File -Raw | ConvertFrom-Json } catch { return $false }
    if ("$($cfg.$Name)" -ne $Value) { return $false }
    if ($Name -eq 'Port' -and -not ($Value -match '^\d+$' -and [int]$Value -ge 1 -and [int]$Value -le 65535)) { return $false }
    return $true
}

# 1. Window
$now = Get-Date
$inWindow = ($now.DayOfWeek -in 'Saturday', 'Sunday') -or $now.Hour -ge 22 -or $now.Hour -lt 5
if (-not $inWindow -and -not $IgnoreWindow) { throw "Outside the maintenance window (weekends, or 22:00 to 05:00). Use -IgnoreWindow only with approval." }
if (-not $inWindow) { Write-Warning 'Running outside the maintenance window because -IgnoreWindow was used.' }

$old = (Get-Content -Path $Path -Raw | ConvertFrom-Json).$Name
if ("$old" -eq $Value) { "No change needed: $Name is already $Value."; return }
if (-not $PSCmdlet.ShouldProcess("$env:COMPUTERNAME $Path", "Set $Name from '$old' to '$Value'")) { return }

# 2. Backup
$backup = "$Path.$((Get-Date).ToString('yyyyMMdd-HHmmss')).bak"
Copy-Item -Path $Path -Destination $backup
Write-ChangeEvent 1000 Information "Change started on ${env:COMPUTERNAME}: $Name '$old' to '$Value'. Backup: $backup"

try {
    # 3. Change and restart, with retries
    $cfg = Get-Content -Path $Path -Raw | ConvertFrom-Json
    $cfg.$Name = if ($Value -match '^\d+$') { [int]$Value } else { $Value }
    $cfg | ConvertTo-Json -Depth 10 | Set-Content -Path $Path
    Invoke-WithRetry { Restart-WebAppPool -Name $AppPool -ErrorAction Stop }

    # 4. Verify
    if (-not (Test-Setting -File $Path)) { throw "Verification failed: $Name doesn't read back as a valid '$Value'." }
    Write-ChangeEvent 1001 Information "Change verified on ${env:COMPUTERNAME}: $Name is now '$Value'."
    [pscustomobject]@{ Server = $env:COMPUTERNAME; Setting = $Name; Old = $old; New = $Value; Result = 'Changed and verified' }
} catch {
    # 5. Roll back, and verify the rollback
    $reason = $_.Exception.Message
    Copy-Item -Path $backup -Destination $Path -Force
    try { Invoke-WithRetry { Restart-WebAppPool -Name $AppPool -ErrorAction Stop } } catch { }
    $restored = "$((Get-Content -Path $Path -Raw | ConvertFrom-Json).$Name)" -eq "$old"
    if ($restored) {
        Write-ChangeEvent 1002 Warning "Rolled back on ${env:COMPUTERNAME}: $reason"
        [pscustomobject]@{ Server = $env:COMPUTERNAME; Setting = $Name; Old = $old; New = $Value; Result = "Rolled back: $reason" }
    } else {
        Write-ChangeEvent 1003 Error "ROLLBACK FAILED on ${env:COMPUTERNAME}: $reason. Restore $backup by hand."
        throw "Rollback failed on ${env:COMPUTERNAME}. Restore $backup by hand."
    }
}
