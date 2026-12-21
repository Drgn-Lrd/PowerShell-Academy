# Day 11: STIG compliance scans

**Goal:** read a compliance scan's results, find the failed checks on a server, fix one three ways, and prove it with a compliance re-scan.

**Time:** about 15 minutes reading, 35 minutes lab.

## Read

### STIGs, SCAP and audit files

A **STIG** (Security Technical Implementation Guide) is DISA's configuration standard for a product: Windows Server 2022, IIS 10, SQL Server 2022 and many more each have one. Each STIG is a list of **checks**, and each check says what to look at, what the right value is, and how to fix it. Real STIG checks have IDs like `WN22-SO-000070` and a vulnerability ID (`V-`) and a severity category: **CAT I** (high), **CAT II** (medium), **CAT III** (low).

ACAS checks STIG settings with a compliance scan: a policy that runs **audit files** (Tenable's format) or **SCAP** content (the government's standard format) against each server. It needs credentials, like any check that reads settings.

Not every check can be scanned. Some need a person to look ("is there a documented procedure for..."); those are **manual** checks, and they're recorded in the system's checklist with **STIG Viewer**, not by ACAS.

### Reading the results

Each compliance check shows up as its own result:

- **Passed:** the setting matches.
- **Failed:** it doesn't. The output shows the **remote value** (what the server has) and the **policy value** (what the STIG wants).
- **Warning** or **manual:** the scan couldn't decide; someone has to look.

The checks in the lab are made up and labeled `LABSTIG-`; they show the idea without copying any real STIG.

### Fix it the right way

A failed setting on one server is usually a symptom: the group policy didn't apply, or the server was built from an old image. Fix the server, then ask why it was wrong. If the right fix is a group policy change, that's the at-scale way, and it's someone's change to make with its own ticket.

Some fixes need a restart (removing a Windows feature like SMB 1.0, for example). Plan them into a window.

This is the same idea as the Sysadmin course's baseline lesson (Day 10), with ACAS doing the checking.

!!! example "Three ways"
    Setting "Do not display last user name" on a server:

    - **Click:** Local Security Policy (`secpol.msc`) on the server: Security Settings > Local Policies > Security Options > **Interactive logon: Don't display last signed-in** = Enabled. Or the same setting in the group policy that applies to the server.
    - **Command:** `Set-ItemProperty` on `HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System`, name `DontDisplayLastUserName`, value 1, through `Invoke-Command`.
    - **At scale:** the group policy for the server's OU, so every server gets it and keeps it; or a script over every server that the compliance scan says failed.

!!! abstract "Ticket it"
    The check ID and title, each server by name with its remote value before, the change and how you made it, any restart, and the compliance scan result after, showing PASSED for each server.

!!! success "Name it"
    Compliance is per server. "We fixed the inactivity limit" means each server by name now shows PASSED in a compliance scan result.

!!! warning "Security"
    Don't turn a STIG setting off to make an application work without going through your organization's process: that's a deviation, and it needs approval and a record. And don't fix settings locally on a server that gets them from group policy: the policy will put them back, or worse, hide that the policy is wrong.

## Try it

Failed compliance checks, everywhere:

```powershell
. C:\Lab\Scripts\day-02-AcasHelpers.ps1
Get-AcasVuln -Filter @{ pluginID = '21156'; severity = '3' } |
    Select-Object -Property dnsName, pluginName, @{ Name = 'LastSeen'; Expression = { ConvertFrom-AcasTime $_.lastSeen } }
```

The detail for one, with the remote and policy values:

```powershell
$check = Get-AcasVuln -Filter @{ pluginID = '21156'; pluginName = 'LABSTIG-0020'; severity = '3' }
$check.pluginText
```

Those results are from before LAB-SQL01 was rebuilt. Fix the asset list first (Day 3), so the server can be scanned at its new address:

```powershell
Invoke-AcasApi -Path 'asset/11' -Method PATCH -Body @{ definedIPs = '10.10.20.21,10.10.20.22,10.10.20.31' } | Select-Object -Property name, definedIPs
```

Check the setting on the server:

```powershell
Invoke-Command -ComputerName LAB-SQL01 -ScriptBlock {
    Get-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' -Name DontDisplayLastUserName
} | Select-Object -Property PSComputerName, DontDisplayLastUserName
```

Fix it the command way:

```powershell
Invoke-Command -ComputerName LAB-SQL01 -ScriptBlock {
    Set-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' -Name DontDisplayLastUserName -Value 1
    Get-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' -Name DontDisplayLastUserName
} | Select-Object -Property PSComputerName, DontDisplayLastUserName
```

Re-scan just LAB-SQL01 with the compliance policy:

```powershell
$scan = Invoke-AcasApi -Path scan -Method POST -Body @{
    name = 'STIG re-scan LAB-SQL01 (Test)'; type = 'policy'; policy = @{ id = '23' }; credentials = @( @{ id = '41' } )
    ipList = '10.10.20.31'; repository = @{ id = '1' }; schedule = @{ type = 'template' }
}
$resultId = (Invoke-AcasApi -Path "scan/$($scan.id)/launch" -Method POST).scanResult.id
Get-AcasVuln -ScanResultId $resultId -Filter @{ pluginID = '21156' } |
    Select-Object -Property dnsName, pluginName, @{ Name = 'Result'; Expression = { if ($_.severity.id -eq '0') { 'PASSED' } else { 'FAILED' } } }
```

## Example script

```powershell
<#
    ACAS Day 11 example: failed compliance checks, by server.

    Lists every failed check with the server (and the address it was scanned
    at), the check, the remote value and the policy value, from the cumulative
    results or one scan result. Use it as the checklist for the fix ticket.
    In the cumulative view, results for an old address stay until they age out.
#>
param(
    [string]$ScanResultId
)

. C:\Lab\Scripts\day-02-AcasHelpers.ps1

$query = @{ Filter = @{ pluginID = '21156'; severity = '3,4' } }
if ($ScanResultId) { $query.ScanResultId = $ScanResultId }

foreach ($row in Get-AcasVuln @query) {
    $lines = $row.pluginText -split "`n"
    # -match on an array hands back an array; [string] turns the one line into text
    [pscustomobject]@{
        Server = '{0} ({1})' -f $row.dnsName.Split('.')[0].ToUpper(), $row.ip
        Check  = $row.pluginName.Split(':')[0]
        Remote = [string](($lines -match '^Remote value:') -replace '^Remote value:\s*', '')
        Policy = [string](($lines -match '^Policy value:') -replace '^Policy value:\s*', '')
    }
}
```

## Lab

1. List the failed compliance checks. Which server has them, and when was it last scanned?
2. Read LABSTIG-0020's output. What's the remote value and the policy value?
3. Run the example script (`C:\Lab\Scripts\day-11-Get-ComplianceFailures.ps1`) for the checklist.
4. Fix the asset list so LAB-SQL01 is scanned at its new address (Day 3).
5. Fix LABSTIG-0020 on LAB-SQL01 the command way, and check the value.
6. LABSTIG-0030 wants SMB 1.0 removed. Preview it, and read whether it needs a restart:

    ```powershell
    Uninstall-WindowsFeature -Name FS-SMB1 -ComputerName LAB-SQL01 -WhatIf
    ```

    Remove it for real (it's a lab; on a real server this waits for a window).
7. Re-scan LAB-SQL01 with the compliance policy, and run the example script for the new scan result. What's left?
8. Write the ticket note, with the click way and the at-scale way you'd use on a real network for each check.

## Check yourself

1. What's the difference between a passed, a failed and a manual check?

    ??? question "Answer"
        Passed matches the policy value; failed doesn't, and shows the remote and policy values; manual can't be decided by a scan and needs a person, recorded in the checklist.

2. Why does a compliance scan need credentials?

    ??? question "Answer"
        It reads settings (registry, policies, features) that can only be seen by logging in.

3. Why might fixing a setting locally be the wrong fix?

    ??? question "Answer"
        If the server gets the setting from group policy, the policy will put it back, or the real problem (the policy not applying) stays hidden.

4. What's a STIG CAT I?

    ??? question "Answer"
        The highest severity category of STIG check.
