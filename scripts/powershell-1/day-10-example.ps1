<#
    Day 10 example: one set of data, three outputs.

    Collects service information once, then saves:
      - a CSV (for Excel or the next script)
      - an HTML page (for people)
    and shows a short table on screen.

    Each file name includes the computer name and today's date,
    so reports from different servers and days never overwrite each other.
#>

# Where reports go.
$reportFolder = 'C:\Lab\Reports'

# Build a file name like LAB-WEB01_services_2026-12-19
$stamp    = Get-Date -Format 'yyyy-MM-dd'
$baseName = "$($env:COMPUTERNAME)_services_$stamp"

# Collect the data ONCE, keeping only the properties we want.
$services = Get-Service |
    Select-Object -Property Name, DisplayName, Status, StartType |
    Sort-Object -Property Status, Name

# Output 1: CSV. -NoTypeInformation keeps the file clean in 5.1.
$services | Export-Csv -Path "$reportFolder\$baseName.csv" -NoTypeInformation

# Output 2: HTML. -PreContent adds a heading above the table.
$services |
    ConvertTo-Html -Title "Services on $env:COMPUTERNAME" -PreContent "<h1>Services on $env:COMPUTERNAME ($stamp)</h1>" |
    Out-File -FilePath "$reportFolder\$baseName.html"

# Output 3: the screen. Format goes LAST, and only here.
$services | Where-Object Status -eq 'Stopped' | Format-Table -AutoSize

Write-Output "Reports saved to $reportFolder as $baseName.csv and .html"
