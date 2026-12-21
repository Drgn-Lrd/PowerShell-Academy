<#
    Day 13 example: move an app to a new database server, safely.

    Changes the SqlServer setting (and the matching Server= in the connection
    string) in every config file given, with backups, read-back checks and an
    all-or-nothing rollback. Logs every step. Supports -WhatIf.

    Example:
        .\day-13-Move-AppDatabase.ps1 -WhatIf
        .\day-13-Move-AppDatabase.ps1 -RestartService W3SVC
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [string[]]$Path = @('C:\Lab\Config\web1.config', 'C:\Lab\Config\web2.config', 'C:\Lab\Config\web3.config'),
    [string]$OldServer = 'LAB-SQL01',
    [ValidatePattern('^LAB-SQL\d{2}$')]
    [string]$NewServer = 'LAB-SQL02',
    [string]$RestartService,
    [string]$LogPath = 'C:\Lab\Logs\changes.log'
)

function Write-Log {
    param([string]$Message, [string]$Level = 'INFO')
    $line = '{0}  {1,-6}  {2}  {3}  {4}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Level, $env:USERNAME, $env:COMPUTERNAME, $Message
    Add-Content -Path $LogPath -Value $line
}
function Get-SqlServerSetting {
    param([string]$File)
    $xml = [xml](Get-Content -Path $File -Raw)
    [pscustomobject]@{
        Setting = $xml.SelectSingleNode("//appSettings/add[@key='SqlServer']").value
        ConnStr = $xml.SelectSingleNode("//connectionStrings/add[@name='Main']").connectionString
    }
}

# ---- 1. Check everything before changing anything ----
foreach ($f in $Path) {
    if (-not (Test-Path -Path $f -PathType Leaf)) { throw "Pre-check: $f doesn't exist. Nothing was changed." }
}
$todo = foreach ($f in $Path) {
    $now = Get-SqlServerSetting -File $f
    if ($now.Setting -eq $NewServer) { Write-Log "$(Split-Path $f -Leaf): already on $NewServer"; continue }
    if ($now.Setting -ne $OldServer) { throw "Pre-check: $f points at $($now.Setting), not $OldServer. Nothing was changed." }
    $f
}
if (-not $todo) { "Every file already points at $NewServer. Nothing to do."; return }

# ---- 2 to 4. Back up, change, verify: all or nothing ----
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$done  = @()
try {
    foreach ($f in $todo) {
        $name = Split-Path -Path $f -Leaf
        if (-not $PSCmdlet.ShouldProcess($f, "Change SqlServer from $OldServer to $NewServer")) { continue }

        Copy-Item -Path $f -Destination "$f.$stamp.bak" -ErrorAction Stop
        $done += $f

        $xml = [xml](Get-Content -Path $f -Raw)
        $xml.SelectSingleNode("//appSettings/add[@key='SqlServer']").value = $NewServer
        $cs = $xml.SelectSingleNode("//connectionStrings/add[@name='Main']")
        $cs.connectionString = $cs.connectionString -replace "Server=$OldServer;", "Server=$NewServer;"
        $xml.Save($f)

        $check = Get-SqlServerSetting -File $f
        if ($check.Setting -ne $NewServer -or $check.ConnStr -notmatch "Server=$NewServer;") {
            throw "Verify failed on ${name}: SqlServer reads $($check.Setting)"
        }
        Write-Log -Level CHANGE -Message "${name}: SqlServer $OldServer -> $NewServer (backup $name.$stamp.bak)"
        "Changed $name"
    }
}
catch {
    Write-Log -Level FAILED -Message "$($_.Exception.Message) Rolling back $($done.Count) file(s)."
    foreach ($f in $done) { Copy-Item -Path "$f.$stamp.bak" -Destination $f -Force }
    Write-Warning "Stopped and rolled back $($done.Count) file(s): $($_.Exception.Message)"
    return
}

if ($WhatIfPreference) { 'Preview only: nothing was changed.'; return }

# ---- 5. Restart only what needs it, once, and only if something changed ----
if ($done -and $RestartService -and $PSCmdlet.ShouldProcess($RestartService, 'Restart service')) {
    Restart-Service -Name $RestartService
    Write-Log -Level CHANGE -Message "Restarted $RestartService after changing $($done.Count) file(s)"
}
"Done: $($done.Count) file(s) changed. See $LogPath."
