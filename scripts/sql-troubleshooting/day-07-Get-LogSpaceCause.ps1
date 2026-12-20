<#
    SQL Day 7 example: why is a transaction log filling up?

    For each database: log size and percent used, and the reason its space
    can't be reused. For ACTIVE_TRANSACTION, it names the oldest open
    transaction's session, login, computer and program, so you know who to ask.
#>
param(
    [string]$ServerInstance = 'LAB-SQL01',
    [int]$WarnPercent = 80
)

$space = Invoke-Sqlcmd -ServerInstance $ServerInstance -Query 'DBCC SQLPERF(LOGSPACE)'
$reuse = Invoke-Sqlcmd -ServerInstance $ServerInstance -Query 'SELECT name, log_reuse_wait_desc FROM sys.databases'

foreach ($db in $space) {
    $name = $db.'Database Name'
    $why = ($reuse | Where-Object name -eq $name).log_reuse_wait_desc
    $who = ''
    if ($why -eq 'ACTIVE_TRANSACTION') {
        $open = Invoke-Sqlcmd -ServerInstance $ServerInstance -Database $name -Query 'DBCC OPENTRAN WITH TABLERESULTS'
        $spid = ($open | Where-Object Field -eq 'OLDACT_SPID').Value
        $s = Invoke-Sqlcmd -ServerInstance $ServerInstance -Query "SELECT login_name, host_name, program_name FROM sys.dm_exec_sessions WHERE session_id = $spid"
        $who = "session $spid, $($s.login_name) on $($s.host_name) ($($s.program_name)), open since $(($open | Where-Object Field -eq 'OLDACT_STARTTIME').Value)"
    }
    [pscustomobject]@{
        Database  = $name
        LogMB     = [math]::Round($db.'Log Size (MB)')
        UsedPct   = $db.'Log Space Used (%)'
        WaitingOn = $why
        Result    = if ($db.'Log Space Used (%)' -ge $WarnPercent) { "CHECK: $who" } else { 'OK' }
    }
}
