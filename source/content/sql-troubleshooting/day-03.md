# Day 3: Connection problems

**Goal:** tell from the error message which step of a connection failed (name, network, encryption, login or database), and fix three planted connection failures.

**Time:** about 15 minutes reading, 35 minutes lab.

## Read

### The message tells you the step

Connections fail in the same order as Day 1's checks, and each step has a recognizable message:

| Message contains | Step | Usual cause |
| --- | --- | --- |
| "network-related or instance-specific error", "server was not found or was not accessible" | Name or network | A typo in the server name, DNS pointing somewhere else, a firewall, the service stopped, or a named instance with SQL Browser off |
| "error: 26 - Error Locating Server/Instance Specified" | Named instance | The instance name is wrong, or SQL Browser can't be reached |
| "The target principal name is incorrect", "certificate chain was issued by an authority that is not trusted" | Encryption | Connecting by IP or an alias that isn't on the server's certificate, or a certificate the client doesn't trust |
| "Login failed for user" | Login | See the state, below |
| "Cannot open database ... requested by the login" | Database | The database name is wrong, it's offline, or the login has no user in it |

Since newer client libraries encrypt connections by default, the encryption errors are more common than they used to be. The fix is to connect by the name on the certificate (or give the server a proper certificate), not to turn on "trust server certificate" everywhere.

### Error 18456 and its states

A failed login shows the client only "Login failed for user 'x'". The **state** in the server's error log says why. The common ones:

| State | Means |
| --- | --- |
| 5 | No such login |
| 6 | A Windows login name was used as a SQL login |
| 7 | The login is disabled (and the password was wrong) |
| 8 | Wrong password |
| 11, 12 | Windows login is valid but has no access to the server |
| 18 | Password must be changed |
| 38, 40 | The database in the connection string couldn't be opened |
| 58 | SQL logins aren't allowed (Windows authentication only) |

So the client says "login failed"; the error log says "state 38", and that sends you to the database name in the app's connection string.

### Kerberos and SPNs

Windows logins from another server (like a web app passing the user's identity through) need **Kerberos**, and Kerberos needs a **service principal name** (SPN) registered for the SQL service account (`MSSQLSvc/lab-sql01.lab.local:1433`). Missing or duplicate SPNs give "Cannot generate SSPI context" or quiet fallbacks to NTLM. `setspn -L LAB\svc-sql` lists them; registering them is usually a domain admin's job.

!!! example "Three ways"
    Finding why an app can't connect:

    - **Click:** SSMS from the app server (or a UDL file) with the same server name and login, to see the full message.
    - **Command:** `Resolve-DnsName`, `Test-NetConnection -Port 1433`, `Invoke-Sqlcmd`, then the error log for the 18456 state.
    - **At scale:** today's example script, which runs those steps in order for each connection the app uses and says which step fails.

!!! abstract "Ticket it"
    The exact client message, the 18456 line and state from the error log with its time, the step that failed, and the fix. "Login failed" alone isn't a diagnosis.

!!! success "Name it"
    Test from the server the app runs on, by the exact name the app uses. "It works from my desk" tests a different path.

!!! warning "Security"
    Don't "fix" a login failure by making the app a sysadmin, turning on SQL authentication, or adding `TrustServerCertificate` to every connection string. Each of those trades the real fix for a security hole.

## Try it

A typo in the server name:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL1 -Query 'SELECT 1'
```

LAB-SQL01's old address, from before it was rebuilt:

```powershell
Invoke-Sqlcmd -ServerInstance 10.10.20.23 -Query 'SELECT 1'
```

Its current address, by IP:

```powershell
Invoke-Sqlcmd -ServerInstance 10.10.20.31 -Query 'SELECT 1'
```

By the name on its certificate, the way it should be:

```powershell
Invoke-Sqlcmd -ServerInstance lab-sql01.lab.local -Query 'SELECT @@SERVERNAME'
```

Now the server's side: every failed login and its state. The state is on the line before each "Login failed":

```powershell
$rows = Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'EXEC sp_readerrorlog 0, 1'
for ($i = 1; $i -lt $rows.Count; $i++) {
    if ($rows[$i].Text -like 'Login failed*') {
        [pscustomobject]@{ Time = $rows[$i].LogDate; State = ($rows[$i - 1].Text -replace '^.*State: (\d+).*$', '$1'); Text = $rows[$i].Text }
    }
}
```

The state 38 failure from LAB-WEB02 names a database. Is there one by that name?

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query 'SELECT name, state_desc FROM sys.databases'
Get-Content -Path '\\LAB-WEB02\C$\inetpub\LabApp\appsettings.json'
```

## Example script

```powershell
<#
    SQL Day 3 example: test a connection step by step, like the app makes it.

    Name, network, then a real login and query, with the database the app
    asks for. Says which step failed and what that usually means, instead
    of just "it doesn't work".
#>
param(
    [Parameter(Mandatory)]
    [string]$ServerInstance,

    [string]$Database = 'master',

    [int]$Port = 1433
)

$server = $ServerInstance.Split('\')[0].Split(',')[0]
$steps = [ordered]@{}

$ip = (Resolve-DnsName -Name $server -ErrorAction SilentlyContinue).IPAddress
$steps['1 name'] = if ($server -match '^\d+\.\d+\.\d+\.\d+$') { "an IP address: the certificate won't match it" } elseif ($ip) { "OK ($ip)" } else { 'FAIL: the name does not resolve (typo, or missing DNS record)' }

if ($ip -or $server -match '^\d') {
    $open = (Test-NetConnection -ComputerName $server -Port $Port).TcpTestSucceeded
    $steps['2 network'] = if ($open) { "OK (port $Port answers)" } else { "FAIL: port $Port doesn't answer (firewall, service stopped, or wrong address)" }

    if ($open) {
        try {
            $null = Invoke-Sqlcmd -ServerInstance $ServerInstance -Database $Database -Query 'SELECT 1' -ErrorAction Stop
            $steps['3 login and database'] = 'OK'
        }
        catch {
            $m = $_.Exception.Message
            $steps['3 login and database'] =
                if ($m -like '*target principal name*') { 'FAIL: encryption. Connect by the name on the certificate, not an IP or alias.' }
                elseif ($m -like '*Cannot open database*') { "FAIL: database '$Database' can't be opened. Check the name, and that the login has a user in it (18456 state 38)." }
                elseif ($m -like '*Login failed*') { 'FAIL: login. Read the 18456 state in the error log.' }
                else { "FAIL: $m" }
        }
    }
}

[pscustomobject]$steps | Format-List
```

## Lab

1. Run the four connection attempts in Try it. Which step does each fail at, from its message alone?
2. Read every failed login in the error log with its state. What does each state mean, using the table in Read?
3. The state 38 from LAB-WEB02: which database did it ask for, and which one exists? Where's the mistake, and which course fixed it? (Sysadmin, Day 20.)
4. The state 8 for `labreport_ro`: what would you check, and who would you ask? (Don't reset passwords without the account's owner.)
5. Run the example script (`C:\Lab\Scripts\day-03-Test-SqlConnection.ps1`) for `LAB-SQL1`, `10.10.20.31`, `lab-sql01.lab.local`, and `lab-sql01.lab.local -Database LabAp`.
6. On your lab VM: run `setspn -L` for your SQL service account and check the `MSSQLSvc` entries match the server's name and port.
7. Write the ticket note for the LAB-WEB02 failure: client message, server log line and state, cause and fix.

## Check yourself

1. "A network-related or instance-specific error occurred": which steps could have failed?

    ??? question "Answer"
        Name resolution or the network: a typo, DNS, a firewall, the service stopped, or a named instance with SQL Browser unreachable.

2. Why does connecting by IP give "the target principal name is incorrect"?

    ??? question "Answer"
        The connection is encrypted and the server's certificate is for its name, not the IP address, so the name check fails.

3. What does 18456 state 38 mean, and where do you look next?

    ??? question "Answer"
        The database named in the connection couldn't be opened. Check the database name in the app's connection string, and that the login has a user in that database.

4. Why not fix a login problem by adding the app's login to sysadmin?

    ??? question "Answer"
        It hides the real cause and gives the app full control of the server: a serious security hole.
