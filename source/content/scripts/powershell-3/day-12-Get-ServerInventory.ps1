<#
.SYNOPSIS
    Collects hardware, disk and service details from each named server over
    one set of CIM sessions, one row per server.

.DESCRIPTION
    Servers that can't be reached get a row too, with the error, so the
    report always has one row for every name asked for.

.EXAMPLE
    .\day-12-Get-ServerInventory.ps1 -ComputerName LAB-WEB01, LAB-WEB02, LAB-SQL01, LAB-FAKE99
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [string[]]$ComputerName,

    [int]$LowDiskPct = 15
)

foreach ($name in $ComputerName) {
    try {
        $session = New-CimSession -ComputerName $name -ErrorAction Stop
    } catch {
        [pscustomobject]@{ Server = $name; Reached = $false; Error = $_.Exception.Message }
        continue
    }
    try {
        $os    = Get-CimInstance -CimSession $session -ClassName Win32_OperatingSystem
        $cs    = Get-CimInstance -CimSession $session -ClassName Win32_ComputerSystem
        $disks = Get-CimInstance -CimSession $session -ClassName Win32_LogicalDisk -Filter 'DriveType = 3'
        $down  = Get-CimInstance -CimSession $session -Query "SELECT Name FROM Win32_Service WHERE StartMode = 'Auto' AND State <> 'Running'"

        $low = foreach ($d in $disks) {
            $pct = [math]::Round($d.FreeSpace / $d.Size * 100, 1)
            if ($pct -lt $LowDiskPct) { "$($d.DeviceID) $pct%" }
        }
        [pscustomobject]@{
            Server       = $name
            Reached      = $true
            OS           = $os.Caption
            LastBoot     = $os.LastBootUpTime
            MemoryGB     = [math]::Round($cs.TotalPhysicalMemory / 1GB, 1)
            LowDisks     = $low -join ', '
            AutoNotRun   = ($down.Name | Sort-Object) -join ', '
            Error        = ''
        }
    } finally {
        Remove-CimSession -CimSession $session
    }
}
