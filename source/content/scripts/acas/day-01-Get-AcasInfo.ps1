<#
    ACAS Day 1 example: who am I in Tenable.sc, and what was scanned lately?

    Shows your account and role, then the newest scan results with readable
    times, so you can see at a glance whether the weekly scan ran.
#>
param(
    # How many recent scan results to show
    [int]$Last = 5
)

# The keys come out of the vault just before they're used, and only into a header
$headers = @{ 'x-apikey' = (Get-Secret -Name LabAcasApiKey -AsPlainText) }
$base = 'https://lab-acas/rest'

$me = (Invoke-RestMethod -Uri "$base/currentUser" -Headers $headers).response
"Signed in as $($me.username), role $($me.role.name), group $($me.group.name)"

$results = (Invoke-RestMethod -Uri "$base/scanResult?fields=name,status,startTime,scannedIPs" -Headers $headers).response.usable

$results |
    Select-Object -First $Last -Property id, name, status,
        @{ Name = 'Started'; Expression = { [DateTimeOffset]::FromUnixTimeSeconds([int64]$_.startTime).LocalDateTime } },
        scannedIPs
