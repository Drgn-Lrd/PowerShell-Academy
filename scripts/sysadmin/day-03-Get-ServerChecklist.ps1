<#
    Sysadmin Day 3 example: a per-server checklist for a change.

    Reads exact names from a file, checks each, and writes a result table
    with a row for every name, ready for the ticket. Servers that can't be
    reached are listed as "Not reached", never left out.
#>
param(
    [string]$ServerFile = 'C:\Lab\servers.txt',
    [string]$ServiceName = 'W32Time'
)

# One exact name per line; ignore blank lines and stray spaces.
$servers = Get-Content -Path $ServerFile |
    ForEach-Object { $_.Trim() } |
    Where-Object { $_ -ne '' }

$table = foreach ($server in $servers) {
    if (-not (Test-Connection -ComputerName $server -Count 1 -Quiet)) {
        [pscustomobject]@{ Server = $server; Result = 'Not reached'; Note = 'No answer on ping' }
        continue
    }
    $svc = Invoke-Command -ComputerName $server -ScriptBlock { Get-Service -Name $using:ServiceName }
    $result = if ($svc.Status -eq 'Running') { 'Done' } else { 'Failed' }
    [pscustomobject]@{ Server = $server; Result = $result; Note = "$ServiceName is $($svc.Status)" }
}

$table | Format-Table -AutoSize
"Total $($table.Count): " + (($table | Group-Object -Property Result | ForEach-Object { "$($_.Count) $($_.Name)" }) -join ', ')
