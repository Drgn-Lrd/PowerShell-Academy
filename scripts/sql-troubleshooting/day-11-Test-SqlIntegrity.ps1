<#
    SQL Day 11 example: DBCC CHECKDB on every database of an instance, with PASS or FAIL.

    Runs CHECKDB WITH NO_INFOMSGS, TABLERESULTS on each online database
    (except tempdb), and for each error gives the table, index ID, page and
    minimum repair level. Point it at a server with restored copies to check
    backups without loading production.
#>
param(
    [string]$ServerInstance = 'LAB-SQL01',
    [string[]]$Database
)

$sql = @{ ServerInstance = $ServerInstance }
if (-not $Database) {
    $Database = (Invoke-Sqlcmd @sql -Query "SELECT name, state_desc FROM sys.databases" | Where-Object { $_.state_desc -eq 'ONLINE' -and $_.name -ne 'tempdb' }).name
}

foreach ($db in $Database) {
    $rows = @(Invoke-Sqlcmd @sql -Query "DBCC CHECKDB ([$db]) WITH NO_INFOMSGS, TABLERESULTS")
    $errors = @($rows | Where-Object { $_.Level -ge 16 -and $_.ObjectId -gt 0 })
    if (-not $errors) {
        [pscustomobject]@{ Database = $db; Result = 'PASS'; Errors = 0; Table = ''; IndexId = ''; Page = ''; Repair = '' }
        continue
    }
    $repair = ($rows | Where-Object { $_.RepairLevel } | Select-Object -First 1).RepairLevel
    foreach ($e in $errors | Sort-Object -Property ObjectId, IndexId, Page -Unique) {
        $table = (Invoke-Sqlcmd @sql -Database $db -Query "SELECT OBJECT_NAME($($e.ObjectId)) AS TableName").TableName
        [pscustomobject]@{
            Database = $db
            Result   = 'FAIL'
            Errors   = $errors.Count
            Table    = $table
            IndexId  = $e.IndexId
            Page     = "$($e.File):$($e.Page)"
            Repair   = $repair
        }
    }
}
