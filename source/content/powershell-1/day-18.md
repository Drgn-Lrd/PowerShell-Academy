# Day 18: Reading someone else's script

**Goal:** read an unfamiliar script and say exactly what it would change before you ever run it.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

Sooner or later someone hands you a script, or you find one on a share, and says "just run this". Before you do, read it. You're the one responsible for what it does on your servers.

### A five-step read

1. **Read the help block and comments.** What does the author *say* it does? (Then check that it really does that.)
2. **Find the inputs.** Look for a `param()` block, variables set at the top, files it reads (`Get-Content`, `Import-Csv`), and server lists.
3. **Find every change.** Search for verbs that change things: `Set-`, `Remove-`, `Stop-`, `Restart-`, `New-`, `Copy-`, `Move-`, `Rename-`, `Clear-`, `Disable-`, plus programs like `robocopy`, `net`, `sc.exe` and `reg`. These are the lines that matter.
4. **Find the safety checks.** Does it use `-WhatIf`, ask for confirmation, check paths with `Test-Path`, or stop on errors? Or does it just charge ahead?
5. **Find the outputs.** What does it write, log or report, and where?

You can do step 3 with PowerShell itself:

```powershell
Select-String -Path .\SomeScript.ps1 -Pattern '\b(Set|Remove|Stop|Restart|New|Copy|Move|Rename|Clear|Disable)-'
```

`Select-String` searches files for text, like `findstr` or `grep`, and shows the line numbers.

!!! warning "Security"
    Be extra careful with scripts that download things (`Invoke-WebRequest`, `Invoke-RestMethod`, `Start-BitsTransfer`), run text as code (`Invoke-Expression` or `iex`), or contain long blocks of scrambled-looking text (often encoded commands). If you can't explain a line, don't run it. Ask.

### Recognizing other styles

The hardest part of reading other people's scripts is that everyone writes differently. These pairs do the same job. Most are the same command spelled differently (aliases, positional parameters, `$PSItem`). A few, like `.Where()` and the `-f` operator, are genuinely different ways to get the same result. You don't have to write any of them, but you need to recognize them:

| You might see | It means the same as |
| --- | --- |
| `gci`, `ls`, `dir` | `Get-ChildItem` |
| `?` | `Where-Object` |
| `%` | `ForEach-Object` |
| `select`, `sort`, `ft`, `fl` | `Select-Object`, `Sort-Object`, `Format-Table`, `Format-List` |
| `Get-Service Spooler` | `Get-Service -Name Spooler` (positional parameter) |
| `$PSItem` | `$_` |
| `Where-Object Status -eq 'Running'` | `Where-Object { $_.Status -eq 'Running' }` |
| `(Get-Service).Where({ $_.Status -eq 'Running' })` | `Get-Service \| Where-Object { $_.Status -eq 'Running' }` |
| `$list.ForEach({ $_ })` | `$list \| ForEach-Object { $_ }` |
| `!` | `-not` |
| `(Get-Service Spooler).Status` | `Get-Service Spooler \| Select-Object -ExpandProperty Status` |
| `"Name: $($svc.Name)"` | `'Name: {0}' -f $svc.Name` |
| `$x -match '^LAB-'` | `$x -like 'LAB-*'` (here, anyway: `-match` uses regular expressions and can do far more) |
| A value alone on a line | `Write-Output` that value |

When a line looks strange, try `Get-Alias` on any short word, and `Get-Help` on any command.

### Reading order isn't top to bottom

Scripts often define helper pieces first and do the real work at the bottom. Find where the action starts (usually after the settings and any function definitions), then follow it.

## Try it

```powershell
Select-String -Path C:\Lab\Scripts\*.ps1 -Pattern 'Remove-'
Select-String -Path C:\Lab\Scripts\Get-CertState.ps1 -Pattern 'foreach'
```

## Example script: a guided read

Here's a work-style script with heavy comments. Read it with the five steps in mind. The margin notes marked `>>` are a reviewer's notes, the kind you'll write in the lab.

```powershell
<#
.SYNOPSIS
    Clears old IIS log files on a list of web servers.
.DESCRIPTION
    For each server in the list, deletes IIS log files older than the
    retention period from the default IIS log folder, over the admin share.
    Runs in preview mode unless -Apply is used.
#>
# >> STEP 1: Says it deletes old IIS logs. Preview by default. Good sign.

param(
    # File with exact server names, one per line.
    [string]$ServerList = 'C:\Lab\servers.txt',

    # Keep this many days of logs.
    [int]$RetentionDays = 30,

    # Without this switch, nothing is deleted.
    [switch]$Apply
)
# >> STEP 2: Inputs are a server list file, a number of days, and a switch.
#    Note the default list path. On a real server, check what's in that file!

$cutoff  = (Get-Date).AddDays(-$RetentionDays)
$servers = Get-Content -Path $ServerList | Where-Object { $_.Trim() -ne '' }

foreach ($server in $servers) {
    $server = $server.Trim()

    # The default IIS log location, reached through the C$ admin share.
    $logPath = "\\$server\C$\inetpub\logs\LogFiles"

    # Skip servers where the folder can't be reached, and say so.
    if (-not (Test-Path -Path $logPath)) {
        Write-Warning "$server : can't reach $logPath, skipped"
        continue
    }
    # >> STEP 4: Checks the path first, warns and skips. Good.

    # Find .log files older than the cutoff, in every site's subfolder.
    $old = Get-ChildItem -Path $logPath -Filter '*.log' -File -Recurse |
        Where-Object { $_.LastWriteTime -lt $cutoff }

    $sizeMB = [math]::Round(($old | Measure-Object -Property Length -Sum).Sum / 1MB, 1)
    Write-Output "$server : $($old.Count) files, $sizeMB MB older than $RetentionDays days"

    # Delete only when -Apply was given; otherwise preview with -WhatIf.
    $old | Remove-Item -WhatIf:(-not $Apply)
    # >> STEP 3: THE change. Remove-Item on old .log files under inetpub\logs.
    # >> STEP 4: -WhatIf is on unless -Apply is used. Good.
}
# >> STEP 5: Output is one summary line per server. No log file is written.
#    Suggest: add a log so there's a record of exactly what was deleted.
```

**Reviewer's summary:** deletes `.log` files older than 30 days under `C:\inetpub\logs\LogFiles` on every server in `servers.txt`, through the admin share. Safe by default (preview unless `-Apply`). Skips unreachable servers with a warning. Missing: a log of deleted files, and a count of skipped servers at the end.

## Lab

Here's a short script with no comments. Save it as `C:\Lab\Scripts\Mystery.ps1`. **Don't run it.**

```powershell
param([string]$Path = 'C:\Lab\Source', [int]$Days = 7)
$t = (Get-Date).AddDays(-$Days)
$d = Join-Path $Path ('archive_' + (Get-Date -Format yyyyMMdd))
New-Item -Path $d -ItemType Directory -Force | Out-Null
Get-ChildItem -Path $Path -File | Where-Object LastWriteTime -lt $t | Move-Item -Destination $d
Get-ChildItem -Path $Path -Directory -Filter 'archive_*' | Where-Object CreationTime -lt (Get-Date).AddDays(-90) | Remove-Item -Recurse -Force
```

1. Use `Select-String` to list the lines that change things.
2. Answer in writing, one line each:
    - What are the inputs, and their defaults?
    - What does it move, from where, to where?
    - What does it delete, and how old does it have to be?
    - What safety checks does it have?
    - What does it report?
3. Rewrite it with comments on every line and a help block.
4. Add a `-WhatIf` preview to the two lines that change things (hint: `-WhatIf` on `Move-Item` and `Remove-Item`), then run it on your lab folder.
5. Which line is the most dangerous, and why?
6. Rewrite this one-liner with full command and parameter names, then explain it:
    ```powershell
    gci C:\Lab -r | ? { $_.Length -gt 1mb } | sort Length -desc | select -f 3 Name, Length
    ```

## Check yourself

1. What are the five steps of reading a script?

    ??? question "Answer"
        Read the help and comments, find the inputs, find every change, find the safety checks, find the outputs.

2. Which command searches a script for lines that change things?

    ??? question "Answer"
        `Select-String` with a pattern of changing verbs.

3. What does `ls C:\Lab | % { $_.Name }` do, written out in full?

    ??? question "Answer"
        `Get-ChildItem -Path C:\Lab | ForEach-Object { $_.Name }`: list what's in `C:\Lab` and output each item's name.

4. Name two things in a script that should make you stop and ask.

    ??? question "Answer"
        Any of: downloading content, `Invoke-Expression`, encoded or scrambled text, deletes with `-Force` and no preview, or any line you can't explain.
