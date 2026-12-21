# Day 3: Advanced functions

**Goal:** give your functions the same safety features as cmdlets: `-Verbose`, `-WhatIf`, `-Confirm` and `-ErrorAction`, with two lines of code.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### One line turns a function into a cmdlet-like command

Put `[CmdletBinding()]` above the `param()` block:

```powershell
function Get-OldLog {
    [CmdletBinding()]
    param(
        [string]$Path = 'C:\Lab\Logs',
        [int]$Days = 30
    )
    Write-Verbose "Looking in $Path for logs older than $Days days"
    Get-ChildItem -Path $Path -Filter *.log |
        Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$Days) }
}
```

That makes it an **advanced function**. For free, it now accepts the **common parameters** every cmdlet has: `-Verbose`, `-Debug`, `-ErrorAction`, `-ErrorVariable`, `-WarningAction` and a few more. It also refuses parameters it doesn't know, so a typo like `-Day 7` fails instead of being silently ignored.

### Write-Verbose: messages people can switch on

`Write-Verbose` writes a message that only shows when the caller adds `-Verbose`:

```powershell
Get-OldLog              # just the results
Get-OldLog -Verbose     # results, plus "VERBOSE: Looking in C:\Lab\Logs ..."
```

Use it for the "what am I doing now" messages you'd otherwise delete before sharing the script: which server, which file, how many found. They cost nothing when they're off, and they're the first thing you'll want when something goes wrong.

Verbose messages don't go into the output, so they never end up in a CSV by mistake.

### SupportsShouldProcess: -WhatIf and -Confirm

For a function that **changes** something, ask for more:

```powershell
function Remove-OldLog {
    [CmdletBinding(SupportsShouldProcess)]
    param(
        [string]$Path = 'C:\Lab\Logs',
        [ValidateRange(7, 365)]
        [int]$Days = 30
    )
    $old = Get-ChildItem -Path $Path -Filter *.log |
        Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$Days) }

    foreach ($file in $old) {
        if ($PSCmdlet.ShouldProcess($file.FullName, 'Delete log file')) {
            Remove-Item -Path $file.FullName
        }
    }
}
```

`SupportsShouldProcess` adds `-WhatIf` and `-Confirm` to your function. `$PSCmdlet.ShouldProcess(target, action)` is the gate around each change:

- With **`-WhatIf`**, it prints `What if: Performing the operation "Delete log file" on target "C:\Lab\Logs\old1.log".` and returns `$false`, so nothing is deleted.
- With **`-Confirm`**, it asks before each one.
- With neither, it returns `$true` and the change happens.

A bonus: cmdlets inside your function inherit `-WhatIf`. Even without the `if`, `Remove-Item` would have stayed in preview mode. Use the `if` anyway, so your own code (like writing a log line that says "deleted") is skipped too.

!!! warning "Security"
    Every function that changes, deletes, restarts or sends anything should support `-WhatIf`. It turns "I think this will delete five files" into "it says it will delete these five files", and it's the habit that catches the wrong path before it costs a server.

### What $PSCmdlet is

`$PSCmdlet` is a variable PowerShell creates inside every advanced function. It describes the current call: `ShouldProcess()` is the method you'll use most, and `$PSCmdlet.ParameterSetName` (Month 3) tells you which set of parameters was used.

### Reading other people's advanced functions

You'll see these forms. They all mean the same:

```powershell
[CmdletBinding(SupportsShouldProcess)]
[CmdletBinding(SupportsShouldProcess = $true)]
[CmdletBinding(SupportsShouldProcess=$True, ConfirmImpact='Medium')]
```

`ConfirmImpact='High'` makes PowerShell ask for confirmation even without `-Confirm`. It's used for things like deleting a whole folder.

!!! tip "Same command, different spelling"
    `if ($PSCmdlet.ShouldProcess($file.FullName, 'Delete'))` and `if ($PSCmdlet.ShouldProcess($file.FullName))` both work. With one argument, the action shown in the What if message is the function's own name.

## Try it

```powershell
function Get-OldLog {
    [CmdletBinding()]
    param(
        [string]$Path = 'C:\Lab\Logs',
        [int]$Days = 30
    )
    Write-Verbose "Looking in $Path for logs older than $Days days"
    Get-ChildItem -Path $Path -Filter *.log |
        Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$Days) }
}
Get-OldLog
Get-OldLog -Verbose
Get-OldLog -Day 7
```

The last line fails on purpose: an advanced function refuses a parameter it doesn't know.

```powershell
function Remove-OldLog {
    [CmdletBinding(SupportsShouldProcess)]
    param(
        [string]$Path = 'C:\Lab\Logs',
        [ValidateRange(7, 365)]
        [int]$Days = 30
    )
    $old = Get-ChildItem -Path $Path -Filter *.log |
        Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$Days) }
    foreach ($file in $old) {
        if ($PSCmdlet.ShouldProcess($file.FullName, 'Delete log file')) {
            Remove-Item -Path $file.FullName
        }
    }
}
Remove-OldLog -WhatIf
Get-ChildItem C:\Lab\Logs
```

Nothing was deleted: `-WhatIf` only described it.

## Example script

```powershell
<#
    Day 3 example: a safe "change something" function.

    Set-LogRetention moves logs older than -Days into an archive folder.
    It supports -WhatIf and -Confirm, says what it's doing with -Verbose,
    and refuses risky values before it starts.
#>

function Set-LogRetention {
    [CmdletBinding(SupportsShouldProcess)]
    param(
        # Where the logs are now. Must exist.
        [ValidateScript({ Test-Path -Path $_ -PathType Container })]
        [string]$Path = 'C:\Lab\Logs',

        # Where old logs go. Made if it doesn't exist.
        [string]$ArchivePath = 'C:\Lab\Archive',

        # Never less than a week: a slip like 0 would move everything.
        [ValidateRange(7, 365)]
        [int]$Days = 30
    )

    $cutoff = (Get-Date).AddDays(-$Days)
    Write-Verbose "Cutoff is $cutoff"

    # Make the archive folder, but only if we're really going to use it.
    if (-not (Test-Path -Path $ArchivePath)) {
        if ($PSCmdlet.ShouldProcess($ArchivePath, 'Create archive folder')) {
            New-Item -Path $ArchivePath -ItemType Directory | Out-Null
        }
    }

    $old = Get-ChildItem -Path $Path -Filter *.log |
        Where-Object { $_.LastWriteTime -lt $cutoff }
    Write-Verbose "Found $(@($old).Count) logs older than $Days days"

    foreach ($file in $old) {
        if ($PSCmdlet.ShouldProcess($file.FullName, "Move to $ArchivePath")) {
            Move-Item -Path $file.FullName -Destination $ArchivePath
            Write-Verbose "Moved $($file.Name)"
        }
    }
}

# Always preview first.
Set-LogRetention -Verbose -WhatIf
```

!!! note "More than one way"
    Two ways to make a change previewable:

    - **`SupportsShouldProcess` and `$PSCmdlet.ShouldProcess()`**, as here. Standard: every PowerShell user already knows `-WhatIf`.
    - **A `[switch]$Apply` parameter** that defaults to preview, so the function only changes things when you add `-Apply`. Safer by default, but it's your own convention, so document it.

!!! info "Automate it"
    Scheduled clean-ups are where -WhatIf earns its keep: run the scheduled command with `-WhatIf -Verbose` by hand first, read the list, then schedule it without.

## Lab

1. Define `Get-OldLog` from **Try it**. Run it with and without `-Verbose`.
2. Run `Get-OldLog -Day 7`. Then remove `[CmdletBinding()]`, define it again and run the same line. What's different, and why is the first behavior safer?
3. Define `Remove-OldLog` and run it with `-WhatIf`. Check `C:\Lab\Logs`: are the files still there?
4. Run `Remove-OldLog -Days 3 -WhatIf`. Which rule stopped it?
5. Dot-source the example script (`. C:\Lab\Scripts\day-03-Set-LogRetention.ps1`, with the dot and a space) so `Set-LogRetention` stays defined. Read every What if line. Then run `Set-LogRetention -Verbose` without `-WhatIf` and check `C:\Lab\Archive`.
6. Add a `Write-Verbose` line to the `foreach` in `Remove-OldLog` that names each file. Run it with `-Verbose -WhatIf`.

## Check yourself

1. What does `[CmdletBinding()]` give a function?

    ??? question "Answer"
        The common parameters, like `-Verbose` and `-ErrorAction`, and strict parameter checking: unknown parameters cause an error instead of being ignored.

2. What does `$PSCmdlet.ShouldProcess()` return when the caller used `-WhatIf`?

    ??? question "Answer"
        `$false`, after printing a "What if:" line. So the code inside the `if` doesn't run.

3. Why use `Write-Verbose` instead of plain text for progress messages?

    ??? question "Answer"
        Plain text goes into the function's output and can end up in a variable or CSV. Verbose messages only show when asked for and never mix with the results.

4. Which functions need `SupportsShouldProcess`?

    ??? question "Answer"
        Any that change something: delete, move, restart, set, send. Read-only `Get-` functions don't need it.
