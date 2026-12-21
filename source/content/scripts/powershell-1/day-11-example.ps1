<#
    Day 11 example: certificate report for this machine.

    Lists every certificate in the computer's Personal store with:
      - who it's for (Subject)
      - when it expires (NotAfter) and how many days are left
      - whether the private key is present (needed for HTTPS)
      - its thumbprint
#>

# The store to read. LocalMachine\My = the computer's Personal store.
$store = 'Cert:\LocalMachine\My'

Get-ChildItem -Path $store |
    Select-Object -Property Subject,
        NotAfter,
        @{ Name = 'DaysLeft'; Expression = { ($_.NotAfter - (Get-Date)).Days } },
        HasPrivateKey,
        Thumbprint |
    Sort-Object -Property NotAfter

# DaysLeft subtracts today from the expiry date. The result is a
# "TimeSpan" (a length of time), and .Days gives whole days.
# A negative number means it has already expired.
