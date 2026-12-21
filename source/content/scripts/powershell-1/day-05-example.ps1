<#
    Day 5 example: delete old log files, safely.

    By default this only SHOWS what it would delete (using -WhatIf).
    To really delete, change $previewOnly to $false.
#>

# The folder to clean, and how old (in days) a file must be to go.
$logFolder   = 'C:\Lab\Logs'
$olderThan   = 30

# Safety switch. $true = preview only. $false = really delete.
$previewOnly = $true

# Work out the cutoff date: today minus 30 days.
$cutoff = (Get-Date).AddDays(-$olderThan)

# Find .log files in the folder whose last change was before the cutoff.
#   -Path    where to look
#   -Filter  only names ending in .log
#   -File    files only, not folders
$oldFiles = Get-ChildItem -Path $logFolder -Filter '*.log' -File |
    Where-Object { $_.LastWriteTime -lt $cutoff }

Write-Output "Found $($oldFiles.Count) log files older than $olderThan days in $logFolder."

# Pass the files to Remove-Item.
# -WhatIf:$previewOnly turns the preview on or off from one variable.
$oldFiles | Remove-Item -WhatIf:$previewOnly
