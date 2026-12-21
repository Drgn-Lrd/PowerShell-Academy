<#
    IIS Day 10 example: one day's LabApp logs from every web server, as one report.

    Reads each server's log for the day through the admin share, adds the server
    name to every line, and prints the slowest pages, the busiest clients and
    the errors by URL.
#>
param(
    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02'),
    [datetime]$Date = (Get-Date).AddDays(-2),
    [int]$Top = 5
)

$all = foreach ($server in $ComputerName) {
    $file = "\\$server\C$\inetpub\logs\LogFiles\W3SVC2\u_ex$($Date.ToString('yyMMdd')).log"
    if (-not (Test-Path -Path $file)) { Write-Warning "$server : no log for $($Date.ToString('yyyy-MM-dd'))"; continue }
    $lines = Get-Content -Path $file
    $fields = ($lines | Where-Object { $_ -like '#Fields:*' } | Select-Object -Last 1) -replace '^#Fields:\s*', '' -split ' '
    $lines | Where-Object { $_ -notlike '#*' } | ConvertFrom-Csv -Delimiter ' ' -Header $fields |
        Select-Object -Property @{ Name = 'Server'; Expression = { $server } }, *
}

"Requests read: $(@($all).Count) from $($ComputerName -join ', ')"
''
'Slowest pages (average ms):'
$all | Group-Object -Property cs-uri-stem | ForEach-Object {
    [pscustomobject]@{ Page = $_.Name; Requests = $_.Count; AverageMs = [math]::Round(($_.Group | Measure-Object -Property time-taken -Average).Average) }
} | Sort-Object -Property AverageMs -Descending | Select-Object -First $Top | Format-Table -AutoSize

'Busiest clients:'
$all | Group-Object -Property c-ip | Sort-Object -Property Count -Descending | Select-Object -First $Top -Property Count, Name | Format-Table -AutoSize

'Errors (500 and up) by server and page:'
$all | Where-Object { [int]$_.'sc-status' -ge 500 } | Group-Object -Property Server, cs-uri-stem | Select-Object -Property Count, Name | Format-Table -AutoSize
