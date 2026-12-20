<#
    SQL Day 4 example: security review of one instance.

    Lists the members of sysadmin (marking any that aren't on the approved
    list) and the orphaned users in each user database. Run it after every
    restore, and on a schedule, and attach it to the review ticket.
#>
param(
    [string]$ServerInstance = 'LAB-SQL01',

    # Who is allowed in sysadmin on this instance
    [string[]]$ApprovedAdmins = @('sa', 'LAB\Lab Admins', 'NT SERVICE\MSSQLSERVER', 'NT SERVICE\SQLSERVERAGENT')
)

$admins = Invoke-Sqlcmd -ServerInstance $ServerInstance -Query "SELECT m.name AS Member, m.type_desc
FROM sys.server_role_members AS rm
JOIN sys.server_principals AS r ON rm.role_principal_id = r.principal_id
JOIN sys.server_principals AS m ON rm.member_principal_id = m.principal_id
WHERE r.name = 'sysadmin'"

foreach ($a in $admins) {
    [pscustomobject]@{
        Instance = $ServerInstance
        Check    = 'sysadmin member'
        Name     = $a.Member
        Result   = if ($ApprovedAdmins -contains $a.Member) { 'approved' } else { 'NOT APPROVED' }
    }
}

$databases = (Invoke-Sqlcmd -ServerInstance $ServerInstance -Query 'SELECT name, state_desc FROM sys.databases').name |
    Where-Object { $_ -notin 'master', 'tempdb', 'model', 'msdb' }

foreach ($db in $databases) {
    $orphans = Invoke-Sqlcmd -ServerInstance $ServerInstance -Database $db -Query "SELECT dp.name AS UserName
        FROM sys.database_principals AS dp LEFT JOIN sys.server_principals AS sp ON dp.sid = sp.sid
        WHERE sp.sid IS NULL AND dp.type IN ('S', 'U') AND dp.name NOT IN ('guest', 'dbo', 'INFORMATION_SCHEMA', 'sys')"
    foreach ($o in $orphans) {
        [pscustomobject]@{ Instance = $ServerInstance; Check = "orphaned user in $db"; Name = $o.UserName; Result = 'FIX' }
    }
}
