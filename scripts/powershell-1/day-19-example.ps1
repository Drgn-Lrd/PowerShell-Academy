<#
    Day 19 example: run one read-only check on every server in the list,
    and report exactly which servers answered.

    The check: OS name and last boot time.
#>

# --- The exact names to check -------------------------------------------
$servers = Get-Content -Path 'C:\Lab\servers.txt' |
    ForEach-Object { $_.Trim() } |
    Where-Object { $_ -ne '' }

# --- Run the check everywhere at once ------------------------------------
# -ErrorAction SilentlyContinue: don't fill the screen with red for dead servers.
# -ErrorVariable remoteErrors: keep those errors so we can report them.
$results = Invoke-Command -ComputerName $servers -ErrorAction SilentlyContinue -ErrorVariable remoteErrors -ScriptBlock {
    # Everything in here runs ON the remote server.
    $os = Get-CimInstance -ClassName Win32_OperatingSystem
    [PSCustomObject]@{
        OS       = $os.Caption
        LastBoot = $os.LastBootUpTime
    }
}

# --- Who answered, and who didn't? --------------------------------------
$answered = $results.PSComputerName | Sort-Object -Unique
$missing  = $servers | Where-Object { $_ -notin $answered }

# --- Report ---------------------------------------------------------------
$results | Select-Object PSComputerName, OS, LastBoot | Sort-Object PSComputerName | Format-Table -AutoSize

Write-Output "Answered: $($answered.Count) of $($servers.Count)"
if ($missing) {
    Write-Warning ("Did not answer: " + ($missing -join ', '))
}
