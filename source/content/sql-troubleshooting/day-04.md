# Day 4: Logins, users and permissions

**Goal:** tell logins from users, fix an orphaned user after a restore, find who has full control of the server, and take away what nobody should have, with the change in the ticket.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### Logins and users

SQL Server has two layers:

- A **login** gets you into the **server**. It's a Windows account or group (`LAB\svc-report`, `LAB\Lab Admins`) or a SQL login with its own password (`labreport_ro`). Logins live in `master`, in `sys.server_principals`.
- A **user** gets a login into one **database**. Each database has its own users, in `sys.database_principals`, and each user points at a login by its **SID** (security identifier).

Permissions come mostly through **roles**: server roles like `sysadmin` for the whole server, database roles like `db_datareader` and `db_owner` for one database.

### Orphaned users

Restore a database onto another server, and its users come with it, but the logins don't. For Windows logins the SID is the same everywhere in the domain, so they match again once the login exists. For **SQL logins** the SID is made up when the login is created, so the restored user points at a SID that doesn't exist on the new server: an **orphaned user**. The app's login gets in to the server, but can't open the database (18456 state 38, Day 3, or "The server principal is not able to access the database").

Find them by joining users to logins on SID; fix them by pointing the user at the login:

```{.powershell .no-try}
ALTER USER [labreport_ro] WITH LOGIN = [labreport_ro];
```

### Least privilege

`sysadmin` can do anything on the server: read every database, change every setting, run commands on Windows as the SQL service account. It's for the DBAs, as a group, and the service accounts SQL Server needs. An application, a reporting account or a person's own login almost never needs it, and "it didn't work until we made it sysadmin" means nobody found the one permission it really needed.

Review `sysadmin` membership on a schedule, by name, and remove anything that can't be explained. Removing it might break something, so check what the account does first (its job, its owner) and do it as a change.

!!! example "Three ways"
    Finding and fixing an orphaned user:

    - **Click:** SSMS > the database > Security > Users: an orphaned user has no login listed in its properties. Fix it with a new query window and `ALTER USER`.
    - **Command:** `Invoke-Sqlcmd` with the join of `sys.database_principals` to `sys.server_principals` on SID, then `ALTER USER ... WITH LOGIN`.
    - **At scale:** today's example script checks every database on every instance for orphans and sysadmin members, after every restore and on a schedule.

!!! abstract "Ticket it"
    For a permission change: the instance, the login or user, the role or permission before and after, who asked and who approved, and the check after (the query output). Never put a password in the ticket.

!!! success "Name it"
    Name the instance, the database and the login exactly. "Removed the old admin accounts" can't be checked; "Removed LAB\svc-report from sysadmin on LAB-SQL01, approved by the database team lead" can.

!!! warning "Security"
    Never share `sa`, never give an application sysadmin, and never fix an orphan by creating a new login with the same name and a guessed password. Disabled `sa` (as in the lab) is good practice.

## Try it

The logins on the server:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'SELECT name, type_desc, is_disabled FROM sys.server_principals'
```

Orphaned users in LabReports (users whose SID matches no login):

```powershell
$orphans = "SELECT dp.name AS UserName, dp.type_desc
FROM sys.database_principals AS dp
LEFT JOIN sys.server_principals AS sp ON dp.sid = sp.sid
WHERE sp.sid IS NULL AND dp.type IN ('S', 'U') AND dp.name NOT IN ('guest', 'dbo', 'INFORMATION_SCHEMA', 'sys')"
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Database LabReports -Query $orphans
```

Point it at the login of the same name, and check again:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Database LabReports -Query 'ALTER USER [labreport_ro] WITH LOGIN = [labreport_ro]'
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Database LabReports -Query $orphans
```

Who's in `sysadmin`?

```powershell
$admins = "SELECT r.name AS Role, m.name AS Member, m.type_desc
FROM sys.server_role_members AS rm
JOIN sys.server_principals AS r ON rm.role_principal_id = r.principal_id
JOIN sys.server_principals AS m ON rm.member_principal_id = m.principal_id
WHERE r.name = 'sysadmin'"
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query $admins
```

`LAB\svc-report` is a reporting service account. It reads LabReports; it doesn't need to own the server. Once the change is approved:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'ALTER SERVER ROLE [sysadmin] DROP MEMBER [LAB\svc-report]'
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query $admins
```

## Example script

```powershell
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
```

## Lab

1. List the logins. Which is disabled, and why is that good practice?
2. Find the orphaned users in LabReports. How did it get orphaned? (It was restored from another server.)
3. Fix it with `ALTER USER ... WITH LOGIN`, and check it's gone.
4. List the members of `sysadmin`. Which one can't you explain?
5. Run the example script (`C:\Lab\Scripts\day-04-Get-SqlSecurityReview.ps1`) before any change, and save the output.
6. Write the change request for removing `LAB\svc-report` from sysadmin: what it is, what it really needs (read access to LabReports), who approves.
7. Make the change, and run the review again. Everything should be approved, with no orphans.

## Check yourself

1. What's the difference between a login and a user?

    ??? question "Answer"
        A login gets into the server; a user gets a login into one database. Users point at logins by SID.

2. Why do SQL logins' users get orphaned after a restore to another server, but Windows logins' users usually don't?

    ??? question "Answer"
        A SQL login's SID is made up when the login is created, so it differs on each server. A Windows account's SID is the same across the domain.

3. How do you fix an orphaned user without losing its permissions?

    ??? question "Answer"
        ALTER USER [name] WITH LOGIN = [login], which points the existing user at the login.

4. Why remove an account from sysadmin as a change, not just right away?

    ??? question "Answer"
        Something may depend on it. Check what the account does, get approval, record it, and know how to put it back.
