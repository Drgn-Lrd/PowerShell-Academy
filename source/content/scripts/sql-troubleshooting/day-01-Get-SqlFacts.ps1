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
