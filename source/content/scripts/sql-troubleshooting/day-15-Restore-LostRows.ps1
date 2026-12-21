<#
    SQL Day 15 reference solution: copy rows a mistake deleted back from a restored copy.

    Counts the rows that match -Filter in the live table and in the restored
    copy, copies across only the rows the live table is missing (matched on
    -Key), and counts again. With -WhatIf it only counts. Running it twice
    copies nothing the second time. Restore the copy first (Day 6's script).
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [string]$ServerInstance = 'LAB-SQL01',
    [string]$Database = 'LabApp',
    [string]$RestoredCopy = 'LabApp_Restore',
    [string]$Table = 'dbo.Orders',
    [string]$Key = 'OrderID',
    [string]$Filter = "Status = 'Open'"
)

$sql = @{ ServerInstance = $ServerInstance; ErrorAction = 'Stop' }
if (-not (Invoke-Sqlcmd @sql -Query 'SELECT name FROM sys.databases' | Where-Object -Property name -eq $RestoredCopy)) {
    throw "$RestoredCopy isn't on $ServerInstance yet: restore it first with Day 6's script."
}
$count = "SELECT COUNT(*) AS Rows FROM $Table WHERE $Filter"
$liveBefore = (Invoke-Sqlcmd @sql -Database $Database -Query $count).Rows
$copyRows = (Invoke-Sqlcmd @sql -Database $RestoredCopy -Query $count).Rows
Write-Host "$Database $Table where $Filter : $liveBefore rows. $RestoredCopy : $copyRows rows."
if ($copyRows -eq 0) { throw "$RestoredCopy has no matching rows: was it restored to a point before the mistake?" }

$copied = 0
if ($PSCmdlet.ShouldProcess("$Database.$Table", "Copy the rows missing since the mistake from $RestoredCopy")) {
    Invoke-Sqlcmd @sql -Database $Database -Query "INSERT INTO $Table SELECT r.* FROM $RestoredCopy.$Table AS r
        WHERE r.$Filter AND NOT EXISTS (SELECT 1 FROM $Table AS o WHERE o.$Key = r.$Key)" | Out-Null
    $copied = $copyRows - $liveBefore
}
$liveAfter = (Invoke-Sqlcmd @sql -Database $Database -Query $count).Rows

[pscustomobject]@{
    Table       = "$Database.$Table"
    Filter      = $Filter
    LiveBefore  = $liveBefore
    InCopy      = $copyRows
    LiveAfter   = $liveAfter
    Result      = if ($liveAfter -ge $copyRows) { 'RESTORED' } else { 'NOT YET' }
}
