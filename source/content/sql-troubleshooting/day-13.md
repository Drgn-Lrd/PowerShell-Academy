# Day 13: Hardening and compliance

**Goal:** know what the DISA SQL Server STIGs ask for and how checks turn into queries, check an instance against five common items, fix the failures through a change, and keep the evidence.

**Time:** about 20 minutes reading, 35 minutes lab.

## Read

### The STIGs

DISA publishes Security Technical Implementation Guides (STIGs) for SQL Server: one for the **instance** and one for each **database**. Each item, a "check", says what to look at, how to check it (usually a query), what passes, and how to fix it. Your ACAS and SCAP scans (see the ACAS course) report many of them automatically; the rest are checked by hand or by script, and some need a documented reason ("not a finding, because...").

The STIG's items, their IDs and their exact wording change with each release. Always work from the current release on DISA's public site, and your organization's own decisions about it. This lesson describes five common items in plain words, without IDs.

### Five items, as queries

| Item | Why | Check |
| --- | --- | --- |
| **xp_cmdshell is off** | It runs operating system commands as SQL Server's service account | `sys.configurations`, `value_in_use = 0` |
| **CLR is off** (unless approved) | It runs .NET code inside SQL Server | `clr enabled` in `sys.configurations` |
| **sa is disabled** (and usually renamed) | A well-known name with full rights is the first one attackers try | `sys.server_principals`, `is_disabled` |
| **An audit runs and records logins** | You need a record of who got in, and who failed to | `sys.dm_server_audit_status` is `STARTED`, and its specification has the login groups |
| **guest can't connect to user databases** | With CONNECT, any login can enter the database as guest | `sys.database_permissions` in each user database (master, tempdb and msdb keep guest by design) |

### Surface area, auditing and encryption

- **Surface area:** turn off what isn't needed. Features (xp_cmdshell, CLR, OLE Automation, Database Mail if unused), services (SQL Browser when every instance has a fixed port, Day 12), and protocols.
- **Auditing:** SQL Server Audit writes to a file or the Windows Security or Application log. The STIG wants specific action groups and says what happens if the audit can't write (`ON_FAILURE`): your team picks shutdown or fail-operation and writes down why.
- **Encryption:** connections encrypted with TLS (the SqlServer module encrypts by default and checks the certificate, Day 3), and data at rest with Transparent Data Encryption where your data's classification requires it.

### Fixing is a change

Each failure is a finding. Fixing it is a change: a ticket, an approval, a check that nothing depends on the feature (a job that uses xp_cmdshell, an app that logs in as sa), the fix, the check again, and the evidence attached. A setting changed "quickly" can stop a nightly job that nobody remembered used it.

!!! example "Three ways"
    Checking whether xp_cmdshell is off:

    - **Click:** SSMS > right-click the server > **Facets** > **Surface Area Configuration**, or the server's **Properties**.
    - **Command:** `SELECT name, value_in_use FROM sys.configurations WHERE name = 'xp_cmdshell'` with `Invoke-Sqlcmd`.
    - **At scale:** today's example script runs all five checks on every instance and gives PASS or FAIL per check, ready for the ticket.

!!! abstract "Ticket it"
    For STIG findings: the instance, each check with its result and the value seen, the fix for each failure (statement and approval), anything you checked that depended on it, and the script's output before and after.

!!! success "Name it"
    Findings are per instance, and database findings per database: "LAB-SQL01: guest has CONNECT in LabApp" is fixable; "SQL has STIG findings" isn't.

!!! info "Automate it"
    Checks that are queries belong in a script that runs on every instance on a schedule. Settings drift back (a vendor install turns xp_cmdshell on "temporarily"), and a scheduled check catches it.

!!! warning "Security"
    Before you disable sa or xp_cmdshell, search for what uses them: Agent job steps (Day 8), linked servers, app connection strings. And never turn a STIG setting off to "make something work" without a documented, approved exception.

## Try it

Two surface-area settings, as the STIG checks them:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "SELECT name, value_in_use FROM sys.configurations WHERE name IN ('xp_cmdshell', 'clr enabled', 'show advanced options')"
```

Is sa disabled? Is an audit running?

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "SELECT name, is_disabled FROM sys.server_principals" | Where-Object -Property name -eq 'sa'
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'SELECT name, status_desc, audit_file_path FROM sys.dm_server_audit_status'
'(no rows above: no audit is running)'
```

Can guest connect to each database?

```powershell
foreach ($db in 'master', 'msdb', 'LabApp', 'LabReports', 'LabArchive') {
    $grant = Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Database $db -Query "SELECT DB_NAME() AS DatabaseName, permission_name, state_desc FROM sys.database_permissions WHERE grantee_principal_id = DATABASE_PRINCIPAL_ID('guest') AND permission_name = 'CONNECT' AND state = 'G'"
    '{0,-11} {1}' -f $db, $(if ($grant) { 'guest has CONNECT' } else { '-' })
}
```

Is this connection encrypted?

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'SELECT net_transport, auth_scheme, encrypt_option FROM sys.dm_exec_connections WHERE session_id = @@SPID'
```

## Example script

```powershell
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
```

## Lab

1. Run the example script (`C:\Lab\Scripts\day-13-Test-SqlStig.ps1`). Save its output for the ticket. How many checks fail, on which instance?
2. Before turning xp_cmdshell off, check no Agent job step uses it (Day 8's `sysjobsteps` query, looking for `xp_cmdshell` in the commands).
3. Turn xp_cmdshell off, then `show advanced options` off, each followed by `RECONFIGURE`: `EXEC sp_configure 'xp_cmdshell', 0; RECONFIGURE;`. Check `value_in_use`.
4. Create the audit folder on LAB-SQL01: `New-Item -Path \\LAB-SQL01\D$\SQLAudit -ItemType Directory`. (On a real server, also give the SQL Server service account write access.)
5. Create the audit and its specification, and start both:
    ```{.powershell .no-try}
    CREATE SERVER AUDIT [STIG_Audit] TO FILE (FILEPATH = 'D:\SQLAudit\', MAXSIZE = 200 MB, MAX_ROLLOVER_FILES = 50) WITH (QUEUE_DELAY = 1000, ON_FAILURE = SHUTDOWN)
    CREATE SERVER AUDIT SPECIFICATION [STIG_Audit_Spec] FOR SERVER AUDIT [STIG_Audit] ADD (SUCCESSFUL_LOGIN_GROUP), ADD (FAILED_LOGIN_GROUP), ADD (LOGOUT_GROUP) WITH (STATE = ON)
    ALTER SERVER AUDIT [STIG_Audit] WITH (STATE = ON)
    ```
    Run each statement with `Invoke-Sqlcmd`. What happens if you start the audit before the folder exists?
6. Revoke guest's CONNECT in LabApp (`REVOKE CONNECT FROM guest`, with `-Database LabApp`). Try the same in master: why does it refuse?
7. On LAB-SQL01\TOOLS (port 50433), sa isn't disabled. Check its error log for sa logins first (`EXEC xp_readerrorlog 0, 1, N'sa'`), then disable it: `ALTER LOGIN sa DISABLE`.
8. Run the example script again. Everything should pass.
9. Write the ticket note: each finding per instance, what you checked before each fix, the statements, and the before and after output.

## Check yourself

1. Why is xp_cmdshell a STIG finding?

    ??? question "Answer"
        It lets SQL Server run operating system commands as its service account, which turns a database login problem into a server problem.

2. You turn xp_cmdshell off with sp_configure, but value_in_use still says 1. What's missing?

    ??? question "Answer"
        RECONFIGURE. sp_configure changes the configured value; RECONFIGURE puts it in use.

3. Why can't you revoke guest's CONNECT in master or tempdb?

    ??? question "Answer"
        SQL Server needs guest there; the STIG leaves master, tempdb and msdb alone and checks only user databases.

4. What do you check before disabling sa?

    ??? question "Answer"
        That nothing logs in as sa: Agent jobs, linked servers, app connection strings, and the error log for recent sa logins.
