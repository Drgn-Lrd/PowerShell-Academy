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
