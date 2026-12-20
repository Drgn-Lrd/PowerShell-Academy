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
