# Day 12: One setting, many ways

**Goal:** change the same Windows setting from PowerShell three ways: a dedicated cmdlet, a built-in tool, and the registry, then read it back each way and know which one wins.

**Time:** about 20 minutes reading, 25 minutes lab.

## Read

### Three doors into one room

Most Windows settings live in one place underneath (often the registry), but there are several ways in:

1. **A dedicated cmdlet**, when one exists. It knows the rules for the setting, checks your value and gives you objects back. Always the first choice.
2. **A built-in tool** like `secedit`, `auditpol` or `tzutil`. Older, text in and text out, but they cover settings no cmdlet does, and they're on every server.
3. **The registry directly**, with `Get-ItemProperty` and `Set-ItemProperty`. Works for almost anything, but nothing checks your value, and some settings must not be written there by hand.

### Example 1: the time zone

The time zone has all three doors:

```powershell
Get-TimeZone                       # cmdlet
tzutil /g                          # built-in tool
Get-ItemPropertyValue -Path HKLM:\SYSTEM\CurrentControlSet\Control\TimeZoneInformation -Name TimeZoneKeyName   # registry
```

To change it, use the cmdlet or the tool. **Don't** write the registry value by hand: Windows keeps several related values in step (the bias, the daylight rules), and changing one leaves the others wrong.

```powershell
Set-TimeZone -Id 'Central Standard Time'
tzutil /s "Eastern Standard Time"
```

### Example 2: the logon banner

The logon banner (the "authorized use only" notice before sign-in) is a security setting with no dedicated cmdlet. Two doors are left.

**The registry.** It lives in two values under the `System` policies key:

```powershell
$key = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System'
Get-ItemProperty -Path $key -Name LegalNoticeCaption, LegalNoticeText
Set-ItemProperty -Path $key -Name LegalNoticeCaption -Value 'Notice'
Set-ItemProperty -Path $key -Name LegalNoticeText -Value 'Authorized use only. Activity is monitored.'
```

**`secedit`**, the security template tool. Export the current security policy to a file, change the lines you want, and apply it back:

```powershell
secedit /export /cfg C:\Lab\secpol.inf
Select-String -Path C:\Lab\secpol.inf -Pattern 'LegalNotice'
```

In the exported file, `LegalNoticeText=7,` is followed by the text (`7` means a multi-line text value, and commas start new lines), and `LegalNoticeCaption=1,"Notice"` is a plain text value (`1`) in quotes. After editing the file:

```powershell
secedit /configure /db C:\Lab\secpol.sdb /cfg C:\Lab\secpol.inf /areas SECURITYPOLICY
```

`/db` is a working database `secedit` needs; `/areas SECURITYPOLICY` limits the change to policy settings, so nothing else in the template is applied.

### Example 3: the audit policy

The audit policy (what goes in the Security log) has its own tool, `auditpol`. Its settings live in a part of the system the registry door can't reach safely, so the tool is the way:

```powershell
auditpol /get /subcategory:"Logon"
auditpol /set /subcategory:"File System" /success:enable /failure:enable
```

### Which one wins?

If **Group Policy** sets the same thing, Group Policy wins. It re-applies on a schedule (about every 90 minutes, and at every restart), quietly putting back its own value over yours. So before changing a security setting by hand, check whether a policy owns it:

```{.powershell .no-try}
gpresult /h C:\Lab\Reports\gp.html     # which policies apply, and what they set
```

That runs on your lab VM (the practice console doesn't simulate Group Policy). If a policy owns the setting, change the policy, not the server.

!!! warning "Security"
    These are security settings. Change them on a lab server first, read them back every way you can, and record the before and after values (Day 7). On a real server, a setting that a Group Policy also controls should only change through that policy, or your change will silently vanish.

!!! tip "Same command, different spelling"
    `gp` is `Get-ItemProperty`, and `sp` is `Set-ItemProperty`. `HKLM:\` and `Registry::HKEY_LOCAL_MACHINE\` are the same place. `reg query` and `reg add` are the old command-line registry tool, and you'll see them in old batch files.

## Try it

```powershell
Get-TimeZone
tzutil /g
Get-ItemPropertyValue -Path HKLM:\SYSTEM\CurrentControlSet\Control\TimeZoneInformation -Name TimeZoneKeyName
```

```powershell
Set-TimeZone -Id 'Central Standard Time'
tzutil /g
tzutil /s "Eastern Standard Time"
(Get-TimeZone).Id
```

```powershell
$key = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System'
Get-ItemProperty -Path $key -Name LegalNoticeCaption, LegalNoticeText
Set-ItemProperty -Path $key -Name LegalNoticeCaption -Value 'Notice'
Set-ItemProperty -Path $key -Name LegalNoticeText -Value 'Authorized use only. Activity is monitored.'
Get-ItemPropertyValue -Path $key -Name LegalNoticeText
```

```powershell
secedit /export /cfg C:\Lab\secpol.inf
Select-String -Path C:\Lab\secpol.inf -Pattern 'LegalNotice'
```

```powershell
auditpol /get /subcategory:"Logon"
auditpol /get /category:"Object Access"
```

## Example script

```powershell
<#
    Day 12 example: set the logon banner one of two ways, then read it back both ways.

    -Method Registry writes the two registry values directly.
    -Method Secedit exports the security policy, changes the two lines and applies it.
    Either way, the script reads the banner back from the registry and from a fresh
    secedit export, so you can see both doors agree.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [string]$Caption = 'Notice',
    [string]$Text = 'Authorized use only. Activity on this server is monitored.',
    [ValidateSet('Registry', 'Secedit')]
    [string]$Method = 'Registry'
)

$key = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System'
$inf = 'C:\Lab\secpol.inf'

$before = Get-ItemProperty -Path $key -Name LegalNoticeCaption, LegalNoticeText
"Before: caption '$($before.LegalNoticeCaption)', text '$($before.LegalNoticeText)'"

if ($PSCmdlet.ShouldProcess($env:COMPUTERNAME, "Set the logon banner with $Method")) {
    if ($Method -eq 'Registry') {
        Set-ItemProperty -Path $key -Name LegalNoticeCaption -Value $Caption
        Set-ItemProperty -Path $key -Name LegalNoticeText -Value $Text
    }
    else {
        secedit /export /cfg $inf | Out-Null
        # In the template, a comma starts a new line of the banner, so swap commas for semicolons.
        $safeText = $Text -replace ',', ';'
        (Get-Content -Path $inf) `
            -replace 'LegalNoticeCaption=1,.*', "LegalNoticeCaption=1,""$Caption""" `
            -replace 'LegalNoticeText=7,.*', "LegalNoticeText=7,$safeText" |
            Set-Content -Path $inf
        secedit /configure /db C:\Lab\secpol.sdb /cfg $inf /areas SECURITYPOLICY | Out-Null
    }
}

# Read it back both ways.
$after = Get-ItemProperty -Path $key -Name LegalNoticeCaption, LegalNoticeText
"Registry now: caption '$($after.LegalNoticeCaption)', text '$($after.LegalNoticeText)'"

secedit /export /cfg $inf | Out-Null
'secedit now:'
Select-String -Path $inf -Pattern 'LegalNotice' | ForEach-Object { '  ' + $_.Line.Split('\')[-1] }
```

!!! note "More than one way"
    This whole lesson is the box. For one setting:

    - **The cmdlet** (`Set-TimeZone`): checks your value, gives objects back, easy to read in a script. Use it when it exists.
    - **The tool** (`tzutil`, `secedit`, `auditpol`): on every server, and covers settings no cmdlet does, but it's text in and text out.
    - **The registry** (`Set-ItemProperty`): reaches almost anything and is easy to read back, but nothing checks the value, and some settings (like the time zone) must not be written there by hand.

!!! info "Automate it"
    Reading back is the part to automate. A function that reads a setting all three ways and reports whether they agree is a quick health check you can run on every server with `Invoke-Command`.

## Lab

1. Read the time zone all three ways. Change it with `Set-TimeZone`, read it back with `tzutil /g` and the registry, then put it back with `tzutil /s`.
2. Set the logon banner through the registry and read it back with `Get-ItemPropertyValue`.
3. Export the security policy with `secedit` and find both banner lines. What do the `7,` and `1,` mean?
4. Run the example script (`C:\Lab\Scripts\day-12-Set-LogonBanner.ps1`) with `-Method Secedit -Text 'Lab use only.'`. Do the registry and `secedit` agree afterwards?
5. Turn on success and failure auditing for **File System** with `auditpol`, and read it back.
6. On your lab VM: run `gpresult /h` and check whether any Group Policy sets the logon banner. If one does, what happens to a change you make by hand?

## Check yourself

1. Why is a dedicated cmdlet the first choice when one exists?

    ??? question "Answer"
        It knows the setting's rules, checks your value, and gives objects back that are easy to read and test in a script.

2. Why shouldn't you set the time zone by writing `TimeZoneKeyName` in the registry?

    ??? question "Answer"
        Windows keeps several related values in step. Changing one by hand leaves the others wrong. `Set-TimeZone` or `tzutil` change them all together.

3. What does `/areas SECURITYPOLICY` do in `secedit /configure`?

    ??? question "Answer"
        It applies only the policy settings from the template, so nothing else in it is changed.

4. A Group Policy sets the logon banner, and you change it by hand. What happens?

    ??? question "Answer"
        The next time Group Policy applies (about every 90 minutes, or at restart) it puts its own value back. Change the policy instead.
