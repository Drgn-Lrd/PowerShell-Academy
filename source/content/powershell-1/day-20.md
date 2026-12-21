# Day 20: Capstone: server inventory

**Goal:** put the whole month together in one script that inventories every server on a list.

**Time:** the full lunch hour. Take two if you need them.

## The job

Your team lead asks: *"For every server on our list, I need the OS, how long since it last rebooted, free space on C:, and the soonest certificate expiry. And tell me which servers you couldn't check."*

## Requirements

Your script must:

1. Have a help block (`.SYNOPSIS`, `.DESCRIPTION`, `.EXAMPLE`).
2. Read exact server names from `C:\Lab\servers.txt`, ignoring blank lines and stray spaces.
3. Use `Invoke-Command` to collect, from each server:
    - OS name
    - Days since last boot
    - C: free space in GB and percent
    - The soonest certificate expiry date in `Cert:\LocalMachine\My`, and its subject
4. Label each server's certificate state OK, Warning (60 days or less) or Expired.
5. Save the results to a dated CSV in `C:\Lab\Reports`.
6. List every server that didn't answer.
7. Write a short plain-text summary to `C:\Lab\Reports` with one line per server and the servers that didn't answer.
8. Change nothing on any server.

Try it yourself first. The reference solution is below if you get stuck, and to compare with afterwards.

!!! info "Automate it"
    Picture doing this by hand: Remote Desktop to each server, check System, open This PC, open the certificate console, copy it all into a spreadsheet. Now picture doing it again next month. The script runs in seconds, every time, and never skips a server without telling you.

## Reference solution

```powershell
<#
.SYNOPSIS
    Inventories every server in a list: OS, uptime, C: space and soonest certificate expiry.

.DESCRIPTION
    Reads exact server names from a text file, collects facts from each
    server over PowerShell remoting, saves a dated CSV report and a
    plain-text summary, and lists any server that did not answer.

    Read-only: it changes nothing on any server.

.EXAMPLE
    .\Get-ServerInventory.ps1
    Runs against C:\Lab\servers.txt with a 60-day certificate warning.

.NOTES
    PowerShell Month 1 capstone.
#>

# ===================== SETTINGS =========================================
$serverFile   = 'C:\Lab\servers.txt'   # exact names, one per line
$reportFolder = 'C:\Lab\Reports'
$warnDays     = 60                     # certificate warning window
$stamp        = Get-Date -Format 'yyyy-MM-dd_HHmm'

# ===================== 1. READ THE LIST =================================
$servers = Get-Content -Path $serverFile |
    ForEach-Object { $_.Trim() } |      # remove stray spaces
    Where-Object { $_ -ne '' }          # drop blank lines

Write-Output "Checking $($servers.Count) servers from $serverFile ..."

# ===================== 2. COLLECT FROM EVERY SERVER =====================
# The script block runs ON each server. $using:warnDays sends our setting along.
$raw = Invoke-Command -ComputerName $servers -ErrorAction SilentlyContinue -ErrorVariable remoteErrors -ScriptBlock {

    $now  = Get-Date
    $os   = Get-CimInstance -ClassName Win32_OperatingSystem
    $disk = Get-CimInstance -ClassName Win32_LogicalDisk -Filter "DeviceID='C:'"

    # Soonest-expiring certificate (sort by expiry, take the first).
    $cert = Get-ChildItem -Path Cert:\LocalMachine\My |
        Sort-Object -Property NotAfter |
        Select-Object -First 1

    # Work out the certificate state, if there is a certificate at all.
    if (-not $cert) {
        $certState = 'No certificates'
        $certDays  = $null
    }
    else {
        $certDays = ($cert.NotAfter - $now).Days
        if     ($certDays -lt 0)              { $certState = 'Expired' }
        elseif ($certDays -le $using:warnDays) { $certState = 'Warning' }
        else                                   { $certState = 'OK' }
    }

    # One object per server. PSComputerName is added automatically.
    [PSCustomObject]@{
        OS             = $os.Caption
        DaysSinceBoot  = ($now - $os.LastBootUpTime).Days
        CFreeGB        = [math]::Round($disk.FreeSpace / 1GB, 1)
        CFreePct       = [math]::Round(($disk.FreeSpace / $disk.Size) * 100, 0)
        SoonestCert    = $cert.Subject
        CertExpires    = $cert.NotAfter
        CertDaysLeft   = $certDays
        CertState      = $certState
    }
}

# ===================== 3. TIDY THE RESULTS ==============================
# Put the server name first and drop the extra properties remoting adds.
$results = $raw |
    Select-Object @{ Name = 'Server'; Expression = { $_.PSComputerName } },
        OS, DaysSinceBoot, CFreeGB, CFreePct, SoonestCert, CertExpires, CertDaysLeft, CertState |
    Sort-Object -Property Server

# ===================== 4. WHO DIDN'T ANSWER? ============================
$answered = $results.Server
$missing  = @($servers | Where-Object { $_ -notin $answered })

# ===================== 5. SAVE THE CSV ==================================
$csvPath = Join-Path -Path $reportFolder -ChildPath "inventory_$stamp.csv"
$results | Export-Csv -Path $csvPath -NoTypeInformation

# ===================== 6. WRITE THE TEXT SUMMARY ========================
# One line per server that answered, in a fixed-width layout for readability.
$lines = foreach ($r in $results) {
    '{0,-12} {1,-40} up {2,3}d  C: {3,5} GB ({4}%)  cert {5}' -f `
        $r.Server, $r.OS, $r.DaysSinceBoot, $r.CFreeGB, $r.CFreePct, $r.CertState
}
# (The backtick ` at the end of a line continues the command on the next line.)

$missingText = if ($missing.Count -gt 0) { $missing -join ', ' } else { 'None' }

$summary = @"
Server inventory, $(Get-Date -Format 'yyyy-MM-dd HH:mm')
Checked:        $($servers.Count) servers from $serverFile
Answered:       $($answered.Count)
Did not answer: $missingText

$($lines -join "`r`n")

Full report: $csvPath
"@

$summaryPath = Join-Path -Path $reportFolder -ChildPath "inventory_$stamp.txt"
$summary | Out-File -FilePath $summaryPath

# ===================== 7. SHOW A SUMMARY ================================
$results | Format-Table Server, DaysSinceBoot, CFreePct, CertState -AutoSize
Write-Output "Answered: $($answered.Count) of $($servers.Count)"
if ($missing.Count -gt 0) { Write-Warning "Did not answer: $missingText" }
Write-Output "CSV:     $csvPath"
Write-Output "Summary: $summaryPath"
```

## Lab

1. Write your own version first, using the requirements. Use the reference only when stuck.
2. Run it with `LAB-FAKE99` in the server list. Check that it's reported as not answering, in the summary too.
3. Open the CSV in Excel or Notepad. Is every server that answered in it?
4. Find two lines in the reference solution that could be written another way (Day 18's table helps), and rewrite them. Does the script still work the same?
5. Stretch: add a column for the number of automatic services that are stopped on each server (Day 9).
6. Stretch: make the warning window a `param()` so you can run `.\Get-ServerInventory.ps1 -WarnDays 30`. You'll learn `param()` properly on Month 2, Day 1.

## Sample summary

```text
Server inventory, 2026-12-19 14:05
Checked:        4 servers from C:\Lab\servers.txt
Answered:       3
Did not answer: LAB-FAKE99

LAB-SQL01    Microsoft Windows Server 2022 Standard   up   9d  C:  41.2 GB (52%)  cert OK
LAB-WEB01    Microsoft Windows Server 2022 Standard   up   4d  C:  38.7 GB (49%)  cert Expired
LAB-WEB02    Microsoft Windows Server 2022 Standard   up   4d  C:  40.1 GB (51%)  cert Warning

Full report: C:\Lab\Reports\inventory_2026-12-19_1405.csv
```

## Check yourself

1. Why does the script compare `$servers` with the names that answered, instead of just reporting results?

    ??? question "Answer"
        Results only show servers that answered. Without the comparison, a dead server would silently vanish from the report and nobody would know it wasn't checked.

2. Why does the warning setting need `$using:` inside the script block?

    ??? question "Answer"
        The block runs on each remote server, where the local `$warnDays` variable doesn't exist.

3. What did this month teach you to do before running any script, including this one?

    ??? question "Answer"
        Read it: inputs, changes, safety checks and outputs. And check which machine and list it will run against.

**Well done.** You can now read and write real PowerShell. Month 2 turns scripts like this into tools other people can run safely.
