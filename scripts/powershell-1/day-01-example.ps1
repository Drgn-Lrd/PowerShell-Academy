<#
    Day 1 example: a quick health check of THIS machine.

    It answers three questions:
      1. What's this machine called?
      2. How long since it last restarted?
      3. Are any services set to start automatically, but stopped?

    It only READS information. It changes nothing.
#>

# $env:COMPUTERNAME holds this machine's name.
# Write-Output sends text to the screen.
Write-Output "Health check for $env:COMPUTERNAME"

# Ask Windows for operating system details.
# Get-CimInstance reads management information. Win32_OperatingSystem is the "class" holding OS facts.
$os = Get-CimInstance -ClassName Win32_OperatingSystem

# Subtracting the last boot time from now gives how long it has been running.
$uptime = (Get-Date) - $os.LastBootUpTime
Write-Output "Up for $($uptime.Days) days and $($uptime.Hours) hours"

# Find services that SHOULD be running (StartType Automatic) but AREN'T (Status Stopped).
# Where-Object keeps only the items that match the test inside the { }.
$problems = Get-Service | Where-Object { $_.StartType -eq 'Automatic' -and $_.Status -eq 'Stopped' }

# Show them, or say all is well.
if ($problems) {
    Write-Output 'Automatic services that are stopped:'
    $problems | Select-Object Name, DisplayName
} else {
    Write-Output 'All automatic services are running.'
}
