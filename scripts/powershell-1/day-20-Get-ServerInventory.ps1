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
