<#
    SQL Day 13 example: five STIG-style checks on each instance, PASS or FAIL.

    Checks xp_cmdshell and CLR are off, sa is disabled, a server audit is
    running with the login events in its specification, and guest can't
    connect to any user database. Reads only: fixing is a change of its own.
#>
param(
    [string[]]$ServerInstance = @('LAB-SQL01', 'LAB-SQL01,50433'),
    [string[]]$RequiredAuditGroups = @('SUCCESSFUL_LOGIN_GROUP', 'FAILED_LOGIN_GROUP', 'LOGOUT_GROUP')
)

function Out-Check([string]$Instance, [string]$Check, [bool]$Pass, [string]$Detail) {
    [pscustomobject]@{ Instance = $Instance; Check = $Check; Result = $(if ($Pass) { 'PASS' } else { 'FAIL' }); Detail = $Detail }
}

foreach ($instance in $ServerInstance) {
    $sql = @{ ServerInstance = $instance; ErrorAction = 'Stop' }
    try { $name = (Invoke-Sqlcmd @sql -Query "SELECT SERVERPROPERTY('ServerName') AS ServerName").ServerName }
    catch { Write-Warning "$instance : can't connect"; continue }

    $cfg = Invoke-Sqlcmd @sql -Query "SELECT name, value_in_use FROM sys.configurations WHERE name IN ('xp_cmdshell', 'clr enabled')"
    $xp = ($cfg | Where-Object -Property name -eq 'xp_cmdshell').value_in_use
    $clr = ($cfg | Where-Object -Property name -eq 'clr enabled').value_in_use
    $sa = (Invoke-Sqlcmd @sql -Query "SELECT name, is_disabled FROM sys.server_principals WHERE name = 'sa'" | Where-Object -Property name -eq 'sa').is_disabled
    $audits = @(Invoke-Sqlcmd @sql -Query 'SELECT name, status_desc FROM sys.dm_server_audit_status' | Where-Object -Property status_desc -eq 'STARTED')
    $groups = @((Invoke-Sqlcmd @sql -Query 'SELECT audit_action_name FROM sys.server_audit_specification_details').audit_action_name)
    $missing = @($RequiredAuditGroups | Where-Object { $groups -notcontains $_ })
    $userDbs = (Invoke-Sqlcmd @sql -Query 'SELECT name, state_desc FROM sys.databases' | Where-Object { $_.state_desc -eq 'ONLINE' -and @('master', 'tempdb', 'msdb', 'model') -notcontains $_.name }).name
    $guest = @(foreach ($db in $userDbs) {
        $grant = Invoke-Sqlcmd @sql -Database $db -Query "SELECT permission_name FROM sys.database_permissions WHERE grantee_principal_id = DATABASE_PRINCIPAL_ID('guest') AND permission_name = 'CONNECT' AND state = 'G'"
        if ($grant) { $db }
    })

    Out-Check $name 'xp_cmdshell is off' ($xp -eq 0) "value_in_use = $xp"
    Out-Check $name 'CLR is off' ($clr -eq 0) "value_in_use = $clr"
    Out-Check $name 'sa is disabled' ($sa -eq $true) "is_disabled = $sa"
    $auditDetail = if (-not $audits.Count) { 'no audit started' } elseif ($missing.Count) { "missing: $($missing -join ', ')" } else { "running: $($audits.name -join ', ')" }
    Out-Check $name 'Server audit running, login events in it' ($audits.Count -gt 0 -and $missing.Count -eq 0) $auditDetail
    $guestDetail = if ($guest.Count) { "guest has CONNECT in: $($guest -join ', ')" } else { "checked $(@($userDbs).Count) user databases" }
    Out-Check $name 'guest cannot connect to user databases' ($guest.Count -eq 0) $guestDetail
}
