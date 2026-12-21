# Day 19: One health check for every server

**Goal:** one script that checks services, disk, certificates, IIS and SQL on every server, gives PASS or FAIL per server by exact name, and drops its results straight into a ticket.

**Time:** about 15 minutes reading, 35 minutes lab.

## Read

### Why one script

Over the last two weeks you checked services (Day 8), disks (Day 18), certificates (Day 13), IIS (Day 12) and SQL (Day 16), each on its own. A morning check by hand across every server means a dozen windows and an hour. One script that runs all of them, the same way, against every server by name, takes a minute and gives a table you can trust.

### Checks depend on the server's job

A SQL server doesn't run IIS, and a web server doesn't run SQL Agent. The script needs to know each server's **role**, from a list you keep (a CSV, a hashtable, your inventory):

| Role | Checks |
| --- | --- |
| Every server | Answers on WinRM, required services running (WinRM, LabAgent), C: free space, certificates in use not expiring soon |
| Web | W3SVC and WAS running, every app pool started, https certificates bound to sites |
| SQL | MSSQLSERVER and SQLSERVERAGENT running, a test query works, every database backed up within the limit |

### Design rules for a check script

- **One row per server per check**, with Server, Check, Result and Detail. Easy to sort, filter, export and paste.
- **Exact server names** in every row. A server that doesn't answer gets a FAIL row saying so, never silence.
- **Limits as parameters** (free space, certificate days, backup hours), so the next person can see and change them.
- **Read-only.** A health check reports; fixing is a separate, deliberate step with its own ticket.
- **A summary per server** for the ticket ("LAB-WEB02: FAIL (2): disk, app pool LabAppPool"), with the full table attached.

### From script to ticket

The end of the script is the Day 17 pattern: save the table as a CSV, write one line per server as the note, and post both to the weekly health check issue. Run it from a scheduled task (Intermediate course) and the ticket fills itself every week.

!!! abstract "Ticket it"
    One line per server in the note (PASS, or FAIL with what failed), the CSV attached, and a new ticket (or a link to an existing one) for each FAIL. The health check issue records the checks; the problem tickets record the fixes.

!!! success "Name it"
    The server list is the heart of the check. A server missing from the list is never checked, so keep the list current: when a server is built or retired, update the list in the same change.

!!! warning "Security"
    The script runs with your rights on every server, so keep it read-only and signed (Expert course), store it where only admins can change it, and keep the Redmine key in the vault.

## Try it

Required services by role, on each server:

```powershell
$roles = @{ 'LAB-WEB01' = 'Web'; 'LAB-WEB02' = 'Web'; 'LAB-SQL01' = 'SQL' }
$needed = @{ 'Web' = 'WinRM', 'LabAgent', 'W3SVC', 'WAS'; 'SQL' = 'WinRM', 'LabAgent', 'MSSQLSERVER', 'SQLSERVERAGENT' }
foreach ($server in $roles.Keys | Sort-Object) {
    Get-Service -ComputerName $server -Name $needed[$roles[$server]] |
        Select-Object -Property MachineName, Name, Status
}
```

C: free space on each server:

```powershell
Invoke-Command -ComputerName LAB-WEB01, LAB-WEB02, LAB-SQL01 -ScriptBlock {
    $d = Get-PSDrive -Name C
    [pscustomobject]@{ Server = $env:COMPUTERNAME; PctFree = [math]::Round($d.Free / ($d.Used + $d.Free) * 100) }
} | Select-Object -Property Server, PctFree
```

App pools on the web servers:

```powershell
Invoke-Command -ComputerName LAB-WEB01, LAB-WEB02 -ScriptBlock { Get-IISAppPool } |
    Select-Object -Property PSComputerName, Name, State
```

Run the whole health check:

```powershell
C:\Lab\Scripts\day-19-Invoke-HealthCheck.ps1 | Format-Table -AutoSize
```

## Example script

```powershell
<#
    Sysadmin Day 19 example: one health check for every server.

    Checks each server by its role: services, C: free space, certificates
    in use, IIS app pools (web) and SQL backups (SQL). One row per server
    per check, PASS or FAIL, plus a summary line per server.
    With -TicketId it posts the summary and the CSV to that Redmine issue.
    It only reads; it changes nothing on the servers.
#>
param(
    # Each server's role decides which checks run.
    [hashtable]$Roles = @{ 'LAB-WEB01' = 'Web'; 'LAB-WEB02' = 'Web'; 'LAB-SQL01' = 'SQL' },

    [int]$MinPctFree = 15,
    [int]$MinCertDays = 30,
    [int]$MaxBackupHours = 26,

    [int]$TicketId,
    [string]$OutFile = "C:\Lab\Notes\health-$(Get-Date -Format 'yyyy-MM-dd_HHmm').csv"
)

$needed = @{
    Web = 'WinRM', 'LabAgent', 'W3SVC', 'WAS'
    SQL = 'WinRM', 'LabAgent', 'MSSQLSERVER', 'SQLSERVERAGENT'
}

function New-Row ($Server, $Check, $Ok, $Detail) {
    [pscustomobject]@{ Server = $Server; Check = $Check; Result = if ($Ok) { 'PASS' } else { 'FAIL' }; Detail = $Detail }
}

$rows = foreach ($server in $Roles.Keys | Sort-Object) {
    $role = $Roles[$server]
    try {
        $facts = Invoke-Command -ComputerName $server -ErrorAction Stop -ArgumentList $role, $needed[$role] -ScriptBlock {
            param($Role, $Services)
            $drive = Get-PSDrive -Name C
            $certs = if ($Role -eq 'Web') {
                $hashes = (Get-WebBinding -Protocol https).certificateHash
                Get-ChildItem -Path Cert:\LocalMachine\My | Where-Object Thumbprint -in $hashes
            } else {
                Get-ChildItem -Path Cert:\LocalMachine\My | Where-Object HasPrivateKey
            }
            [pscustomobject]@{
                Services = Get-Service -Name $Services | Select-Object -Property Name, Status
                PctFree  = [math]::Round($drive.Free / ($drive.Used + $drive.Free) * 100)
                Certs    = $certs | Select-Object -Property Subject, @{ Name = 'Days'; Expression = { ($_.NotAfter - (Get-Date)).Days } }
                Pools    = if ($Role -eq 'Web') { Get-IISAppPool | Select-Object -Property Name, State }
            }
        }
    }
    catch {
        New-Row $server 'Reachable' $false 'Did not answer on WinRM'
        continue
    }

    foreach ($svc in $facts.Services) { New-Row $server "Service $($svc.Name)" ($svc.Status -eq 'Running') $svc.Status }
    New-Row $server 'Disk C:' ($facts.PctFree -ge $MinPctFree) "$($facts.PctFree)% free"
    foreach ($cert in $facts.Certs) { New-Row $server "Cert $($cert.Subject)" ($cert.Days -ge $MinCertDays) "$($cert.Days) days left" }
    foreach ($pool in $facts.Pools) { New-Row $server "App pool $($pool.Name)" ($pool.State -eq 'Started') $pool.State }

    if ($role -eq 'SQL') {
        $q = "SELECT d.name AS DatabaseName, DATEDIFF(hour, MAX(b.backup_finish_date), GETDATE()) AS HoursSinceFull FROM sys.databases d LEFT JOIN msdb.dbo.backupset b ON b.database_name = d.name AND b.type = 'D' WHERE d.name <> 'tempdb' GROUP BY d.name"
        foreach ($db in Invoke-Sqlcmd -ServerInstance $server -Database msdb -Query $q) {
            New-Row $server "Backup $($db.DatabaseName)" ($db.HoursSinceFull -le $MaxBackupHours) "last full $($db.HoursSinceFull) hours ago"
        }
    }
}

$rows | Export-Csv -Path $OutFile -NoTypeInformation

# One line per server for the ticket.
$summary = foreach ($group in $rows | Group-Object -Property Server) {
    $fails = @($group.Group | Where-Object Result -eq 'FAIL')
    if ($fails.Count) { "$($group.Name): FAIL ($($fails.Count)): " + ($fails.Check -join ', ') } else { "$($group.Name): PASS" }
}

if ($TicketId) {
    $headers = @{ 'X-Redmine-API-Key' = (Get-Secret -Name LabRedmineKey -AsPlainText) }
    $name = Split-Path -Path $OutFile -Leaf
    $up = Invoke-RestMethod -Uri "http://lab-redmine/uploads.json?filename=$name" -Method Post -Headers $headers -InFile $OutFile -ContentType 'application/octet-stream'
    $note = "day-19-Invoke-HealthCheck.ps1 results:`r`n" + ($summary -join "`r`n")
    $body = @{ issue = @{ notes = $note; uploads = @(@{ token = $up.upload.token; filename = $name; content_type = 'text/csv' }) } } | ConvertTo-Json -Depth 4
    Invoke-RestMethod -Uri "http://lab-redmine/issues/$TicketId.json" -Method Put -Headers $headers -Body $body -ContentType 'application/json'
}

$summary
$rows
```

!!! example "Three ways"
    A morning health check:

    - **Click:** SolarWinds dashboards, plus a look at each server's services, disks, IIS Manager and SSMS.
    - **Command:** each check from **Try it**, one at a time.
    - **At scale:** the example script from a scheduled task, posting to the weekly ticket.

!!! info "Automate it"
    This is where the course has been heading: one script, every server by name, the same checks every time, the results in the ticket without anyone pasting them. Monitoring tells you when something breaks; a health check like this tells you what's about to.

## Lab

1. Run the first three **Try it** blocks. Which service, disk or pool is a problem, and on which server?
2. Run the whole health check. Which servers FAIL, and on which checks?
3. For each FAIL, find the lesson that fixes it (the LabAgent config from Day 8, the disk from Day 18, the stale backup from Day 16, the stopped pool from Day 20).
4. Fix the LabAgent on LAB-WEB01 (Day 8, lab step 4) and run the health check again. Which row changed?
5. Run it with `-TicketId 96` to post the results, then read issue #96 back through the API.
6. Add a server role or a check of your own (for example, the Day 10 baseline settings), and run it again.

## Check yourself

1. Why does each server need a role in the health check?

    ??? question "Answer"
        Different servers run different services. Checking for W3SVC on a SQL server, or SQL Agent on a web server, gives false failures.

2. What should happen when a server doesn't answer?

    ??? question "Answer"
        It gets a FAIL row saying it didn't answer. A silent skip is how a server goes unchecked.

3. Why keep the health check read-only?

    ??? question "Answer"
        It runs on every server with your rights. Fixes are deliberate changes with their own tickets, not side effects of a report.

4. What goes in the ticket?

    ??? question "Answer"
        One line per server (PASS, or FAIL with what failed), the full CSV attached, and a separate ticket for each problem found.
