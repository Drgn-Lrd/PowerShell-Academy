<#
    Day 16 example: can we reach every server on the list?

    For each exact name in servers.txt:
      - ping it once (Test-Connection -Quiet returns True or False)
      - record the result
    Then show a table and a count of failures.
#>

$servers = Get-Content -Path 'C:\Lab\servers.txt' |
    ForEach-Object { $_.Trim() } |
    Where-Object { $_ -ne '' }

# An empty array to collect one result row per server.
$results = @()

foreach ($server in $servers) {
    # Show progress so a long list doesn't look frozen.
    Write-Output "Pinging $server ..."

    # -Count 1 sends one ping. -Quiet gives back just True/False.
    $reachable = Test-Connection -ComputerName $server -Count 1 -Quiet

    # Add a row for this server.
    $results += [PSCustomObject]@{
        Server    = $server
        Reachable = $reachable
        Checked   = Get-Date -Format 'HH:mm:ss'
    }
}

# Show every server, failures first.
$results | Sort-Object Reachable, Server | Format-Table -AutoSize

# And a one-line summary.
$failed = @($results | Where-Object { -not $_.Reachable })
Write-Output "$($results.Count) servers checked, $($failed.Count) not reachable."
