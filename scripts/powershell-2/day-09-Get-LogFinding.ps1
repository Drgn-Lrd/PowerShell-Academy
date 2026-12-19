<#
    Day 9 example: pull every IP address and error code out of a folder of logs.

    Reports one row per error line with the file, time, IP address (if any)
    and error code, then a count of each error code.
#>
param(
    [string]$Folder = 'C:\Lab\WebLogs'
)

# One pattern per piece, with names, so each one is easy to read and test.
$timePattern = '^(?<time>\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)'
$ipPattern   = '(?<ip>\b\d{1,3}(\.\d{1,3}){3}\b)'
$codePattern = 'code (?<code>E\d{4})'

$rows = foreach ($hit in Select-String -Path "$Folder\*.log" -Pattern 'ERROR') {
    $line = $hit.Line
    $time = if ($line -match $timePattern) { $Matches.time } else { '' }
    $ip   = if ($line -match $ipPattern)   { $Matches.ip }   else { '' }
    $code = if ($line -match $codePattern) { $Matches.code } else { '(none)' }

    [pscustomobject]@{
        File = $hit.Filename
        Time = $time
        IP   = $ip
        Code = $code
    }
}

$rows | Format-Table -AutoSize

'Errors by code:'
$rows | Group-Object -Property Code | Sort-Object -Property Count -Descending |
    Select-Object -Property Count, Name
