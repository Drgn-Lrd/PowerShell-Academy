# Session 8: AI and the shell

**Goal:** use the suggestions built into PowerShell 7's command line, know what AI assistants in the terminal and editor can do, and check AI-written code before it runs.

**Time:** about 40 minutes, including the exercise.

## Read

### Suggestions while you type

Tab completion finishes the word you're on. **Predictive IntelliSense** goes further: as you type, PSReadLine (the module that runs the PowerShell command line) suggests a whole command, shown in grey after the cursor or as a list under it.

- **Where suggestions come from:** your **history** (commands you've run before), and in PowerShell 7.2 and later, **plug-ins** that suggest from other sources, like the CompletionPredictor module, which suggests from tab completion.
- **Accepting:** press **Right arrow** to take the whole suggestion, or **Ctrl+Right arrow** to take one word.
- **Two views:** inline (one grey suggestion) or a list of several. **F2** switches between them.

```{.powershell .no-try}
Set-PSReadLineOption -PredictionSource HistoryAndPlugin
Set-PSReadLineOption -PredictionViewStyle ListView
Get-PSReadLineOption | Select-Object -Property PredictionSource, PredictionViewStyle
```

Put the `Set-PSReadLineOption` lines in your PowerShell 7 profile to keep them. Windows Server 2022's Windows PowerShell 5.1 ships an older PSReadLine without predictions; a newer PSReadLine can be installed there too, with history suggestions only.

A history suggestion is only a replay of something you typed before, on whatever server you were on then. **Read it before you press Enter**, above all for anything that restarts, removes or changes: a suggestion that worked on LAB-WEB01 last week runs just as happily against the wrong server today.

### Assistants in the terminal and the editor

Beyond history, AI assistants now sit right where you work:

- **In the editor:** assistants in VS Code (GitHub Copilot is one) suggest code as you type, explain a selection, and draft functions from a comment.
- **In the terminal:** some tools put a chat beside the shell, and can suggest a command, explain an error, or insert a command for you to run. Microsoft has one called AI Shell.

They can save real time, and they bring the same risks as any assistant (AI course, Sessions 1 and 2): they can't see your servers, they make up parameters and modules, and anything you send them leaves your machine. Use only the tools your organization approves, configured the way it requires, and never paste or open sensitive files where an assistant can read them.

### Check before you run

AI-written code is a draft you own. Before it runs anywhere, even in the lab:

1. **Read every line** and say what it does. If you can't, look it up with `Get-Help` and the commands appendix before running it.
2. **Check every command and parameter exists:** `Get-Command -Name <command>` and `Get-Help <command> -Parameter <name>`. Made-up cmdlets and parameters are the most common AI mistake.
3. **Look for anything that changes things:** `Remove-`, `Set-`, `Stop-`, `Restart-`, `Format-Volume`, registry writes, anything with `-Force`. Those need `-WhatIf` support and a reason to be there.
4. **Look for anything that reaches out:** downloads, `Invoke-Expression`, web requests, new remoting endpoints, credentials.
5. **Run it in the lab first,** with `-WhatIf` where it applies, on one test server before many.

!!! example "Three ways"
    Finding the command you need:

    - **From what you know:** tab completion, `Get-Command -Noun Service`, `Get-Help -Name *service*`, and `Show-Command`.
    - **From your own history:** predictive IntelliSense suggests what you've run before, and `Get-History` and Ctrl+R search it.
    - **From an approved assistant:** describe the job and get a suggestion, which you then check with `Get-Command` and `Get-Help` before running it.

!!! success "Name it"
    An assistant or a history suggestion never knows which servers a change is meant for. You supply the exact server names, from your own list, every time. A suggested command with a server name in it is a server name you have to check.

!!! warning "Security"
    Don't let any tool run commands on its own on servers you manage. Turn off any setting that executes suggestions without your say-so, keep assistants away from files with secrets, and remember that your PSReadLine history file (`(Get-PSReadLineOption).HistorySavePath`) keeps everything you type, so a password typed at the prompt is saved there in plain text.

## Try it

A quick, mechanical part of checking a script: list every command it calls, and check each one exists. This takes the commands from a lab script, adds one an assistant might have made up, and checks them all:

```powershell
$commands = Select-String -Path C:\Lab\Scripts\Send-NightlyReport.ps1 -Pattern '\b[A-Z][A-Za-z]+-[A-Z][A-Za-z]+\b' -AllMatches -CaseSensitive |
    ForEach-Object { $_.Matches.Value } | Sort-Object -Unique
$commands += 'Invoke-SecureCopy'
foreach ($name in $commands) {
    $found = Get-Command -Name $name -ErrorAction SilentlyContinue
    [pscustomobject]@{
        Command = $name
        Exists  = [bool]$found
        Type    = if ($found) { $found.CommandType } else { 'not found: made up?' }
    }
}
```

`Invoke-SecureCopy` doesn't exist, which is exactly what a made-up command looks like. Existing isn't the same as safe, though: read the script itself and you'll see it uses real commands to do something bad, writing a password into the verbose output:

```powershell
Get-Content -Path C:\Lab\Scripts\Send-NightlyReport.ps1
```

On your lab machine, `Get-Help Invoke-Command -Parameter Credential` checks a parameter the same way.

## Exercise

On your lab VM, in PowerShell 7:

1. Turn on predictive IntelliSense with `HistoryAndPlugin` and `ListView`. Run a few commands, then start typing one again and use F2, Right arrow and Ctrl+Right arrow.
2. Add the settings to your PowerShell 7 profile, open a new window and check they stuck.
3. Find your history file with `(Get-PSReadLineOption).HistorySavePath`. Open it and check nothing sensitive is in it. If something is, remove that line and change the secret.
4. If your organization approves an assistant: ask it to explain a script you didn't write (sanitized), then check its explanation line by line against the script and `Get-Help`.
5. Turn the Try it check into a function, `Test-ScriptCommand -Path`, and run it on three of your own scripts. Add a check that flags `Invoke-Expression`, `-Force` and `Remove-`.

## Check yourself

1. Where does predictive IntelliSense get its suggestions?

    ??? question "Answer"
        From your command history, and in PowerShell 7.2 and later from plug-ins such as CompletionPredictor.

2. Which key switches between the inline and list views?

    ??? question "Answer"
        F2.

3. Why read a history suggestion before pressing Enter?

    ??? question "Answer"
        It replays something you ran before, possibly against a different server or with different effects. It knows nothing about what you mean to do now.

4. What's the most common mistake in AI-written PowerShell, and how do you catch it?

    ??? question "Answer"
        Made-up commands and parameters. Check each with Get-Command and Get-Help before running anything.

5. Why does a password typed at the prompt matter even after you close the window?

    ??? question "Answer"
        PSReadLine saves your history to a file, in plain text, so the password stays there until you remove it.
