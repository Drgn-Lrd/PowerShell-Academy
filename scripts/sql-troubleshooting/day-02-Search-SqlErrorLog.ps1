<#
    SQL Day 2 example: search the error logs for the messages that matter.

    Reads the current and previous error log of an instance (through
    sp_readerrorlog) and returns every line that matches any of the search
    words, newest first, with which log it came from. If the instance isn't
    running, read the ERRORLOG file through the admin share instead.
#>
param(
    [string]$ServerInstance = 'LAB-SQL01',

    # Text to look for: error numbers or words
    [string[]]$Pattern = @('Error:', 'Login failed', 'shutdown', 'denied', 'could not'),

    # 0 is the current log, 1 the one before, and so on
    [int[]]$LogNumber = @(0, 1)
)

$found = foreach ($number in $LogNumber) {
    $rows = Invoke-Sqlcmd -ServerInstance $ServerInstance -Query "EXEC sp_readerrorlog $number, 1"
    foreach ($row in $rows) {
        foreach ($p in $Pattern) {
            if ($row.Text -like "*$p*") {
                [pscustomobject]@{ Log = "ERRORLOG$(if ($number) { ".$number" })"; Time = $row.LogDate; Text = $row.Text }
                break
            }
        }
    }
}

$found | Sort-Object -Property Time -Descending
