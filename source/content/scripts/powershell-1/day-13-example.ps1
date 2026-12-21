<#
    Day 13 example: build a report header and a short summary from variables.
#>

# --- Collect facts into variables ---------------------------------------
$server   = $env:COMPUTERNAME
$runDate  = Get-Date -Format 'yyyy-MM-dd HH:mm'
$os       = Get-CimInstance -ClassName Win32_OperatingSystem
$disk     = Get-CimInstance -ClassName Win32_LogicalDisk -Filter "DeviceID='C:'"

# Work out free space as a percentage. [math]::Round(value, decimals).
$freeGB   = [math]::Round($disk.FreeSpace / 1GB, 1)
$sizeGB   = [math]::Round($disk.Size / 1GB, 1)
$freePct  = [math]::Round(($disk.FreeSpace / $disk.Size) * 100, 0)

# --- A one-line header with the format operator -------------------------
'{0} | {1} | C: {2} GB free of {3} GB ({4}%)' -f $server, $runDate, $freeGB, $sizeGB, $freePct

# --- A summary block with a here-string --------------------------------
# Double-quoted here-string, so the variables are filled in.
# $( ) is needed for the property $os.Caption.
$summary = @"
Disk check for $server
Run at:  $runDate
OS:      $($os.Caption)
C:       $freeGB GB free of $sizeGB GB ($freePct%)
"@

# Show it, and save it to a text file.
$summary
$summary | Out-File -FilePath "C:\Lab\Reports\disk-check_$server.txt"
