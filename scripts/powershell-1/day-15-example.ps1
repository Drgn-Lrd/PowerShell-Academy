<#
    Day 15 example: label every certificate OK, Warning or Expired.

    Rules:
      Expired  - expiry date has passed
      Warning  - expires within $warnDays days
      OK       - everything else
    Also flags certificates with no private key, since IIS can't use those for HTTPS.
#>

$warnDays = 60
$now      = Get-Date

Get-ChildItem -Path Cert:\LocalMachine\My |
    Select-Object -Property Subject, NotAfter,
        @{ Name = 'DaysLeft'; Expression = { ($_.NotAfter - $now).Days } },
        @{ Name = 'State'; Expression = {
            # This block runs once per certificate; $_ is the certificate.
            if ($_.NotAfter -lt $now) {
                'Expired'
            }
            elseif ($_.NotAfter -lt $now.AddDays($warnDays)) {
                'Warning'
            }
            else {
                'OK'
            }
        } },
        @{ Name = 'KeyNote'; Expression = {
            if (-not $_.HasPrivateKey) { 'No private key' } else { '' }
        } } |
    Sort-Object -Property NotAfter
