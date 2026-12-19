<#
    Day 7 example: from "I don't know what's in there" to a useful report.

    Goal: list this machine's certificates with their expiry dates.
    The default display hides the expiry date, so we use what we
    learned from Get-Member to ask for it.
#>

# Step 1 (done once, at the prompt): discover the properties.
#   Get-ChildItem -Path Cert:\LocalMachine\My | Get-Member
# That shows NotAfter is the expiry date and HasPrivateKey says
# whether the private key is present (needed to use it for HTTPS).

# Step 2: ask for exactly those properties.
Get-ChildItem -Path Cert:\LocalMachine\My |
    Select-Object -Property Subject, NotAfter, HasPrivateKey, Thumbprint |
    Sort-Object -Property NotAfter     # soonest expiry first
