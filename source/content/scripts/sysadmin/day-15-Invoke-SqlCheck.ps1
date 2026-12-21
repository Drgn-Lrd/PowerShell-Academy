<#
    Sysadmin Day 15 example: the everyday SQL checks, as one report.

    Runs read-only queries against each SQL server: version, databases
    that aren't ONLINE, and data drives under the free-space limit.
    One row per finding, plus an OK row when a server has none.
#>
param(
    [string[]]$ServerInstance = @('LAB-SQL01'),

    [int]$MinPctFree = 25
)

$diskQuery = @'
SELECT DISTINCT vs.volume_mount_point AS Drive,
       CAST(vs.available_bytes * 100.0 / vs.total_bytes AS decimal(5,1)) AS PctFree
FROM sys.master_files AS mf
CROSS APPLY sys.dm_os_volume_stats(mf.database_id, mf.file_id) AS vs
'@

foreach ($server in $ServerInstance) {
    $findings = @()
    $version = (Invoke-Sqlcmd -ServerInstance $server -Query 'SELECT @@VERSION').Column1
    $edition = ($version -split ' - ')[0]

    foreach ($db in Invoke-Sqlcmd -ServerInstance $server -Query 'SELECT name, state_desc, recovery_model_desc FROM sys.databases') {
        if ($db.state_desc -ne 'ONLINE') { $findings += "Database $($db.name) is $($db.state_desc)" }
    }
    foreach ($drive in Invoke-Sqlcmd -ServerInstance $server -Query $diskQuery) {
        if ($drive.PctFree -lt $MinPctFree) { $findings += "Drive $($drive.Drive) has $($drive.PctFree)% free (limit $MinPctFree%)" }
    }

    if (-not $findings) { $findings = @('OK') }
    foreach ($f in $findings) {
        [pscustomobject]@{ Server = $server; Version = $edition; Finding = $f }
    }
}
