# Day 12: Fix, re-scan, verify

**Goal:** work the whole loop for two findings on one server: ticket, fix, re-scan, compare the results by plugin ID, and close with the scan as proof.

**Time:** about 15 minutes reading, 35 minutes lab.

## Read

### The loop

1. **Ticket:** the findings by plugin ID, the server, the scan result they came from, and the plan.
2. **Before:** save the current findings for that server (a scan result ID and an export).
3. **Fix:** the change, with notes as you go (Sysadmin Day 2), on a test server first if the change could break something.
4. **Re-scan** just that server with the same policy (Day 7), credentialed (Day 6).
5. **Compare** the new scan result with the old one by plugin ID: each finding is **fixed**, **still open**, or **new**.
6. **Close** with the new scan result ID and the comparison. If anything is still open, the ticket stays open.

### Gone means gone from a credentialed scan

A finding missing from a scan isn't fixed unless the scan could have seen it. Check three things before you call it fixed:

- The new scan result **scanned the host** (it's in the result at all).
- It was **credentialed** (plugin 19506, if the finding needs credentials).
- It used **the same kind of policy** as the scan that found it.

### Today's two findings

LAB-WEB01's HTTPS service offers TLS 1.0 (plugin 104743) and 3DES ciphers (plugin 42873). On Windows, both are controlled by **SCHANNEL** registry settings:

- `HKLM:\SYSTEM\CurrentControlSet\Control\SecurityProviders\SCHANNEL\Protocols\TLS 1.0\Server`, value `Enabled` = 0 (and `DisabledByDefault` = 1).
- `HKLM:\SYSTEM\CurrentControlSet\Control\SecurityProviders\SCHANNEL\Ciphers\Triple DES 168`, value `Enabled` = 0.

On a real server, SCHANNEL changes take effect after a **restart**, and turning off an old protocol can break old clients that connect to the server. Test first, and plan the restart into a window. (The lab's scan sees the change straight away.)

!!! example "Three ways"
    Turning off TLS 1.0 and 3DES on a web server:

    - **Click:** `regedit` on the server, or a tool your organization approves for SCHANNEL settings, then restart.
    - **Command:** `New-Item` and `New-ItemProperty` under the SCHANNEL keys through `Invoke-Command`, then a planned restart.
    - **At scale:** the group policy (or configuration baseline) that sets SCHANNEL on every web server, so the next server built doesn't come back with the same findings.

!!! abstract "Ticket it"
    The before scan result ID and the findings by plugin; each registry change with the server name; the restart time; the after scan result ID; and the comparison table: plugin, before, after, status.

!!! success "Name it"
    LAB-WEB02 has the same two findings. Fixing LAB-WEB01 doesn't close them there. Name each server in the ticket, and close each one with its own re-scan.

!!! info "Automate it"
    Comparing two scan results by plugin ID by hand is slow and easy to get wrong. Today's example script does it the same way every time, and its table is the proof for the ticket.

!!! warning "Security"
    Some old applications and monitoring tools still only speak TLS 1.0. Check what connects to the server (IIS logs, the app owner) before turning it off on production, and have a way back. Don't fix this by stopping HTTPS or blocking the scanner: the finding goes away and the weakness stays.

## Try it

Before: the findings on LAB-WEB01 and the scan result they came from:

```powershell
. C:\Lab\Scripts\day-02-AcasHelpers.ps1
$before = (Invoke-AcasApi -Path 'scanResult?fields=name,status,startTime').usable | Where-Object name -like '*weekly*' | Select-Object -First 1
"Before: scan result $($before.id)"
Get-AcasVuln -ScanResultId $before.id -Filter @{ dnsName = 'lab-web01.lab.local'; severity = '2,3,4' } |
    Select-Object -Property pluginID, pluginName, port
```

What are the SCHANNEL settings now? (A key that isn't there means Windows uses its default.)

```powershell
Invoke-Command -ComputerName LAB-WEB01 -ScriptBlock {
    $base = 'HKLM:\SYSTEM\CurrentControlSet\Control\SecurityProviders\SCHANNEL'
    Test-Path -Path "$base\Protocols\TLS 1.0\Server"
    Test-Path -Path "$base\Ciphers\Triple DES 168"
}
```

The fix:

```powershell
Invoke-Command -ComputerName LAB-WEB01 -ScriptBlock {
    $base = 'HKLM:\SYSTEM\CurrentControlSet\Control\SecurityProviders\SCHANNEL'

    # TLS 1.0 off for the server side
    New-Item -Path "$base\Protocols\TLS 1.0\Server" -Force | Out-Null
    New-ItemProperty -Path "$base\Protocols\TLS 1.0\Server" -Name Enabled -Value 0 -PropertyType DWord -Force | Out-Null
    New-ItemProperty -Path "$base\Protocols\TLS 1.0\Server" -Name DisabledByDefault -Value 1 -PropertyType DWord -Force | Out-Null

    # 3DES off
    New-Item -Path "$base\Ciphers\Triple DES 168" -Force | Out-Null
    New-ItemProperty -Path "$base\Ciphers\Triple DES 168" -Name Enabled -Value 0 -PropertyType DWord -Force | Out-Null

    Get-ItemProperty -Path "$base\Protocols\TLS 1.0\Server", "$base\Ciphers\Triple DES 168" | Select-Object -Property PSChildName, Enabled
}
```

On a real server, the restart comes next (in the window):

```powershell
Restart-Computer -ComputerName LAB-WEB01 -WhatIf
```

Re-scan LAB-WEB01 only, and wait for it (Day 7's script):

```powershell
$after = C:\Lab\Scripts\day-07-Start-HostRescan.ps1 -ComputerName LAB-WEB01
$after
```

Compare the two scan results for LAB-WEB01:

```powershell
C:\Lab\Scripts\day-12-Compare-ScanResult.ps1 -BeforeId $before.id -AfterId $after.ScanResult -ComputerName LAB-WEB01
```

## Example script

```powershell
<#
    ACAS Day 12 example: compare two scan results for one host, by plugin.

    For every plugin at or above a severity in either result: was it there
    before, is it there after, and so FIXED, STILL OPEN or NEW. Checks first
    that the after scan scanned the host with credentials, because a finding
    missing from a scan that couldn't see it isn't fixed.
#>
param(
    [Parameter(Mandatory)][string]$BeforeId,
    [Parameter(Mandatory)][string]$AfterId,
    [Parameter(Mandatory)][string]$ComputerName,

    [ValidateRange(0, 4)]
    [int]$MinSeverity = 2
)

. C:\Lab\Scripts\day-02-AcasHelpers.ps1

$dns = "$ComputerName.lab.local".ToLower()
$levels = ($MinSeverity..4) -join ','

# Is the after scan good enough to prove anything?
$info = Get-AcasVuln -ScanResultId $AfterId -Filter @{ pluginID = '19506'; dnsName = $dns }
if (-not $info) { throw "Scan result $AfterId didn't scan $ComputerName. Nothing can be called fixed." }
if ($info.pluginText -notmatch 'Credentialed checks : yes') { Write-Warning "Scan result $AfterId wasn't credentialed for $ComputerName. Findings that need credentials can't be called fixed." }

$was = @(Get-AcasVuln -ScanResultId $BeforeId -Filter @{ dnsName = $dns; severity = $levels })
$now = @(Get-AcasVuln -ScanResultId $AfterId -Filter @{ dnsName = $dns; severity = $levels })

$plugins = @($was.pluginID) + @($now.pluginID) | Where-Object { $_ } | Sort-Object -Unique
foreach ($id in $plugins) {
    $before = $was | Where-Object pluginID -eq $id | Select-Object -First 1
    $after = $now | Where-Object pluginID -eq $id | Select-Object -First 1
    [pscustomobject]@{
        Plugin = $id
        Name   = if ($before) { $before.pluginName } else { $after.pluginName }
        Status = if ($before -and -not $after) { 'FIXED' } elseif ($before) { 'STILL OPEN' } else { 'NEW' }
    }
}
```

## Lab

1. Find the newest weekly scan result, and LAB-WEB01's medium-and-up findings in it. Open a ticket with them (through the Redmine API, Sysadmin Day 17, or on paper).
2. Read plugins 104743 and 42873 on LAB-WEB01: port and evidence.
3. Check the SCHANNEL keys on LAB-WEB01, then make the fix.
4. Preview the restart, and write when it would happen on a real server.
5. Re-scan LAB-WEB01 with Day 7's script, and note the new scan result ID.
6. Run the example script (`C:\Lab\Scripts\day-12-Compare-ScanResult.ps1`) with the before and after IDs. Which plugins are FIXED, and what's STILL OPEN?
7. Is LAB-WEB01's LabZip finding still open? Why didn't today's change touch it?
8. Write the closing note: the before and after scan result IDs, the comparison table, and that LAB-WEB02 still needs the same fix (a ticket of its own, or the next step in this one).

## Check yourself

1. Name the three checks before calling a finding fixed because it's missing from a scan.

    ??? question "Answer"
        The scan scanned the host, it was credentialed (if the finding needs credentials), and it used the same kind of policy.

2. Why compare scan results by plugin ID instead of counting findings?

    ??? question "Answer"
        Counts can stay the same while one finding is fixed and another appears. By plugin you see exactly what's fixed, still open and new.

3. What usually has to happen after an SCHANNEL change on a real server?

    ??? question "Answer"
        A restart, planned into a window.

4. What's the at-scale fix for SCHANNEL findings?

    ??? question "Answer"
        A group policy or configuration baseline that sets SCHANNEL on every web server, so new servers don't come back with the same findings.
