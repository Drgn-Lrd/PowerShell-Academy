# Session 5: PSScriptAnalyzer: automatic script review

**Goal:** check scripts automatically for common mistakes and unsafe habits with PSScriptAnalyzer, fix what it finds, and agree a team settings file so every script is checked the same way.

**Time:** about 40 minutes, including the exercise.

## Read

### A reviewer that never gets tired

Some review comments come up again and again: "use the full cmdlet name, not the alias", "this function deletes things but has no `-WhatIf`", "there's a password in here", "this variable is never used". A person shouldn't have to spot those every time.

**PSScriptAnalyzer** is a free module from Microsoft that reads a script, without running it, and reports anything that breaks its rules. VS Code's PowerShell extension uses it to put the squiggly lines under problems as you type (PowerShell 7 course, Session 4).

### Running it

Install it from your approved repository, then point it at a file or folder:

```{.powershell .no-try}
Install-PSResource -Name PSScriptAnalyzer
Invoke-ScriptAnalyzer -Path C:\Lab\Extras\Remove-OldReport.ps1
Invoke-ScriptAnalyzer -Path C:\Lab\TeamScripts -Recurse | Sort-Object -Property Severity, ScriptName
```

Each result has a **rule name**, a **severity** (Error, Warning or Information), the file and line, and a message. For the lab's `Remove-OldReport.ps1`, you'd see results like these:

| Rule | Severity | What it means |
| --- | --- | --- |
| PSAvoidUsingCmdletAliases | Warning | `gci`, `?` and `rm` are aliases. Fine at the prompt, unclear in a script. |
| PSUseShouldProcessForStateChangingFunctions | Warning | A `Remove-` function should support `-WhatIf` and `-Confirm`. |
| PSUseDeclaredVarsMoreThanAssignments | Warning | `$password` is set and never used. |
| PSAvoidUsingWriteHost | Warning | `Write-Host` output can't be captured or redirected. Use `Write-Output`, `Write-Verbose` or `Write-Information`. |

### Rules worth knowing

`Get-ScriptAnalyzerRule` lists them all. The ones that matter most for admin scripts:

- **PSAvoidUsingPlainTextForPassword** and **PSAvoidUsingConvertToSecureStringWithPlainText:** passwords as plain strings.
- **PSUseShouldProcessForStateChangingFunctions:** changes without `-WhatIf`.
- **PSAvoidUsingInvokeExpression:** running a string as code, a common way to get injected.
- **PSAvoidUsingCmdletAliases** and **PSAvoidUsingPositionalParameters:** scripts other people can read.
- **PSUseApprovedVerbs:** function names that follow `Get-Verb`.
- **PSAvoidGlobalVars** and **PSAvoidUsingEmptyCatchBlock:** habits that hide bugs.

### A team settings file

Not every rule suits every team. Agree which ones apply in a settings file, `PSScriptAnalyzerSettings.psd1`, kept with the scripts:

```{.powershell .no-try}
@{
    Severity     = @('Error', 'Warning')
    ExcludeRules = @('PSAvoidUsingWriteHost')     # allowed in our interactive menu scripts
}
```

```{.powershell .no-try}
Invoke-ScriptAnalyzer -Path C:\Lab\TeamScripts -Recurse -Settings .\PSScriptAnalyzerSettings.psd1
```

VS Code picks the same file up automatically when it's in the folder you open. Every exclusion should have a reason next to it; "it was annoying" isn't one.

### Formatting too

`Invoke-Formatter` tidies indentation and spacing in a script's text, so every script looks the same and diffs show real changes instead of whitespace:

```{.powershell .no-try}
$text = Get-Content -Path .\Remove-OldReport.ps1 -Raw
Invoke-Formatter -ScriptDefinition $text | Set-Content -Path .\Remove-OldReport.ps1
```

!!! info "Automate it"
    Run the analyzer on every pull request (Session 2), with the team settings file, and fail the check on any Error or Warning. Combined with Pester tests, a change can't reach main until a machine has checked the boring things and a person has checked the rest.

!!! warning "Security"
    The analyzer catches the common patterns, not every problem: a clean result doesn't make a script safe. Still read every change. And never exclude the password or `Invoke-Expression` rules to make a warning go away: fix the script instead.

## Try it

The lab console doesn't have PSScriptAnalyzer, but three of its checks are easy to imitate, which shows how it works: read each line, look for known patterns, report the line number. Here they are, run against `Remove-OldReport.ps1`:

```powershell
Get-Content -Path C:\Lab\Extras\Remove-OldReport.ps1
$aliases = Get-Alias | Select-Object -ExpandProperty Name
$lines = Get-Content -Path C:\Lab\Extras\Remove-OldReport.ps1
$n = 0
$findings = foreach ($line in $lines) {
    $n++
    foreach ($word in ($line -split '[\s|{}()]+')) {
        if ($word -and $word -in $aliases) {
            [pscustomobject]@{ Line = $n; Rule = 'Alias in a script'; Text = $word }
        }
    }
    if ($line -match 'Write-Host') { [pscustomobject]@{ Line = $n; Rule = 'Write-Host'; Text = 'Write-Host' } }
    if ($line -match '(password|secret)\s*=\s*["'']') { [pscustomobject]@{ Line = $n; Rule = 'Password in the script'; Text = $Matches[0] } }
}
$findings
```

Five findings: a password in the script, three aliases and `Write-Host`. The real analyzer would add the missing `-WhatIf` support and the unused variable, because it understands the script's structure instead of just matching text. Session 7 fixes all of them.

## Exercise

On your lab VM:

1. Install PSScriptAnalyzer from your approved source and run `Get-ScriptAnalyzerRule | Measure-Object`.
2. Copy `Remove-OldReport.ps1` from the practice console (or type it out) and run `Invoke-ScriptAnalyzer` on it. Compare the results with the table in the reading.
3. Run it on the whole folder of course scripts with `-Recurse`. Which rule comes up most?
4. Write a team settings file. Exclude at most one rule, with a comment saying why.
5. Fix every finding in `Remove-OldReport.ps1` until the analyzer reports nothing, then run `Invoke-Formatter` on it.
6. Open the folder in VS Code and check the squiggly lines match what the command line reported.

## Check yourself

1. Does PSScriptAnalyzer run your script?

    ??? question "Answer"
        No. It reads the script's text and structure and reports rule breaks without running it.

2. What's wrong with aliases like `gci` and `?` in a script?

    ??? question "Answer"
        They're harder to read for the next person, and aliases can differ between machines and versions. Use full command names in scripts.

3. A function is named `Remove-OldReport`. Which rule expects it to support `-WhatIf`?

    ??? question "Answer"
        PSUseShouldProcessForStateChangingFunctions.

4. Where does the team agree which rules apply?

    ??? question "Answer"
        In a settings file, PSScriptAnalyzerSettings.psd1, kept with the scripts and used by the command line and VS Code alike.

5. The analyzer reports nothing. Is the script safe?

    ??? question "Answer"
        Not necessarily. It catches common patterns, not everything. A person still reviews every change.
