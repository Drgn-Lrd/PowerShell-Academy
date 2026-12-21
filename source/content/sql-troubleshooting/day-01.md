# Day 1: A SQL Server from the outside

**Goal:** check a SQL Server's services, port and connection from another server, and find its version, its error log and where its files live, before you touch anything.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### The pieces

A SQL Server install is several Windows services and a set of folders:

| Service | Name | What it does |
| --- | --- | --- |
| SQL Server (MSSQLSERVER) | `MSSQLSERVER` | The database engine. A named instance shows as `MSSQL$<name>`. |
| SQL Server Agent | `SQLSERVERAGENT` | Runs scheduled jobs: backups, maintenance, loads. |
| SQL Server Browser | `SQLBrowser` | Tells clients which port a named instance is on. Often disabled when there are only default instances. |

The default instance listens on **TCP 1433**. Named instances use another port, fixed or dynamic. **SQL Server Configuration Manager** sets the port, the protocols and the service accounts; use it (not the Services console) to change a SQL service account, because it also sets the rights the account needs.

### Where things live

- The **program and system databases** under `C:\Program Files\Microsoft SQL Server\MSSQL16.MSSQLSERVER\MSSQL` (16 is SQL Server 2022): `DATA` for master, model and msdb, `Log` for the **error log**, `Backup` by default.
- **User databases and tempdb** wherever the install put them. Good practice puts data files, log files and tempdb on their own drives (in the lab, `D:\SQLData` and `D:\SQLLogs`).
- Each database has at least one data file (`.mdf`) and one log file (`.ldf`).

`sys.master_files` lists every file of every database; `SERVERPROPERTY` answers questions like the version, edition and error log path.

### "The database is down": what to check first

Work from the outside in, and stop at the first thing that's wrong:

1. **Name:** does the server's name resolve to the right address?
2. **Network:** does port 1433 answer from where the app runs?
3. **Service:** is `MSSQLSERVER` running? Is the Agent?
4. **Login:** can you connect and run `SELECT 1`?
5. **Database:** is the database online?
6. **Logs:** what does the error log say (Day 2)?

Each step has its own error message, and the message tells you which step failed (Day 3).

!!! example "Three ways"
    Checking a SQL Server's services and version:

    - **Click:** SQL Server Configuration Manager on the server for the services and port; SSMS **Connect** and the server's **Properties** for version and edition.
    - **Command:** `Get-Service -ComputerName`, `Test-NetConnection -Port 1433`, and `Invoke-Sqlcmd` with `SERVERPROPERTY`.
    - **At scale:** today's example script on every SQL Server in the inventory, saved as the starting point for any SQL ticket.

!!! abstract "Ticket it"
    Start every SQL ticket with the facts: instance name, version and update level, service states, port, and where the error log is. It saves the next person the same ten minutes.

!!! success "Name it"
    Name the instance exactly: `LAB-SQL01` (default instance) or `LAB-SQL01\REPORTS` (named instance). "The SQL box" could be several.

!!! info "Automate it"
    The six checks are the same for every SQL problem. A script that runs them in order tells you in seconds which one fails.

!!! warning "Security"
    Connect with your own Windows account, never with `sa` or an application's SQL login. Look before you change: restarting the engine disconnects every user and app.

## Try it

The SQL services on LAB-SQL01:

```powershell
Get-Service -ComputerName LAB-SQL01 -Name MSSQLSERVER, SQLSERVERAGENT, SQLBrowser |
    Select-Object -Property MachineName, Name, Status, StartType
```

Name and network, from here:

```powershell
Resolve-DnsName -Name LAB-SQL01 | Select-Object -Property Name, IPAddress
Test-NetConnection -ComputerName LAB-SQL01 -Port 1433 | Select-Object -Property ComputerName, RemoteAddress, TcpTestSucceeded
```

A login, and the simplest query there is:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'SELECT 1'
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'SELECT @@SERVERNAME'
```

Version, edition and where the error log is:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "SELECT SERVERPROPERTY('ProductVersion') AS Version, SERVERPROPERTY('ProductUpdateLevel') AS UpdateLevel, SERVERPROPERTY('Edition') AS Edition, SERVERPROPERTY('ErrorLogFileName') AS ErrorLog" |
    Format-List
```

Every database file and where it lives:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'SELECT DB_NAME(database_id) AS [Database], name AS LogicalName, type_desc AS Type, physical_name AS PhysicalName, size / 128 AS SizeMB FROM sys.master_files' |
    Format-Table -AutoSize
```

And the files themselves, through the admin share:

```powershell
Get-ChildItem -Path '\\LAB-SQL01\D$\SQLData', '\\LAB-SQL01\D$\SQLLogs' |
    Select-Object -Property FullName, @{ Name = 'MB'; Expression = { [math]::Round($_.Length / 1MB) } }
```

## Example script

```powershell
<#
    SQL Day 1 example: the facts about a SQL Server, checked from outside in.

    For each instance: does the name resolve, does the port answer, are the
    services running, can we log in, and the version, edition and error log
    path. Stops at the first step that fails and says which one, because the
    later steps can't work without it.
#>
param(
    [string[]]$ServerInstance = @('LAB-SQL01'),

    [int]$Port = 1433
)

foreach ($instance in $ServerInstance) {
    $server = $instance.Split('\')[0]
    $result = [ordered]@{ Instance = $instance; Step = ''; Detail = '' }

    $ip = (Resolve-DnsName -Name $server -ErrorAction SilentlyContinue).IPAddress
    if (-not $ip) { $result.Step = 'FAIL: name'; $result.Detail = "$server doesn't resolve"; [pscustomobject]$result; continue }

    if (-not (Test-NetConnection -ComputerName $server -Port $Port).TcpTestSucceeded) {
        $result.Step = 'FAIL: network'; $result.Detail = "$ip port $Port doesn't answer"; [pscustomobject]$result; continue
    }

    # A named instance's services are MSSQL$<name> and SQLAgent$<name>
    if ($instance -like '*\*') { $name = $instance.Split('\')[1]; $svc = "MSSQL`$$name"; $agentSvc = "SQLAgent`$$name" }
    else { $svc = 'MSSQLSERVER'; $agentSvc = 'SQLSERVERAGENT' }
    $engine = Get-Service -ComputerName $server -Name $svc -ErrorAction SilentlyContinue
    $agent = Get-Service -ComputerName $server -Name $agentSvc -ErrorAction SilentlyContinue
    if (-not $engine) { $result.Step = 'FAIL: service'; $result.Detail = "no service $svc on $server"; [pscustomobject]$result; continue }
    if ($engine.Status -ne 'Running') { $result.Step = 'FAIL: service'; $result.Detail = "$svc is $($engine.Status)"; [pscustomobject]$result; continue }

    try {
        $facts = Invoke-Sqlcmd -ServerInstance $instance -Query "SELECT SERVERPROPERTY('ProductVersion') AS Version, SERVERPROPERTY('ProductUpdateLevel') AS UpdateLevel, SERVERPROPERTY('Edition') AS Edition, SERVERPROPERTY('ErrorLogFileName') AS ErrorLog" -ErrorAction Stop
    }
    catch { $result.Step = 'FAIL: login'; $result.Detail = $_.Exception.Message; [pscustomobject]$result; continue }

    $result.Step = 'OK'
    $result.Detail = "$ip, $($facts.Version) $($facts.UpdateLevel), $($facts.Edition), Agent $($agent.Status), log $($facts.ErrorLog)"
    [pscustomobject]$result
}
```

## Lab

1. Check the three SQL services on LAB-SQL01. Which one is disabled, and does it matter for a default instance?
2. Resolve the name and test port 1433. What address does LAB-SQL01 have?
3. Log in with `SELECT 1`, and check the server's name.
4. Find the version, update level, edition and error log path.
5. List the database files. Which drive holds the data, which holds the logs, and which database has the biggest log file?
6. Run the example script (`C:\Lab\Scripts\day-01-Get-SqlFacts.ps1`). Then run it for `LAB-SQL01`, `LAB-SQL1` (a typo) and `LAB-SQL01\REPORTS` (an instance that doesn't exist). Which step does each stop at?
7. Write the opening facts for a SQL ticket on LAB-SQL01, from the script's output.

## Check yourself

1. What's the service name of a default SQL Server instance, and of a named instance called REPORTS?

    ??? question "Answer"
        MSSQLSERVER for the default instance, and MSSQL$REPORTS for the named one.

2. Why change a SQL service account in Configuration Manager instead of the Services console?

    ??? question "Answer"
        Configuration Manager also gives the new account the rights SQL Server needs (folders, registry, permissions); the Services console doesn't.

3. Which query lists every database's files and where they are?

    ??? question "Answer"
        SELECT ... FROM sys.master_files.

4. In what order do you check "the database is down"?

    ??? question "Answer"
        Name, network, service, login, database, then the logs.
