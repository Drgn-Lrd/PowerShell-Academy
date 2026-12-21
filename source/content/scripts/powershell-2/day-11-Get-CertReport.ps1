<#
    Day 11 example: a certificate report you can run on any server.

    Get-CertReport lists every certificate in the computer's Personal store
    with its days left and a state: Expired, Warning (inside -WarnDays) or
    OK. It also flags certificates with no private key and self-signed ones.
#>
function Get-CertReport {
    [CmdletBinding()]
    param(
        [ValidateRange(1, 365)]
        [int]$WarnDays = 60
    )
    $now = Get-Date
    foreach ($cert in Get-ChildItem -Path Cert:\LocalMachine\My) {
        $daysLeft = ($cert.NotAfter - $now).Days
        $state = if ($daysLeft -lt 0) { 'Expired' } elseif ($daysLeft -le $WarnDays) { 'Warning' } else { 'OK' }

        # Things worth a second look, even when the date is fine.
        $flags = @()
        if (-not $cert.HasPrivateKey)       { $flags += 'NoPrivateKey' }
        if ($cert.Subject -eq $cert.Issuer) { $flags += 'SelfSigned' }

        [pscustomobject]@{
            Computer   = $env:COMPUTERNAME
            Subject    = $cert.Subject
            Thumbprint = $cert.Thumbprint
            Expires    = $cert.NotAfter
            DaysLeft   = $daysLeft
            State      = $state
            Flags      = $flags -join ', '
        }
    }
}

# Cleans a thumbprint copied from the certificate console, and checks it.
function ConvertTo-CleanThumbprint {
    param([Parameter(Mandatory)][string]$Thumbprint)
    $clean = ($Thumbprint -replace '[^0-9A-Fa-f]', '').ToUpper()
    if ($clean.Length -ne 40) { throw "That thumbprint has $($clean.Length) hex characters after cleaning, not 40. Copy it again." }
    $clean
}

Get-CertReport -WarnDays 60 | Sort-Object -Property DaysLeft |
    Format-Table -Property Subject, DaysLeft, State, Flags -AutoSize
