# Day 5: Reading command syntax

**Goal:** read a command's syntax block and know what it will do before you press Enter.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

Run `Get-Help Stop-Service` and look at the **SYNTAX** section. You'll see something like this (shortened):

```text
Stop-Service [-InputObject] <ServiceController[]> [-Force] [-NoWait] [-PassThru] [-Confirm] [-WhatIf] [<CommonParameters>]

Stop-Service [-Name] <String[]> [-Force] [-NoWait] [-PassThru] [-Confirm] [-WhatIf] [<CommonParameters>]
```

### How to read it

| You see | It means |
| --- | --- |
| Two or more blocks | **Parameter sets.** Different ways to use the command. You pick one block. |
| `-Name <String[]>` | A parameter that takes a value. `<String>` is the type; `[]` means you can give more than one, separated by commas. |
| `[-Name] <String[]>` | The parameter **name** is optional. You can type `Stop-Service Spooler` instead of `Stop-Service -Name Spooler`. This is a **positional** parameter. |
| `[-Name <String[]>]` | The whole thing is in brackets, so the parameter is optional. |
| `-Name <String[]>` with no brackets at all | The parameter is **mandatory**. PowerShell will ask for it if you leave it out. |
| `[-Force]` | A **switch**. No value; it's either on (typed) or off (not typed). |

!!! tip
    In scripts, always type parameter names, even when they're positional. `Stop-Service -Name Spooler` is clearer than `Stop-Service Spooler`.

### Common parameters

`[<CommonParameters>]` means the command also accepts a standard set that works everywhere, including:

- `-Verbose`: show extra detail about what it's doing.
- `-ErrorAction`: what to do when something goes wrong (Month 2).

### Your two safety nets

Commands that change things usually support two more:

- **`-WhatIf`**: describe what *would* happen, and do nothing.
- **`-Confirm`**: ask "Are you sure?" before each change.

```powershell
Stop-Service -Name Spooler -WhatIf
# What if: Performing the operation "Stop-Service" on target "Print Spooler (Spooler)".
```

Make `-WhatIf` a habit. Run it first, read the output, then run the real command.

!!! warning "Security"
    `-WhatIf` is only as good as the command's support for it. Old programs like `robocopy.exe` don't understand it at all. Robocopy has its own preview switch, `/L`, which lists what it would copy without copying.

## Try it

```powershell
Get-Help Get-ChildItem          # how many parameter sets?
Get-Help Remove-Item -Parameter Recurse

# Safe previews
Stop-Service -Name Spooler -WhatIf
Remove-Item -Path 'C:\Lab\Logs\*' -WhatIf
New-Item -Path 'C:\Lab\test.txt' -ItemType File -WhatIf
```

## Example script

```powershell
<#
    Day 5 example: delete old log files, safely.

    By default this only SHOWS what it would delete (using -WhatIf).
    To really delete, change $previewOnly to $false.
#>

# The folder to clean, and how old (in days) a file must be to go.
$logFolder   = 'C:\Lab\Logs'
$olderThan   = 30

# Safety switch. $true = preview only. $false = really delete.
$previewOnly = $true

# Work out the cutoff date: today minus 30 days.
$cutoff = (Get-Date).AddDays(-$olderThan)

# Find .log files in the folder whose last change was before the cutoff.
#   -Path    where to look
#   -Filter  only names ending in .log
#   -File    files only, not folders
$oldFiles = Get-ChildItem -Path $logFolder -Filter '*.log' -File |
    Where-Object { $_.LastWriteTime -lt $cutoff }

Write-Output "Found $($oldFiles.Count) log files older than $olderThan days in $logFolder."

# Pass the files to Remove-Item.
# -WhatIf:$previewOnly turns the preview on or off from one variable.
$oldFiles | Remove-Item -WhatIf:$previewOnly
```

!!! info "Automate it"
    Cleaning old logs by hand means sorting by date in File Explorer and selecting files with the mouse, one folder, one server at a time. This script does the same job the same way every time, and it previews first.

## Lab

1. Run `Get-Help Get-Service` and count the parameter sets. Which parameter makes each one different?
2. For each command below, predict in writing what it will do. Then run it with `-WhatIf` and compare.
    ```powershell
    Stop-Service -Name Spooler, W32Time
    Remove-Item -Path 'C:\Lab\Logs' -Recurse
    Restart-Computer
    ```
3. Make some fake old logs and try the example script:
    ```powershell
    1..5 | ForEach-Object {
        $file = New-Item -Path "C:\Lab\Logs\old$_.log" -ItemType File -Force
        $file.LastWriteTime = (Get-Date).AddDays(-45)    # pretend it's 45 days old
    }
    New-Item -Path 'C:\Lab\Logs\new.log' -ItemType File -Force
    ```
    Run the script with `$previewOnly = $true`. Check that only the five old files are listed. Then set it to `$false`, run it again, and confirm `new.log` is still there.

## Check yourself

1. In `[-Name] <String[]>`, what do the brackets around `-Name` mean, and what does `[]` after String mean?

    ??? question "Answer"
        The parameter name is optional (it's positional), and you can pass more than one value.

2. What's the difference between `-WhatIf` and `-Confirm`?

    ??? question "Answer"
        `-WhatIf` describes the change and does nothing. `-Confirm` asks before each change and does it if you say yes.

3. Does `-WhatIf` work on `robocopy.exe`?

    ??? question "Answer"
        No. It's an old-style program, not a cmdlet. Use robocopy's own `/L` switch to preview.
