<#
    Day 6 example: a remote inventory that keeps going when a server fails.

    For each server in C:\Lab\servers.txt it asks for the OS name and the
    last boot time. A server that can't be reached still gets a row, with
    a message that says what to check next.
#>

$servers = Get-Content -Path C:\Lab\servers.txt | Where-Object { $_.Trim() }

$results = foreach ($server in $servers) {
    $server = $server.Trim()
    try {
        # -ErrorAction Stop makes a connection failure terminating,
        # so the catch block below sees it.
        $info = Invoke-Command -ComputerName $server -ErrorAction Stop -ScriptBlock {
            $os = Get-CimInstance -ClassName Win32_OperatingSystem
            [pscustomobject]@{ OS = $os.Caption; LastBoot = $os.LastBootUpTime }
        }
        [pscustomobject]@{
            Server   = $server
            Status   = 'OK'
            OS       = $info.OS
            LastBoot = $info.LastBoot
            Next     = ''
        }
    }
    catch {
        # Which server, what happened, what to do next.
        [pscustomobject]@{
            Server   = $server
            Status   = 'Failed'
            OS       = ''
            LastBoot = $null
            Next     = "Check the name, then run: Test-WSMan $server"
        }
        Write-Warning "${server}: $($_.Exception.Message)"
    }
}

$results | Format-Table -Property Server, Status, OS, Next -AutoSize
"$(@($results | Where-Object Status -eq 'Failed').Count) of $($results.Count) servers failed."
