<#
    Sysadmin Day 14 example: summarize the errors in an IIS log.

    Reads the newest log for a site (by site ID), keeps the requests that
    didn't return 2xx or 3xx, and counts them by status, substatus and
    page. Paste the result into the ticket as text.
#>
param(
    [int]$SiteId = 2,

    [string]$LogRoot = 'C:\inetpub\logs\LogFiles'
)

$folder = Join-Path -Path $LogRoot -ChildPath "W3SVC$SiteId"
$log = Get-ChildItem -Path $folder -Filter *.log | Sort-Object -Property LastWriteTime | Select-Object -Last 1

# The #Fields: line lists the columns, so read it instead of assuming.
$fieldsLine = Get-Content -Path $log.FullName | Where-Object { $_ -like '#Fields:*' } | Select-Object -First 1
$header = $fieldsLine.Substring(9).Trim() -split ' '

$errors = Get-Content -Path $log.FullName | Where-Object { $_ -notmatch '^#' } |
    ConvertFrom-Csv -Delimiter ' ' -Header $header |
    Where-Object { [int]$_.'sc-status' -ge 400 }

Write-Output "Log: $($log.FullName), $($errors.Count) error requests"
$errors | Group-Object -Property 'sc-status', 'sc-substatus', 'cs-uri-stem' |
    Sort-Object -Property Count -Descending |
    Select-Object -Property Count, Name
