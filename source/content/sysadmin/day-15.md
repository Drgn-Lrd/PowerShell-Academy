# Day 15: SQL Server 2022 for admins

**Goal:** connect to SQL Server safely, and run the everyday admin checks both in SSMS and with PowerShell's `Invoke-Sqlcmd`.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### Two tools, same server

- **SSMS** (SQL Server Management Studio) is the console: Object Explorer for databases, logins, jobs and logs, and a query window. Best for looking around and one-off queries.
- **The SqlServer PowerShell module** gives `Invoke-Sqlcmd` and friends. It runs a query and returns rows as objects, so the same check can run against many servers and go straight into a report or a ticket.

You don't need to be a database developer for either. An admin needs a handful of read-only queries and to know where to look, and this lesson keeps to those. Install the module once per admin machine with `Install-Module SqlServer` (or from your internal repository).

### Connecting: names, encryption and certificates

Recent versions of the SqlServer module (22 and later) and SSMS 20 and later **encrypt connections by default** and check the server's certificate, like a browser does. That's good, and it means:

- **Connect by the name on the certificate.** LAB-SQL01's certificate names `lab-sql01.lab.local` and `lab-sql01`. Connecting by IP address fails with "The target principal name is incorrect", because the certificate doesn't name the IP.
- **The certificate must be trusted.** Lab and internal CAs are usually trusted on domain machines already.
- **`-TrustServerCertificate`** (or "Trust server certificate" in SSMS) skips the check. It's for a throwaway lab, never a habit: it accepts any certificate, including an attacker's. If you need it to connect, the real fix is the certificate or the name you're using.

```{.powershell .no-try}
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'SELECT @@VERSION'                  # encrypted, certificate checked
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Database msdb -Query 'SELECT ...'          # pick the database
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -InputFile C:\Lab\SQL\check.sql            # a saved query
```

`Invoke-Sqlcmd` uses your Windows login by default (integrated security), which is what you want: no passwords in scripts.

### The everyday admin queries

| Question | Query |
| --- | --- |
| What version and edition? | `SELECT @@VERSION` |
| Which databases, are they online, what recovery model? | `SELECT name, state_desc, recovery_model_desc FROM sys.databases` |
| How much space is left on the data drives? | `sys.dm_os_volume_stats` joined to `sys.master_files` |
| Who can log in? | `SELECT name, type_desc, is_disabled FROM sys.server_principals WHERE type IN ('S','U','G')` |

The **recovery model** matters for backups (Day 16): FULL means you also need log backups; SIMPLE means you can only restore to the last full or differential backup.

In SSMS: Object Explorer > the server > **Databases** shows each database's state; right-click > **Properties** > **Options** shows its recovery model; **Security** > **Logins** lists logins.

!!! abstract "Ticket it"
    Paste the query you ran and its results as text, with the server name. For a check you'll repeat, attach the `.sql` file or the script, so the next person runs exactly the same thing.

!!! success "Name it"
    Use the exact server and instance name (`LAB-SQL01`, or `LAB-SQL01\INSTANCE` for a named instance). "The SQL server" is not enough when there are several, and a named instance is a different server as far as your query is concerned.

!!! warning "Security"
    Stay read-only unless the change is the job: the admin queries here only read system views. Use Windows logins, not SQL logins with passwords in scripts. Don't turn off certificate checks to make a connection work.

## Try it

Which version and edition is LAB-SQL01 running?

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'SELECT @@VERSION' | Format-List
```

Connect by IP instead of name. Why does it fail?

```powershell
Invoke-Sqlcmd -ServerInstance 192.0.2.30 -Query 'SELECT 1'
```

Which databases are there, and which recovery model does each use?

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'SELECT name, state_desc, recovery_model_desc FROM sys.databases'
```

How much space is left on the drives the databases live on?

```powershell
$q = @'
SELECT DISTINCT vs.volume_mount_point AS Drive,
       CAST(vs.total_bytes / 1073741824.0 AS decimal(10,2)) AS TotalGB,
       CAST(vs.available_bytes / 1073741824.0 AS decimal(10,2)) AS FreeGB,
       CAST(vs.available_bytes * 100.0 / vs.total_bytes AS decimal(5,1)) AS PctFree
FROM sys.master_files AS mf
CROSS APPLY sys.dm_os_volume_stats(mf.database_id, mf.file_id) AS vs
'@
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query $q
```

Who can log in, and which logins are disabled?

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "SELECT name, type_desc, is_disabled FROM sys.server_principals WHERE type IN ('S','U','G')"
```

## Example script

```powershell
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
```

!!! example "Three ways"
    Checking a SQL server:

    - **Click:** SSMS Object Explorer: database states, properties, logins, and the disk usage reports.
    - **Command:** `Invoke-Sqlcmd` with the queries in **Try it**.
    - **At scale:** the same queries in a script against every SQL server by name, like the example, with results saved for the ticket.

!!! info "Automate it"
    The checks in SSMS take a few minutes of clicking per server. The same queries in a script take seconds for every server, and the results are the same format every time, which makes changes easy to spot.

## Lab

1. Run the first **Try it** block. Which version and cumulative update (CU) is the server on?
2. Run the IP block. What does the error say, and what's the right fix?
3. Run the databases block. Which databases use the FULL recovery model?
4. Run the disk block. Which drive is closest to full?
5. Run the logins block. Which login is disabled, and why is that a good thing?
6. Run the example script (`C:\Lab\Scripts\day-15-Invoke-SqlCheck.ps1`). What does it find?
7. On your lab VM: run the same three checks (version, databases, logins) in SSMS, and compare with the PowerShell results.

## Check yourself

1. Why does connecting by IP address fail with encryption on?

    ??? question "Answer"
        The server's certificate names the server by host name, not by IP. The client checks the name it connected to against the certificate and they don't match.

2. When is `-TrustServerCertificate` acceptable?

    ??? question "Answer"
        Only in a throwaway lab. It accepts any certificate. On real servers, fix the certificate or connect by the name it carries.

3. What does the recovery model tell you?

    ??? question "Answer"
        How the database can be restored: FULL needs log backups and allows restoring to a point in time; SIMPLE restores only to the last full or differential backup.

4. Why use Windows logins in scripts?

    ??? question "Answer"
        No passwords to store in the script; access follows the account running it and can be removed in one place.
