<#
    Day 2 example: "Where am I?" check.

    Run this at the start of any session to confirm:
      - which machine you're on
      - which PowerShell you're running
      - whether you're elevated (administrator)
#>

# Machine name, from an environment variable Windows always sets.
$computer = $env:COMPUTERNAME

# Version details live in the built-in $PSVersionTable variable.
$version = $PSVersionTable.PSVersion
$edition = $PSVersionTable.PSEdition    # 'Desktop' means 5.1, 'Core' means 7

# Work out whether this session is elevated.
# Step 1: get the identity of whoever is running this window.
$identity  = [Security.Principal.WindowsIdentity]::GetCurrent()
# Step 2: wrap it so we can ask about group membership.
$principal = New-Object Security.Principal.WindowsPrincipal($identity)
# Step 3: ask "is this the built-in Administrator role?"
$isAdmin   = $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

# Report it all in one tidy block.
Write-Output "Machine:     $computer"
Write-Output "PowerShell:  $version ($edition)"
Write-Output "Elevated:    $isAdmin"

# A friendly warning if elevated, as a reminder to be careful.
if ($isAdmin) {
    Write-Warning 'This window is running as administrator. Double-check every command.'
}
