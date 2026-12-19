<#
.SYNOPSIS
    Verifies that every listed server has the wanted services running and
    enough free space, and reports pass or fail per server, by name.

.DESCRIPTION
    Read-only. One row per server and check. Servers that can't be reached
    are reported as "Not checked", never left out.
#>
function Test-ServerBaseline {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory, ValueFromPipeline)]
        [string[]]$ComputerName,

        [string[]]$Service = @('W32Time', 'WinRM'),

        [int]$MinFreeGB = 10
    )
    process {
        foreach ($server in $ComputerName) {
            if (-not (Test-Connection -ComputerName $server -Count 1 -Quiet)) {
                [pscustomobject]@{ Server = $server; Check = 'Reachable'; Actual = 'No answer'; Result = 'Not checked' }
                continue
            }
            foreach ($s in $Service) {
                $svc = Get-Service -Name $s -ErrorAction SilentlyContinue
                $state = if ($svc) { [string]$svc.Status } else { 'Not found' }
                $result = if ($state -eq 'Running') { 'Pass' } else { 'Fail' }
                [pscustomobject]@{ Server = $server; Check = "$s running"; Actual = $state; Result = $result }
            }
            $disk = Get-CimInstance -ClassName Win32_LogicalDisk
            $free = [math]::Round($disk.FreeSpace / 1GB, 1)
            $result = if ($free -ge $MinFreeGB) { 'Pass' } else { 'Fail' }
            [pscustomobject]@{ Server = $server; Check = "C: over $MinFreeGB GB free"; Actual = "$free GB"; Result = $result }
        }
    }
}

$results = Get-Content -Path C:\Lab\servers.txt | Test-ServerBaseline
$results | Format-Table -AutoSize
$results | Group-Object -Property Result | Select-Object -Property Name, Count
