<#
.SYNOPSIS
    Reports the state of every certificate in this computer's Personal store.

.DESCRIPTION
    Lists each certificate with its subject, expiry date, days left and a
    state label:
        Expired  - already past its expiry date
        Warning  - expires within the warning window (60 days)
        OK       - otherwise
    Certificates without a private key are flagged, because IIS can't use
    them for HTTPS.

    This script only READS. It changes nothing.

.EXAMPLE
    .\Get-CertState.ps1
    Shows the report on screen.

.EXAMPLE
    .\Get-CertState.ps1 | Export-Csv C:\Lab\Reports\certs.csv -NoTypeInformation
    Saves the report as a CSV.

.NOTES
    Day 17 lab script. Built from the Day 11 to 16 lessons.
#>

# --- Settings -----------------------------------------------------------
# Days before expiry at which a certificate counts as "Warning".
$warnDays = 60

# The store to check. LocalMachine\My is where server certificates live.
$store = 'Cert:\LocalMachine\My'

# --- Collect ------------------------------------------------------------
# Capture "now" once, so every certificate is judged against the same moment.
$now   = Get-Date
$certs = Get-ChildItem -Path $store

# --- Judge each certificate ---------------------------------------------
foreach ($cert in $certs) {

    # Whole days until expiry. Negative = already expired.
    $daysLeft = ($cert.NotAfter - $now).Days

    # Apply the rules, most serious first.
    if ($daysLeft -lt 0) {
        $state = 'Expired'
    }
    elseif ($daysLeft -le $warnDays) {
        $state = 'Warning'
    }
    else {
        $state = 'OK'
    }

    # Output one tidy object per certificate. Because we OUTPUT objects
    # (instead of formatting them), the caller can sort, filter or export them.
    [PSCustomObject]@{
        Computer      = $env:COMPUTERNAME
        Subject       = $cert.Subject
        Expires       = $cert.NotAfter
        DaysLeft      = $daysLeft
        State         = $state
        HasPrivateKey = $cert.HasPrivateKey
        Thumbprint    = $cert.Thumbprint
    }
}
