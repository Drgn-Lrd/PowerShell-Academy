<#
    Day 17 example: install the LabCert module for the current user.

    Builds the module folder, writes LabCert.psm1 (the functions from Days 7 and 11)
    and a manifest, then loads it and lists what it exports. Run it again after you
    change the functions: it overwrites the files and reloads with -Force.
#>
param(
    [string]$Version = '1.0.0'
)

$folder = Join-Path -Path $HOME -ChildPath 'Documents\WindowsPowerShell\Modules\LabCert'
New-Item -Path $folder -ItemType Directory -Force | Out-Null

$code = @'
# LabCert.psm1: certificate tools for lab servers.

function Get-CertReport {
    [CmdletBinding()]
    param([ValidateRange(1, 365)][int]$WarnDays = 60)
    $now = Get-Date
    foreach ($cert in Get-ChildItem -Path Cert:\LocalMachine\My) {
        $daysLeft = ($cert.NotAfter - $now).Days
        $state = if ($daysLeft -lt 0) { 'Expired' } elseif ($daysLeft -le $WarnDays) { 'Warning' } else { 'OK' }
        [pscustomobject]@{
            Computer = $env:COMPUTERNAME
            Subject  = $cert.Subject
            DaysLeft = $daysLeft
            State    = $state
            Flags    = (Get-CertFlag -Certificate $cert) -join ', '
        }
    }
}

function ConvertTo-CleanThumbprint {
    param([Parameter(Mandatory)][string]$Thumbprint)
    $clean = ($Thumbprint -replace '[^0-9A-Fa-f]', '').ToUpper()
    if ($clean.Length -ne 40) { throw "That thumbprint has $($clean.Length) hex characters after cleaning, not 40. Copy it again." }
    $clean
}

# Private helper: not exported, so only this module can call it.
function Get-CertFlag {
    param($Certificate)
    if (-not $Certificate.HasPrivateKey) { 'NoPrivateKey' }
    if ($Certificate.Subject -eq $Certificate.Issuer) { 'SelfSigned' }
}

Export-ModuleMember -Function Get-CertReport, ConvertTo-CleanThumbprint
'@
Set-Content -Path (Join-Path -Path $folder -ChildPath 'LabCert.psm1') -Value $code

$manifest = @{
    Path              = Join-Path -Path $folder -ChildPath 'LabCert.psd1'
    RootModule        = 'LabCert.psm1'
    ModuleVersion     = $Version
    Author            = 'Lab Team'
    Description       = 'Certificate reports for lab servers'
    FunctionsToExport = 'Get-CertReport', 'ConvertTo-CleanThumbprint'
}
New-ModuleManifest @manifest

Import-Module LabCert -Force
Get-Module LabCert | Select-Object -Property Name, Version
Get-Command -Module LabCert | Select-Object -Property Name
