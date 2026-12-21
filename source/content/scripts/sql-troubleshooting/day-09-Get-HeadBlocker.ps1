<#
    SQL Day 9 example: find the head blocker(s) and who they are.

    Follows each blocked session's chain back to the session that isn't
    waiting on anyone, then prints that session's owner, computer, program,
    open transactions, last command and how many sessions are behind it.
#>
param([string]$ServerInstance = 'LAB-SQL01')

$who = Invoke-Sqlcmd -ServerInstance $ServerInstance -Query 'EXEC sp_who2' | Where-Object { $_.SPID -gt 50 }
$blockedBy = @{}
foreach ($s in $who) { if ($s.BlkBy.Trim() -ne '.') { $blockedBy[[int]$s.SPID] = [int]$s.BlkBy } }
if ($blockedBy.Count -eq 0) { 'No blocking right now.'; return }

$heads = @{}
foreach ($spid in $blockedBy.Keys) {
    $head = $spid
    while ($blockedBy.ContainsKey($head)) { $head = $blockedBy[$head] }
    $heads[$head] = 1 + $(if ($heads.ContainsKey($head)) { $heads[$head] } else { 0 })
}

foreach ($head in $heads.Keys) {
    $s = Invoke-Sqlcmd -ServerInstance $ServerInstance -Query "SELECT login_name, host_name, program_name, open_transaction_count, last_request_end_time FROM sys.dm_exec_sessions WHERE session_id = $head"
    $cmd = Invoke-Sqlcmd -ServerInstance $ServerInstance -Query "DBCC INPUTBUFFER($head)"
    [pscustomobject]@{
        HeadBlocker   = $head
        Login         = $s.login_name
        Computer      = $s.host_name
        Program       = $s.program_name
        OpenTran      = $s.open_transaction_count
        IdleSince     = $s.last_request_end_time
        SessionsBehind = $heads[$head]
        LastCommand   = $cmd.event_info
    } | Format-List
}
