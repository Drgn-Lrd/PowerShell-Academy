# Session 7: Putting it together: a checked change

**Goal:** take one script from "works on my machine" to a reviewed, tested, analyzed change in version control, using everything in this course in one pass.

**Time:** about 60 minutes. This is the course's final exercise, so most of it is doing.

## Read

### The whole loop

Each session added one piece. Together they make a way of working where nothing reaches the main version of a script unless a machine and a person have both checked it:

1. **Branch** (Session 2): `git switch -c fix-remove-oldreport`.
2. **Fix** the script, with `-WhatIf` support and help.
3. **Analyze** (Session 5): `Invoke-ScriptAnalyzer` reports nothing at Error or Warning.
4. **Test** (Sessions 3 and 4): Pester tests for the function's logic, using mocks for anything that changes a system.
5. **Commit** (Session 1) with a message that says what and why, after `git diff --staged`.
6. **Pull request** (Session 2): description, the checks run automatically, a teammate reviews.
7. **Merge**, then deploy from that commit and run the server tests on the servers it touched.

It sounds like a lot for one small script. In practice steps 3 and 4 are one command each, run automatically on the pull request, and the whole loop takes minutes once it's habit. What you get back is a history of every change, who reviewed it and the evidence it worked.

### The script to fix

The lab's `C:\Lab\Extras\Remove-OldReport.ps1` is the starting point. Session 5's checks found a password that does nothing, three aliases, `Write-Host`, and a function that deletes files with no `-WhatIf`. A fixed version:

- full cmdlet names,
- `[CmdletBinding(SupportsShouldProcess)]`, so `-WhatIf` and `-Confirm` work and pass through to `Remove-Item`,
- typed, mandatory parameters with a sensible range for `-Days`,
- `Write-Verbose` instead of `Write-Host`,
- comment-based help with an example,
- and no password.

### Tests for it

A test for a function that deletes things mustn't delete things. Mock the commands that touch files:

```{.powershell .no-try}
BeforeAll { . $PSScriptRoot\Remove-OldReport.ps1 }

Describe 'Remove-OldReport' {
    BeforeEach {
        Mock Get-ChildItem {
            [pscustomobject]@{ FullName = 'C:\R\old.csv'; LastWriteTime = (Get-Date).AddDays(-90) }
            [pscustomobject]@{ FullName = 'C:\R\new.csv'; LastWriteTime = (Get-Date).AddDays(-1) }
        }
        Mock Remove-Item { }
    }
    It 'removes only files older than the cutoff' {
        Remove-OldReport -Path C:\R -Days 30
        Should -Invoke Remove-Item -Times 1
    }
    It 'removes nothing with -WhatIf' {
        Remove-OldReport -Path C:\R -Days 30 -WhatIf
        Should -Invoke Remove-Item -Times 0
    }
    It 'refuses 0 days' {
        { Remove-OldReport -Path C:\R -Days 0 } | Should -Throw
    }
}
```

The second test is the important one: it proves `-WhatIf` really stops the delete, so nobody has to find out the hard way.

### A pull request description

```text
Fix Remove-OldReport: add -WhatIf, remove unused password, use full names

What: the function now supports -WhatIf and -Confirm, takes typed
parameters (Days must be 1 to 3650), writes verbose output instead of
Write-Host, and has help. The unused password line is gone.

Why: the analyzer flagged it, and the old version could delete files
with no way to preview.

Tested: Pester tests (3 passed), Invoke-ScriptAnalyzer clean with the
team settings, and run with -WhatIf against C:\Lab\Logs on the lab VM.

Note: the removed line held a password. It has been changed.
```

That last line matters. A password that was ever in a script or its history is treated as known, whatever the script did with it.

!!! info "Automate it"
    A pipeline that runs the analyzer and the Pester tests on every pull request makes steps 3 and 4 happen without anyone remembering to do them. That's the natural next thing to set up once the team is using Git, and it's what most of the industry means by "CI": continuous integration.

!!! warning "Security"
    Review covers the tests and the settings file too: a change that quietly excludes a rule or deletes a failing test is a change to what "checked" means. And never merge your own pull request without a second person's review, however small the change.

## Try it

Here's the fixed function, run with `-WhatIf` against the lab's log folder. Nothing is deleted; it tells you what it would remove:

```powershell
function Remove-OldReport {
    <#
    .SYNOPSIS
    Removes report files older than a number of days.
    .EXAMPLE
    Remove-OldReport -Path C:\Lab\Logs -Days 30 -WhatIf
    #>
    [CmdletBinding(SupportsShouldProcess)]
    param(
        [Parameter(Mandatory)][string]$Path,
        [ValidateRange(1, 3650)][int]$Days = 30
    )
    $cutoff = (Get-Date).AddDays(-$Days)
    Get-ChildItem -Path $Path -File |
        Where-Object { $_.LastWriteTime -lt $cutoff } |
        Remove-Item
    Write-Verbose "Checked $Path for files older than $cutoff"
}
Remove-OldReport -Path C:\Lab\Logs -Days 30 -WhatIf
```

And the parameter check refuses a value that makes no sense, before anything runs. (The function is repeated so this box runs on its own.)

```powershell
function Remove-OldReport {
    <#
    .SYNOPSIS
    Removes report files older than a number of days.
    .EXAMPLE
    Remove-OldReport -Path C:\Lab\Logs -Days 30 -WhatIf
    #>
    [CmdletBinding(SupportsShouldProcess)]
    param(
        [Parameter(Mandatory)][string]$Path,
        [ValidateRange(1, 3650)][int]$Days = 30
    )
    $cutoff = (Get-Date).AddDays(-$Days)
    Get-ChildItem -Path $Path -File |
        Where-Object { $_.LastWriteTime -lt $cutoff } |
        Remove-Item
    Write-Verbose "Checked $Path for files older than $cutoff"
}
try { Remove-OldReport -Path C:\Lab\Logs -Days 0 -WhatIf } catch { "Refused: $($_.Exception.Message)" }
```

## Exercise

On your lab VM, with Git, Pester 5 and PSScriptAnalyzer from Sessions 1 to 5:

1. Put `Remove-OldReport.ps1` (the original, from the practice console) in a repository and commit it.
2. Make a branch and fix the script until `Invoke-ScriptAnalyzer` reports nothing at Error or Warning with your team settings file.
3. Write `Remove-OldReport.Tests.ps1` with the three tests in the reading, plus one of your own. All must pass.
4. Run the fixed function with `-WhatIf` and `-Verbose` against a lab folder.
5. Commit with a clear message, push the branch and open a pull request with a description like the one in the reading.
6. Review it against the checklist in Session 2, merge it, and check `git log --oneline` tells the story.
7. Write down which step caught something you'd have missed by eye.

## Check yourself

1. List the steps of the loop in order.

    ??? question "Answer"
        Branch, fix, analyze, test, commit, pull request with review, merge and deploy, then run the server tests.

2. Why mock `Remove-Item` in the tests for `Remove-OldReport`?

    ??? question "Answer"
        So running the tests can never delete real files, and so the test can count whether Remove-Item was called.

3. Which test proves `-WhatIf` really works?

    ??? question "Answer"
        The one that runs the function with -WhatIf and checks Remove-Item was invoked 0 times.

4. A pull request removes a line that held a password. What else has to happen?

    ??? question "Answer"
        Change the password. It's in the history and has to be treated as known.

5. What's CI?

    ??? question "Answer"
        Continuous integration: automated checks, like the analyzer and Pester tests, that run on every change before it's merged.
