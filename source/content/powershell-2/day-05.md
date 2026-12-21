# Day 5: Errors, part 1

**Goal:** tell the two kinds of error apart, read every part of an error message, and control what a command does when it fails.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### Two kinds of error

PowerShell has two kinds of error, and almost every "why didn't my catch work?" question comes down to which one you got.

- A **non-terminating** error is reported, and the command **carries on** with the next item. `Get-Item C:\Lab, C:\Nope, C:\Windows` shows an error for `C:\Nope` and still returns the other two. Most cmdlet errors are this kind: one bad server shouldn't stop the other forty.
- A **terminating** error **stops** the command (and, unless something catches it, the script). Syntax errors, `throw`, and some failures that leave the command unable to continue are this kind.

### Reading an error

A Windows PowerShell 5.1 error has more parts than people read:

```text
Get-Item : Cannot find path 'C:\Nope' because it does not exist.
At line:1 char:1
+ Get-Item C:\Nope
+ ~~~~~~~~~~~~~~~~
    + CategoryInfo          : ObjectNotFound: (C:\Nope:String) [Get-Item], ItemNotFoundException
    + FullyQualifiedErrorId : PathNotFound,Microsoft.PowerShell.Commands.GetItemCommand
```

| Part | What it tells you |
| --- | --- |
| `Get-Item :` | which command failed |
| the message | what went wrong, in words |
| `At line:1 char:1` and the `~~~~` | where: the line and the exact piece of it |
| `CategoryInfo` | the kind of problem (`ObjectNotFound`), the thing it was working on (`C:\Nope`), and the type of error |
| `FullyQualifiedErrorId` | a stable ID for this exact error, good for searching |

Read the message first, then the line, then `CategoryInfo`. Nine times out of ten, the answer is in the first two.

### -ErrorAction: choose what happens

Every cmdlet (and every advanced function, from Day 3) takes `-ErrorAction`:

| Value | What happens with a non-terminating error |
| --- | --- |
| `Continue` | show it and carry on (the default) |
| `SilentlyContinue` | don't show it, carry on, but still record it in `$Error` |
| `Stop` | turn it into a terminating error, so it stops and can be caught (Day 6) |
| `Ignore` | don't show it and don't record it |
| `Inquire` | ask what to do |

`-ErrorAction Stop` is the important one. Day 6 shows how to catch errors with `try` and `catch`, and `catch` only sees terminating errors. So the pattern you'll write every day is:

```powershell
Get-Item -Path C:\Nope -ErrorAction Stop
```

`-EA` is the short spelling. `$ErrorActionPreference = 'Stop'` sets it for every command in the current scope.

!!! warning "Security"
    `-ErrorAction SilentlyContinue` hides problems. Use it when you expect a failure and check for it some other way (like testing whether the result is empty). Never sprinkle it on to make red text go away: the error is still happening, you just stopped looking.

### $Error: the list of what went wrong

Every error is added to the front of `$Error`, newest first. `$Error[0]` is the latest:

```powershell
$Error[0]                              # the last error
$Error[0].Exception.Message            # just its message
$Error[0].CategoryInfo                 # the category line
$Error[0] | Format-List * -Force       # every part
$Error.Count
```

`$Error` keeps up to 256 errors per window. `$Error.Clear()` empties it.

### $?: did the last command succeed?

`$?` is `True` if the last command finished without errors and `False` if it reported any:

```powershell
Get-Item C:\Nope -ErrorAction SilentlyContinue
$?        # False
```

It's a quick check right after one command. Check it straight away, because the very next command replaces it.

### -ErrorVariable: keep the errors from one command

`-ErrorVariable` saves a command's errors in a variable of your choice (named without the `$`):

```powershell
Get-Item C:\Lab, C:\Nope, C:\Missing -ErrorAction SilentlyContinue -ErrorVariable problems
$problems.Count
```

That's how the Month 1 capstone kept the list of servers that didn't answer.

!!! tip "Same command, different spelling"
    `-ErrorAction SilentlyContinue`, `-ErrorAction 0` and `-EA 0` are the same. The number form is common in older scripts and one-liners; write the word.

## Try it

```powershell
Get-Item -Path C:\Lab, C:\Nope, C:\Windows
```

One error, two results: that's a non-terminating error.

```powershell
Get-Item -Path C:\Nope -ErrorAction SilentlyContinue
$?
$Error[0].Exception.Message
$Error[0].CategoryInfo.Category
$Error[0].FullyQualifiedErrorId
```

```powershell
Get-Item -Path C:\Lab, C:\Nope, C:\Missing -ErrorAction SilentlyContinue -ErrorVariable problems
$problems.Count
$problems | ForEach-Object { $_.Exception.Message }
```

```powershell
"before"
Get-Item -Path C:\Nope -ErrorAction Stop
"after"
```

In a script, `-ErrorAction Stop` ends the script at that line. In the console, each line runs on its own, so "after" still shows.

## Example script

```powershell
<#
    Day 5 example: check a list of paths and report which are missing,
    without letting the red text hide the results.

    Uses -ErrorAction SilentlyContinue on purpose, together with
    -ErrorVariable, so every failure is still counted and named.
#>

$paths = 'C:\Lab\Logs', 'C:\Lab\Reports', 'C:\Lab\NotThere', 'C:\Lab\Scripts', 'D:\Data'

# Errors are expected here, so hide them on screen and collect them instead.
$found = Get-Item -Path $paths -ErrorAction SilentlyContinue -ErrorVariable missing

"Found $(@($found).Count) of $($paths.Count) paths:"
$found | Select-Object -Property FullName, LastWriteTime

if ($missing) {
    ''
    "Missing $($missing.Count):"
    foreach ($err in $missing) {
        # TargetObject is the thing the command was working on.
        '  ' + $err.TargetObject + '  (' + $err.CategoryInfo.Category + ')'
    }
}
```

!!! note "More than one way"
    Two genuinely different ways to cope with something that may not be there:

    - **Check first**: `if (Test-Path $path) { Get-Item $path }`. Clear, and no error at all.
    - **Try it and handle the error**: `-ErrorAction SilentlyContinue -ErrorVariable`, or `try`/`catch` (Day 6). Better across a network, where the thing can vanish between the check and the use.

!!! info "Automate it"
    A script that runs unattended has nobody to read red text. Collect errors with `-ErrorVariable` and put them in the report or the log, so "3 servers failed" shows up where someone will see it.

## Lab

1. Run `Get-Item -Path C:\Lab, C:\Nope, C:\Windows`. How many results came back, and how many errors?
2. Make `Get-Item C:\Nope` fail on purpose, then read every part of it with `$Error[0] | Format-List * -Force`. Find the command, the message, the category and the error ID.
3. Run the same command with each `-ErrorAction` value: `Continue`, `SilentlyContinue`, `Stop` and `Ignore`. After each one, check `$Error.Count`. Which one didn't add to it?
4. Check `$?` straight after a failing command, then again after `Get-Date`. Why did it change?
5. Run the example script (`C:\Lab\Scripts\day-05-Test-PathList.ps1`). Add another missing path to the list and run it again.
6. On your lab VM: find the place in your capstone where one bad server would stop the whole run. Which `-ErrorAction` does it use?

## Check yourself

1. What's the difference between a terminating and a non-terminating error?

    ??? question "Answer"
        A non-terminating error is reported and the command carries on with the next item. A terminating error stops the command, and the script too unless it's caught.

2. What does `-ErrorAction Stop` do, and why will you use it so often?

    ??? question "Answer"
        It turns a non-terminating error into a terminating one. `catch` only sees terminating errors, so you need it to handle errors with `try` and `catch`.

3. Where is the most recent error kept?

    ??? question "Answer"
        In `$Error[0]`. `$Error` is a list, newest first.

4. Why is `-ErrorAction SilentlyContinue` on its own risky?

    ??? question "Answer"
        It hides failures. Unless you check the result or collect the errors with `-ErrorVariable`, the script carries on as if nothing went wrong.
