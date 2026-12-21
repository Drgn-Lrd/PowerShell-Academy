# Day 7: Constrained Language Mode and application control

**Goal:** know what Constrained Language Mode blocks, why servers locked down with AppLocker or WDAC run your scripts in it, and how to write modules that still work there.

**Time:** about 20 minutes reading, 30 minutes lab.

## Read

### Application control

On a locked-down server, not every program is allowed to run. **Application control** decides which ones are. Windows has two kinds:

- **AppLocker**: rules by publisher, path or file hash, set by Group Policy. Older and simpler.
- **WDAC** (Windows Defender Application Control, now also called **App Control for Business**): rules enforced by the operating system itself, harder to get around. Microsoft's recommended choice for new deployments.

Both can name which scripts are trusted, usually by signature (Day 5) or by path.

### What happens to PowerShell

When application control is enforcing, PowerShell checks each script:

- A script the policy **trusts** runs in **FullLanguage** mode, as normal.
- Anything else, including what you type at the console, runs in **Constrained Language Mode** (CLM).

CLM keeps PowerShell useful for administration but takes away the parts attackers need to reach deep into Windows:

| Blocked in CLM | Still works |
| --- | --- |
| calling methods on most .NET types: `[System.IO.File]::ReadAllText()` | cmdlets: `Get-Content`, `Get-ChildItem`, `Restart-Service` |
| `New-Object` for .NET and COM types: `New-Object Net.WebClient` | core types: strings, numbers, dates, `[math]`, `[regex]`, hashtables, arrays |
| `Add-Type`, so no compiling C# | `[pscustomobject]`, functions, modules, `if`, `foreach`, pipelines |
| setting properties on non-core objects | `Invoke-RestMethod`, `ConvertFrom-Json`, `Select-String` |

### Checking the mode

```powershell
$ExecutionContext.SessionState.LanguageMode
```

`FullLanguage` is normal. `ConstrainedLanguage` means CLM. You'll also see `RestrictedLanguage` and `NoLanguage`, used by JEA endpoints (Day 8).

You can switch yourself into CLM to test, but you can't switch back: going back to `FullLanguage` would defeat the point. Close the window, or in the practice console press **Reset Lab**.

### Writing scripts that survive CLM

The fix is nearly always the same: **use the cmdlet instead of the .NET call.**

| Instead of | Use |
| --- | --- |
| `[System.IO.File]::ReadAllText($p)` | `Get-Content -Path $p -Raw` |
| `[System.IO.File]::WriteAllText($p, $t)` | `Set-Content -Path $p -Value $t` |
| `(New-Object Net.WebClient).DownloadString($u)` | `Invoke-RestMethod -Uri $u` |
| `Add-Type` with C# | a cmdlet, or a signed module the policy trusts |

The .NET calls are often faster, which is why people use them (Day 13). If you need one, the right answer is to sign the module so the policy trusts it, not to look for a way around CLM.

!!! warning "Security"
    CLM is a security boundary set by the security team. Never try to get around it: no `-Version 2` (PowerShell 2 has no CLM and should be removed from servers), no copying `powershell.exe`, no tricks from the internet. If a script you need is blocked, the fix is to get it reviewed and signed so the policy trusts it.

!!! tip "Same command, different spelling"
    You'll see the mode checked as `$ExecutionContext.SessionState.LanguageMode`, `$ExecutionContext.SessionState.LanguageMode -eq 'ConstrainedLanguage'`, or by reading `$Host.Runspace.LanguageMode` in some older scripts. Same setting, read from different places.

## Try it

The practice console has a module called **LabTools** in `C:\Program Files\WindowsPowerShell\Modules`. It works in FullLanguage. Load it and try its functions:

```powershell
Import-Module LabTools
Get-Command -Module LabTools
Get-LabFileText -Path C:\Lab\Config\appsettings.json
New-LabReportName
```

Now drop into Constrained Language Mode, the way a locked-down server would run it:

```powershell
$ExecutionContext.SessionState.LanguageMode = 'ConstrainedLanguage'
$ExecutionContext.SessionState.LanguageMode
```

Try the functions again. Which fail?

```powershell
Get-LabFileText -Path C:\Lab\Config\appsettings.json
Send-LabAlert -Message 'Test alert'
Get-LabCertStatus
New-LabReportName
```

Look at why:

```powershell
Get-Content -Path 'C:\Program Files\WindowsPowerShell\Modules\LabTools\LabTools.psm1'
```

Try to switch back. (Then press **Reset Lab** to get FullLanguage back.)

```powershell
$ExecutionContext.SessionState.LanguageMode = 'FullLanguage'
```

## Example script

```powershell
<#
.SYNOPSIS
    Scans PowerShell files for calls that fail under Constrained Language
    Mode, and suggests the cmdlet to use instead.

.DESCRIPTION
    Reads each .ps1 and .psm1 file under -Path and reports every line that
    calls a .NET method on a non-core type, uses New-Object for a .NET or COM
    type, or uses Add-Type. It's a quick check, not a full parser, so read
    each hit before changing anything.

.EXAMPLE
    .\day-07-Find-ClmProblem.ps1 -Path 'C:\Program Files\WindowsPowerShell\Modules\LabTools'
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidateScript({ Test-Path -Path $_ })]
    [string]$Path
)

$checks = @(
    @{ Pattern = '\[System\.IO\.File\]::ReadAll'; Fix = 'Get-Content -Raw' }
    @{ Pattern = '\[System\.IO\.File\]::Write';   Fix = 'Set-Content' }
    @{ Pattern = 'Net\.WebClient';                Fix = 'Invoke-RestMethod or Invoke-WebRequest' }
    @{ Pattern = 'New-Object\s+-ComObject';       Fix = 'a cmdlet, or a signed module' }
    @{ Pattern = 'Add-Type';                      Fix = 'a cmdlet, or a signed module' }
)

$files = Get-ChildItem -Path $Path -Recurse -Include *.ps1, *.psm1
foreach ($file in $files) {
    foreach ($check in $checks) {
        Select-String -Path $file.FullName -Pattern $check.Pattern | ForEach-Object {
            [pscustomobject]@{
                File = $file.Name
                Line = $_.LineNumber
                Code = $_.Line.Trim()
                Fix  = $check.Fix
            }
        }
    }
}
```

!!! note "More than one way"
    Two genuinely different ways to find what breaks under CLM:

    - **Read the code**, as the example script does: quick, and finds problems in code paths you didn't run.
    - **Run it in CLM** and see what fails, as in Try it: proves what really breaks, but only for the code you actually ran.

    Use both: scan first, then run the module in CLM on a test VM.

!!! info "Automate it"
    Add the scan to your review checklist (Day 19). A module that passes it today keeps working the day the security team turns on WDAC, instead of failing on every server at once.

## Lab

1. Load LabTools and run all four functions in FullLanguage.
2. Switch to CLM. Which functions fail, and what does each error say?
3. Read `LabTools.psm1`. Which line in each failing function is the problem?
4. Run the example script against the LabTools folder. Does it find the same lines?
5. Press **Reset Lab**. Write CLM-safe versions of `Get-LabFileText` and `Send-LabAlert` using the cmdlets from the table, switch to CLM, and run them. (For `Send-LabAlert`, `Invoke-RestMethod -Uri ... -Method Post -Body $Message` is the cmdlet. The lab monitoring address doesn't exist, so expect a connection error, not a language mode error.)
6. On your lab VM: run your Month 2 module in a CLM window (`$ExecutionContext.SessionState.LanguageMode = 'ConstrainedLanguage'`) and fix what fails.

## Check yourself

1. When does PowerShell run a script in Constrained Language Mode?

    ??? question "Answer"
        When application control (AppLocker or WDAC) is enforcing and the script isn't trusted by the policy. Interactive commands run in CLM too.

2. Why does `[System.IO.File]::ReadAllText()` fail in CLM when `Get-Content -Raw` works?

    ??? question "Answer"
        CLM blocks method calls on most .NET types, but cmdlets are allowed.

3. You switched to CLM to test. How do you get back to FullLanguage?

    ??? question "Answer"
        Start a new PowerShell window. You can't switch back from inside a CLM session.

4. A needed script is blocked by CLM and can't be rewritten with cmdlets. What's the right fix?

    ??? question "Answer"
        Get it reviewed and signed so the application control policy trusts it and it runs in FullLanguage.
