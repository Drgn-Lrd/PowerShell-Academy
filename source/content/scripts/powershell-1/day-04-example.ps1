<#
    Day 4 example: keep help current on a machine with no internet access.

    Assumes someone has already run Save-Help on an internet-connected
    machine and copied the files to the share below.

    Run in an ELEVATED Windows PowerShell 5.1 window.
#>

# Where the saved help files live. Change this to your share.
$helpSource = '\\FILESERVER\HelpFiles'

# Check the share is reachable before trying. Test-Path returns True or False.
if (-not (Test-Path -Path $helpSource)) {
    # Write-Warning prints in yellow so it stands out.
    Write-Warning "Can't reach $helpSource. Check the path and your access."
    return    # stop the script here
}

# Update help from the share.
# -ErrorAction SilentlyContinue hides the normal "no help for this module" errors,
# and -ErrorVariable collects them in $helpErrors in case we want to look later.
Update-Help -SourcePath $helpSource -ErrorAction SilentlyContinue -ErrorVariable helpErrors

# Report how it went.
Write-Output "Help updated from $helpSource on $env:COMPUTERNAME."
Write-Output "Modules with no help available: $($helpErrors.Count)"
