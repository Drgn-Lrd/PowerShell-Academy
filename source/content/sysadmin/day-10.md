# Day 10: Security baseline, three ways

**Goal:** check baseline settings on every server by name, fix a failing one the right way for the job, and record which servers pass.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### What a baseline is

A **security baseline** is the list of settings every server of a kind must have. You don't write it from scratch:

- **DISA STIGs** (Security Technical Implementation Guides) are public, detailed and common in government and defense work. Each rule has an ID, a check and a fix.
- **CIS Benchmarks** from the Center for Internet Security cover the same ground with their own numbering.
- **Microsoft's security baselines** come as Group Policy objects you can import.

Your organization picks one and adds its own decisions. Your job is to check servers against it, fix what fails, and prove which servers pass.

Two examples this lesson uses, both under `HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System`:

| Setting | Registry value | Expected |
| --- | --- | --- |
| Interactive logon: Don't display last signed-in | `DontDisplayLastUserName` | 1 |
| Interactive logon: Machine inactivity limit | `InactivityTimeoutSecs` | 900 or less |

Many baselines also say SMB 1.0 must be removed, which is a Windows feature (Day 7): `FS-SMB1`.

### Where a setting really lives

Most security policy settings end up as a registry value or in the local security database. You can reach the same setting several ways:

- **The click way:** `secpol.msc` (Local Security Policy) > Local Policies > Security Options, on one server.
- **The command way:** read and set the registry value, or export and apply a security template with `secedit`.
- **At scale:** **Group Policy**, set once in a GPO linked to the servers' OU, applied by every server and re-applied every 90 minutes or so.

If a GPO sets a value, a local fix won't last: Group Policy puts its value back. Check with `gpresult /h report.html` which GPOs apply, and fix it in the GPO, through your change process.

### Check every server, by name

A baseline check is only useful as a table: each server, each setting, the value found, pass or fail. A blank value (the setting isn't there at all) is a fail, not a pass.

### Fixing a failing setting

Pick the way that fits the job:

- **One server, confirming by eye:** secpol.msc.
- **One or a few servers, scripted and repeatable:** `Set-ItemProperty` through `Invoke-Command`, or a `secedit` template.
- **Every server, kept that way:** the GPO. That's the right answer for anything in the baseline; the other two are for testing, emergencies and servers outside the domain.

Then run the check again. The "after" table is the proof.

!!! abstract "Ticket it"
    Attach the baseline table from before and after, name the rule IDs (STIG or CIS) the settings come from, say which way you fixed each failing server, and say whether a GPO owns the setting.

!!! success "Name it"
    "Baseline applied to the SQL servers" can't be checked. "DontDisplayLastUserName: LAB-SQL01 was 0, set to 1; LAB-WEB01 and LAB-WEB02 already 1" can.

!!! warning "Security"
    Test a baseline change on one lab server first: some settings (like removing SMB 1.0 or tightening authentication) can break old applications. Never loosen a baseline setting to make something work without a documented exception.

## Try it

The baseline file this lab uses:

```powershell
Import-Csv -Path C:\Lab\Baseline\baseline.csv | Format-Table -Property Setting, Name, Expected
```

Check one setting on every lab server:

```powershell
Invoke-Command -ComputerName LAB-WEB01, LAB-WEB02, LAB-SQL01 -ScriptBlock {
    $key = Get-ItemProperty -Path HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System
    [pscustomobject]@{
        Server                  = $env:COMPUTERNAME
        DontDisplayLastUserName = $key.DontDisplayLastUserName
        InactivityTimeoutSecs   = $key.InactivityTimeoutSecs
    }
} | Select-Object -Property Server, DontDisplayLastUserName, InactivityTimeoutSecs
```

Which server still has SMB 1.0?

```powershell
Invoke-Command -ComputerName LAB-WEB01, LAB-WEB02, LAB-SQL01 { Get-WindowsFeature -Name FS-SMB1 } |
    Select-Object -Property PSComputerName, Name, InstallState
```

Fix the first failing setting the command way, on the one server that fails:

```powershell
Invoke-Command -ComputerName LAB-SQL01 -ScriptBlock {
    Set-ItemProperty -Path HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System -Name DontDisplayLastUserName -Value 1
    Get-ItemPropertyValue -Path HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System -Name DontDisplayLastUserName
}
```

Fix the second one with a security template, the way you'd apply many settings at once:

```powershell
Invoke-Command -ComputerName LAB-WEB02 -ScriptBlock {
    secedit /export /cfg C:\Lab\before.inf /areas SECURITYPOLICY
    $fix = @(
        '[Unicode]', 'Unicode=yes', '[Registry Values]',
        'MACHINE\Software\Microsoft\Windows\CurrentVersion\Policies\System\InactivityTimeoutSecs=4,900',
        '[Version]', 'signature="$CHICAGO$"', 'Revision=1'
    )
    Set-Content -Path C:\Lab\fix.inf -Value $fix
    secedit /configure /db C:\Lab\fix.sdb /cfg C:\Lab\fix.inf /areas SECURITYPOLICY
}
```

## Example script

```powershell
<#
    Sysadmin Day 10 example: check a baseline on every server.

    Reads the baseline from a CSV (Setting, Path, Name, Expected) and checks
    each registry value on each server. One row per server per setting:
    the value found and PASS or FAIL. A missing value is a FAIL.
#>
param(
    [string]$BaselinePath = 'C:\Lab\Baseline\baseline.csv',

    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02', 'LAB-SQL01')
)

$baseline = Import-Csv -Path $BaselinePath

foreach ($server in $ComputerName) {
    foreach ($rule in $baseline) {
        $found = Invoke-Command -ComputerName $server -ArgumentList $rule.Path, $rule.Name -ScriptBlock {
            param($Path, $Name)
            (Get-ItemProperty -Path $Path -ErrorAction SilentlyContinue).$Name
        }

        if ($null -eq $found) { $result = 'FAIL (missing)' }
        elseif ("$found" -eq $rule.Expected) { $result = 'PASS' }
        else { $result = 'FAIL' }

        [pscustomobject]@{
            Server  = $server
            Setting = $rule.Name
            Found   = $found
            Result  = if ($result -eq 'PASS') { 'PASS' } else { "$result, expected $($rule.Expected)" }
        }
    }
}
```

!!! example "Three ways"
    Setting a baseline value:

    - **Click:** secpol.msc > Security Options on the server, then check it took.
    - **Command:** `Set-ItemProperty` through `Invoke-Command`, or a `secedit` template applied with `/configure`.
    - **At scale:** a Group Policy object linked to the servers' OU, so every server gets it and keeps it.

!!! info "Automate it"
    A baseline check that runs weekly and saves its table catches drift: the server someone changed by hand, the new server that missed the GPO, the setting an install quietly turned back.

## Lab

1. Run the **Try it** blocks up to the SMB 1.0 check. List each failing server and setting, by name.
2. Run the example script (`C:\Lab\Scripts\day-10-Test-Baseline.ps1`) and save its output to `C:\Lab\Notes\baseline-before.csv` with `Export-Csv`.
3. Fix DontDisplayLastUserName on LAB-SQL01 the command way (the fourth block).
4. Fix InactivityTimeoutSecs on LAB-WEB02 with the security template (the fifth block).
5. Remove SMB 1.0 from LAB-SQL01 with `Uninstall-WindowsFeature -Name FS-SMB1 -ComputerName LAB-SQL01`. Does it need a restart?
6. Run the example script again and save `baseline-after.csv`. Every row should be PASS.
7. On your lab VM: open secpol.msc and find both settings under Security Options, the click way.

## Check yourself

1. Why is a missing value a FAIL?

    ??? question "Answer"
        The baseline says the setting must be there with a value. Missing means Windows uses its default, which usually isn't what the baseline wants.

2. If a GPO sets a value, why won't a local fix last?

    ??? question "Answer"
        Group Policy re-applies its settings regularly, so it puts its own value back. Fix it in the GPO instead.

3. Which way is right for keeping a baseline on every server?

    ??? question "Answer"
        Group Policy. The command ways are for testing, emergencies and servers outside the domain; the click way is for one server.

4. What goes in the ticket?

    ??? question "Answer"
        The before and after tables, the rule IDs the settings come from, which way each server was fixed, and whether a GPO owns the setting.
