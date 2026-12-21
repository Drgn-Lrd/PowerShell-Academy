# Session 9: Planning the move

**Goal:** sort your team's scripts into move now, move later and stay on 5.1, with a reason for each, and move them without breaking anything that depends on them.

**Time:** about 45 minutes, including the exercise.

## Read

### You don't have to move everything

Windows PowerShell 5.1 stays in Windows and keeps working. Nobody has to move every script on a deadline. What makes sense is a plan: move the scripts that gain something from PowerShell 7, leave the ones that would only gain risk, and know which is which.

### Three piles

| Pile | What goes in it | Example |
| --- | --- | --- |
| **Move now** | Runs the same in 7 with no or tiny changes, and gains something (speed, `-Parallel`, newer modules) | A report that loops over many servers and could use `ForEach-Object -Parallel` |
| **Move later** | Needs changes first: removed commands, encoding, modules through the compatibility layer | A script built on `Get-WmiObject`, or one that writes files another program reads |
| **Stay on 5.1** | Depends on something 7 doesn't have, or isn't worth the risk of changing | A workflow, a script only the ISE runs, an old vendor module that won't load in 7 |

Every script gets a **reason** next to its pile. "Stay: uses a workflow, rewrite planned for Q3" is a decision; "stay" on its own is a shrug.

### What to look for

Session 2 covered the differences. When you sort scripts, these are the usual reasons a script can't move as it is:

- **Removed commands:** `Get-WmiObject` and the other WMI cmdlets (use the CIM cmdlets), `Add-PSSnapin`, workflows.
- **Removed parameters:** `-ComputerName` on `Get-Service`, `Restart-Service` and friends. Use `Invoke-Command` instead, which works in both.
- **Encoding:** `Out-File`, `Set-Content`, `Export-Csv` and the rest write UTF-8 without a BOM by default in 7. Find out what reads each file before you move the script that writes it.
- **Modules:** ones that load natively, ones that only load through the Windows compatibility layer (slower, objects come back serialized), and ones that won't load at all.
- **Obsolete commands:** `Send-MailMessage` still runs in 7 but warns that it's obsolete, because it can't guarantee a secure connection to the mail server.
- **The host:** anything using the ISE's `$psISE` object only works inside the ISE.

A script that passes all of those still needs testing in 7: this list catches the usual problems, not every problem.

### Moving one script safely

1. **Copy, don't edit in place.** Make the 7 version beside the 5.1 one, in version control if you have it.
2. **Fix what the scan found,** in ways that work in both versions where you can (`Invoke-Command`, `Get-CimInstance`, an explicit `-Encoding`).
3. **Add `#Requires -Version 7.4`** (or whichever version you've tested) to the top of a script that now needs 7, so it fails clearly if 5.1 runs it.
4. **Test in the lab** in PowerShell 7, with the same inputs, and compare the output with the 5.1 run: the same rows, the same files, the same encoding.
5. **Change what runs it.** A scheduled task runs `powershell.exe` until you change it to `pwsh.exe`. That change is what actually moves it, and it's the change that goes in the ticket.
6. **Keep the old version** until the new one has run cleanly for a while, so you can switch back by changing the task again.

!!! example "Three ways"
    Finding scripts that won't run in PowerShell 7 as they are:

    - **Read them:** open each script and check it against the list in the reading. Slow, and the most thorough.
    - **Search them:** `Select-String` with a pattern for each known problem, across every script at once (Try it).
    - **Run them:** run each script in PowerShell 7 in the lab and see what fails. Catches what a search can't, but only on the paths the test actually takes.

!!! info "Automate it"
    Keep the scan as a script with its rules in one list, and run it against the script folders regularly. A new script written with `Get-WmiObject` shows up the week it's written, not the week someone tries to move it.

!!! abstract "Ticket it"
    Moving a scheduled script to PowerShell 7 is a change: the script and its version, each server it runs on by name, the task's old and new program (`powershell.exe` to `pwsh.exe`), the test evidence, and how to switch back.

!!! warning "Security"
    PowerShell 7 has its own Group Policy settings for script block logging, module logging, transcription and execution policy. Before scheduled scripts move to 7 on a server, check those are set there too, or the move quietly turns off logging your security team relies on.

## Try it

The lab has a folder of the team's scheduled scripts in `C:\Lab\PS7\Scripts`. Scan them all for the usual problems. Each rule is a pattern and the reason it matters:

```powershell
$rules = @(
    [pscustomobject]@{ Pattern = 'Get-WmiObject';                   Issue = 'Removed in 7: use Get-CimInstance' }
    [pscustomobject]@{ Pattern = '^\s*workflow\s';                  Issue = 'Workflows removed in 7: rewrite with -Parallel or jobs' }
    [pscustomobject]@{ Pattern = '(Get|Start|Stop|Restart)-Service\b.*-ComputerName'; Issue = '-ComputerName removed from service cmdlets: use Invoke-Command' }
    [pscustomobject]@{ Pattern = 'Send-MailMessage';                Issue = 'Obsolete: still works but warns, and has no secure replacement built in' }
    [pscustomobject]@{ Pattern = 'Import-Module WebAdministration'; Issue = 'Loads through the compatibility layer: test it' }
    [pscustomobject]@{ Pattern = '(Out-File|Set-Content|Add-Content|Export-Csv)(?!.*-Encoding)'; Issue = 'Default encoding changes to UTF-8: check what reads the file' }
)
$findings = foreach ($rule in $rules) {
    Select-String -Path C:\Lab\PS7\Scripts\*.ps1 -Pattern $rule.Pattern |
        Select-Object -Property Filename, LineNumber, @{ n = 'Issue'; e = { $rule.Issue } }
}
$findings | Sort-Object -Property Filename, LineNumber | Format-Table -AutoSize

$all = Get-ChildItem -Path C:\Lab\PS7\Scripts -Filter *.ps1 | Select-Object -ExpandProperty Name
$flagged = $findings | Select-Object -ExpandProperty Filename -Unique
"No known problems found (still test it): " + (($all | Where-Object { $_ -notin $flagged }) -join ', ')
```

Six of the seven scripts have something to look at, and one has nothing the scan knows about. Open two of them to decide their piles:

```powershell
Get-Content -Path C:\Lab\PS7\Scripts\Start-NightlyChecks.ps1
Get-Content -Path C:\Lab\PS7\Scripts\Get-ServiceState.ps1
```

The workflow is a rewrite, so it stays on 5.1 until someone has time. `Get-ServiceState.ps1` needs one line changed to use `Invoke-Command`, which works in both versions, so it can move soon.

## Exercise

1. Copy the scan from Try it into your lab and add two rules of your own: `Add-PSSnapin`, and `$psISE`.
2. Run it against a copy of your team's script folder. Put every script into move now, move later or stay, with a one-line reason each. A CSV with `Script, Pile, Reason, Owner` is plenty.
3. Pick one "move later" script. Fix it so it runs in both versions, add `#Requires` only if it truly needs 7, and compare its output in 5.1 and 7, including the file encoding.
4. On a lab server, change one scheduled task from `powershell.exe` to `pwsh.exe`, let it run, check its output, then switch it back to prove you can.
5. Check that PowerShell 7's logging policies are set on that server. Write down which are and which aren't.
6. Write the ticket for the move in step 4, with everything in the Ticket it box.

## Check yourself

1. What are the three piles, and what does each script need besides a pile?

    ??? question "Answer"
        Move now, move later and stay on 5.1. Each needs a reason, so the decision can be checked and revisited.

2. A scheduled task runs `powershell.exe -File C:\Scripts\report.ps1`. You've fixed the script for PowerShell 7. Which PowerShell runs it tonight?

    ??? question "Answer"
        Still Windows PowerShell 5.1. Moving it means changing the task to run pwsh.exe.

3. How do you fix `Get-Service -ComputerName` so it works in both versions?

    ??? question "Answer"
        Use Invoke-Command -ComputerName with Get-Service inside the script block.

4. Why check what reads a file before moving the script that writes it?

    ??? question "Answer"
        PowerShell 7 writes UTF-8 without a BOM by default, which some programs read differently from what 5.1 wrote.

5. What can quietly stop when scheduled scripts move to PowerShell 7?

    ??? question "Answer"
        Script block logging, module logging and transcription, if PowerShell 7's own policies aren't set on that server.
