# Day 2: Reading the logs

**Goal:** find and read the SQL Server error log, the Agent log and the Windows events, search them for what matters, and find the cause of a failed startup from the logs alone.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### The logs SQL Server keeps

- **The SQL Server error log** (`ERRORLOG` in the instance's `Log` folder): startup and shutdown, failed logins, backups, errors, and anything the engine thinks you should know. A new one starts every time the service starts (or when someone cycles it with `sp_cycle_errorlog`). The older ones are kept as `ERRORLOG.1`, `ERRORLOG.2` and so on, 6 by default.
- **The SQL Server Agent log** (`SQLAGENT.OUT`): the Agent starting, and jobs that failed. Job details are in each job's history (Day 8).
- **Windows event logs:** the Application log has many of the same messages (source `MSSQLSERVER`), and the System log has the service starting and stopping (source `Service Control Manager`).

### Reading them

- **SSMS:** Management > SQL Server Logs, with a filter box.
- **T-SQL:** `EXEC sp_readerrorlog <log number>, <1 for SQL Server or 2 for Agent>, N'<search text>', N'<second search text>'`. Log 0 is the current one, 1 the one before, and so on.
- **The file itself:** it's plain text. When the service won't start you can't query it, so the file is the only way in: `Get-Content` through the admin share.

### What a normal startup looks like

Learn the normal lines, so the abnormal ones stand out: the version, the service account, the log file path, "Server is listening on ... 1433", "Clearing tempdb database", recovery of each database, and "SQL Server is now ready for client connections". If a startup stops before that last line, the line just before it usually says why.

### Error numbers

SQL Server messages come in pairs: `Error: 17204, Severity: 16, State: 1.` and then the text. The **error number** says what (search for it), the **severity** says how bad (10 and under are information, 11 to 16 are user or object errors, 17 and up are resource and system problems, 20 and up end the connection), and the **state** says where in the code, which for some errors (like 18456, Day 3) tells you the real reason.

!!! example "Three ways"
    Finding why SQL Server didn't start:

    - **Click:** Event Viewer > Application on the server, source MSSQLSERVER, around the time it failed; or the ERRORLOG in Notepad.
    - **Command:** `Get-Content` on the ERRORLOG file through the admin share, or `sp_readerrorlog` once it's running again.
    - **At scale:** a search of every instance's current and previous error log for a list of error numbers (17204, 5123, 823, 824, 9002 and so on), as part of a daily health check.

!!! abstract "Ticket it"
    Paste the error lines as text, with their date and time and the log they came from ("ERRORLOG.1 on LAB-SQL01, 2026-11-14 15:30"). Include the lines before the error too: they're often the cause.

!!! success "Name it"
    Each instance has its own logs. Name the instance and the log file in the ticket.

!!! info "Automate it"
    Searching six log files on every instance for the same error numbers is a script, not a morning.

!!! warning "Security"
    The error log shows user names and client addresses from failed logins. Treat it as sensitive. Don't delete or edit logs to tidy up: they're evidence, and an assessor may ask for them.

## Try it

Where the logs are:

```powershell
$log = '\\LAB-SQL01\C$\Program Files\Microsoft SQL Server\MSSQL16.MSSQLSERVER\MSSQL\Log'
Get-ChildItem -Path $log | Select-Object -Property Name, LastWriteTime, Length
```

The start of the current error log: a normal startup.

```powershell
Get-Content -Path "$log\ERRORLOG" | Select-Object -First 8
```

The same log through T-SQL, searched for failed logins:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "EXEC sp_readerrorlog 0, 1, N'Login failed'" |
    Select-Object -Property LogDate, Text
```

The previous log, from the startup before this one. How does it end?

```powershell
Get-Content -Path "$log\ERRORLOG.1" | Select-Object -Last 8
```

The same, by error lines only:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "EXEC sp_readerrorlog 1, 1, N'Error'" | Select-Object -Property LogDate, Text
```

The Agent log:

```powershell
Get-Content -Path "$log\SQLAGENT.OUT"
```

## Example script

```powershell
<#
    SQL Day 2 example: search the error logs for the messages that matter.

    Reads the current and previous error log of an instance (through
    sp_readerrorlog) and returns every line that matches any of the search
    words, newest first, with which log it came from. If the instance isn't
    running, read the ERRORLOG file through the admin share instead.
#>
param(
    [string]$ServerInstance = 'LAB-SQL01',

    # Text to look for: error numbers or words
    [string[]]$Pattern = @('Error:', 'Login failed', 'shutdown', 'denied', 'could not'),

    # 0 is the current log, 1 the one before, and so on
    [int[]]$LogNumber = @(0, 1)
)

$found = foreach ($number in $LogNumber) {
    $rows = Invoke-Sqlcmd -ServerInstance $ServerInstance -Query "EXEC sp_readerrorlog $number, 1"
    foreach ($row in $rows) {
        foreach ($p in $Pattern) {
            if ($row.Text -like "*$p*") {
                [pscustomobject]@{ Log = "ERRORLOG$(if ($number) { ".$number" })"; Time = $row.LogDate; Text = $row.Text }
                break
            }
        }
    }
}

$found | Sort-Object -Property Time -Descending
```

## Lab

1. List the log folder on LAB-SQL01. Which logs are there, and when was each last written?
2. Read the start of the current ERRORLOG. Find the version, the service account, the port and the "ready for client connections" line.
3. Search the current log for failed logins. How many, and for which accounts?
4. Read the end of ERRORLOG.1. Why did that startup fail? Quote the two lines that say so.
5. That startup failed, and the next one (the current log) worked. What must someone have fixed in between? Write what you'd check on `D:\SQLData` to make sure it doesn't happen again.
6. Read SQLAGENT.OUT. Which job failed, and why?
7. Run the example script (`C:\Lab\Scripts\day-02-Search-SqlErrorLog.ps1`) and save its output for the ticket.

## Check yourself

1. Where do you read the error log when the SQL Server service won't start?

    ??? question "Answer"
        The ERRORLOG file itself, through the admin share or on the server, because you can't query a stopped instance.

2. What does `EXEC sp_readerrorlog 1, 1, N'Error'` show?

    ??? question "Answer"
        Lines containing "Error" from the previous SQL Server error log (log 1, type 1 = SQL Server).

3. What's the last line of a successful startup?

    ??? question "Answer"
        "SQL Server is now ready for client connections."

4. What do error number, severity and state each tell you?

    ??? question "Answer"
        The number says what happened, the severity how bad it is, and the state where in the code, which for some errors gives the real reason.
