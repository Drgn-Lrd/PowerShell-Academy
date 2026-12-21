# Day 7: Logging what you changed

**Goal:** record what a script did, to whom and when, so you can prove exactly what changed afterwards.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### Why log at all

When someone asks "what did your script change last Tuesday?", a log is the only honest answer. Memory and red text in a closed window aren't evidence. A log also tells the next person what *didn't* happen, like a server that was skipped because it was offline.

There are two kinds of log, and you'll use both:

- A **transcript** records everything typed and shown in the window. It's easy and catches things you didn't plan for.
- **Your own log lines** record the facts you choose, in a fixed layout that's easy to search.

### Transcripts

```powershell
Start-Transcript -Path C:\Lab\Logs\change.txt
Get-Service -Name Spooler
Stop-Transcript
Get-Content -Path C:\Lab\Logs\change.txt
```

The file starts with a header (who, which computer, when), then every command and its output, then an end time. `-Append` adds to an existing file instead of replacing it.

!!! warning "Security"
    A transcript records **everything** shown in the window. If a script prints a password, a connection string or an API key, the transcript keeps it in plain text, often in a folder many people can read. Never print secrets, and treat transcript folders like any other file holding sensitive data: limit who can read them and delete them on a schedule.

### Your own log lines

A good log line answers the same questions every time, in the same order:

| Part | Example | Why |
| --- | --- | --- |
| When | `2026-12-19 14:05:11` | sorts correctly as text, no AM/PM to misread |
| Who | `LAB\test` | which account made the change |
| Where | `LAB-WEB01` | the exact server, never "the web servers" |
| What | `web1.config LogLevel` | the exact thing changed |
| Before and after | `Debug -> Info` | proves what changed, and what to put back |
| Result | `OK` or `FAILED` | so you can search for problems |

Put that in a small function so every line has the same layout:

```powershell
function Write-Log {
    param(
        [Parameter(Mandatory)][string]$Message,
        [ValidateSet('INFO', 'CHANGE', 'WARN', 'FAILED')][string]$Level = 'INFO',
        [string]$Path = 'C:\Lab\Logs\changes.log'
    )
    $when = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
    $line = '{0}  {1,-6}  {2}  {3}  {4}' -f $when, $Level, $env:USERNAME, $env:COMPUTERNAME, $Message
    Add-Content -Path $Path -Value $line
}

Write-Log -Message 'Script started'
Write-Log -Level CHANGE -Message 'web1.config LogLevel: Debug -> Info'
Get-Content -Path C:\Lab\Logs\changes.log
```

`{1,-6}` pads the level to 6 characters, so the columns line up and the file is easy to read.

### Read before, change, read after

The "before" in a log line must come from the thing itself, read just before the change, not from what you think it was. The "after" must come from reading it back, not from what you meant to write. If after doesn't match what you wanted, log `FAILED`:

```powershell
$file   = 'C:\Lab\Config\web2.config'
$before = (Select-String -Path $file -Pattern 'key="Timeout" value="(\d+)"').Matches[0].Groups[1].Value
(Get-Content -Path $file) -replace 'key="Timeout" value="\d+"', 'key="Timeout" value="45"' | Set-Content -Path $file
$after  = (Select-String -Path $file -Pattern 'key="Timeout" value="(\d+)"').Matches[0].Groups[1].Value
"Timeout: $before -> $after"
```

Day 9 explains the pattern in the middle. For now, read it as "find the Timeout value".

### Using the log to answer questions

Because every line has the same layout, `Select-String` finds what you need:

```powershell
Select-String -Path C:\Lab\Logs\changes.log -Pattern 'CHANGE'
Select-String -Path C:\Lab\Logs\changes.log -Pattern 'FAILED'
```

!!! tip "Same command, different spelling"
    You'll see `Out-File -Append` and `>>` used for logs too. `Add-Content` is clearer, and on Windows PowerShell 5.1 it doesn't switch the file to UTF-16 the way `>>` and `Out-File` do (Day 8 explains why that matters).

## Try it

```powershell
Start-Transcript -Path C:\Lab\Logs\try.txt
Get-Date
Get-Service -Name W32Time
Stop-Transcript
Get-Content -Path C:\Lab\Logs\try.txt
```

```powershell
function Write-Log {
    param(
        [Parameter(Mandatory)][string]$Message,
        [ValidateSet('INFO', 'CHANGE', 'WARN', 'FAILED')][string]$Level = 'INFO',
        [string]$Path = 'C:\Lab\Logs\changes.log'
    )
    $line = '{0}  {1,-6}  {2}  {3}  {4}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Level, $env:USERNAME, $env:COMPUTERNAME, $Message
    Add-Content -Path $Path -Value $line
}
Write-Log -Message 'Practice run started'
Write-Log -Level CHANGE -Message 'web1.config LogLevel: Debug -> Info'
Write-Log -Level FAILED -Message 'web9.config: file not found, nothing changed'
Get-Content -Path C:\Lab\Logs\changes.log
```

```powershell
Select-String -Path C:\Lab\Logs\changes.log -Pattern 'FAILED'
```

## Example script

```powershell
<#
    Day 7 example: change one setting in a config file and log it.

    Changes the Timeout value in a config file, and writes a log line with
    the value read before the change and the value read back after it.
    Run it with -WhatIf first to see what it would do.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [ValidateScript({ Test-Path -Path $_ -PathType Leaf })]
    [string]$Path = 'C:\Lab\Config\web2.config',

    [ValidateRange(5, 300)]
    [int]$Timeout = 45,

    [string]$LogPath = 'C:\Lab\Logs\changes.log'
)

function Write-Log {
    param([string]$Message, [string]$Level = 'INFO')
    $line = '{0}  {1,-6}  {2}  {3}  {4}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Level, $env:USERNAME, $env:COMPUTERNAME, $Message
    Add-Content -Path $LogPath -Value $line
}

$pattern = 'key="Timeout" value="(\d+)"'
$name    = Split-Path -Path $Path -Leaf

# 1. Read the value as it is now.
$hit = Select-String -Path $Path -Pattern $pattern
if (-not $hit) {
    Write-Log -Level FAILED -Message "${name}: no Timeout setting found, nothing changed"
    throw "$name has no Timeout setting. Nothing was changed."
}
$before = $hit.Matches[0].Groups[1].Value

if ($before -eq "$Timeout") {
    Write-Log -Message "${name}: Timeout is already $Timeout, nothing to do"
    "Timeout is already $Timeout in $name."
    return
}

# 2. Change it, unless this is a -WhatIf run.
if ($PSCmdlet.ShouldProcess($Path, "Set Timeout from $before to $Timeout")) {
    (Get-Content -Path $Path) -replace $pattern, "key=""Timeout"" value=""$Timeout""" | Set-Content -Path $Path

    # 3. Read it back, and log what is really there now.
    $after = (Select-String -Path $Path -Pattern $pattern).Matches[0].Groups[1].Value
    if ($after -eq "$Timeout") {
        Write-Log -Level CHANGE -Message "${name}: Timeout $before -> $after"
        "Changed Timeout in $name from $before to $after. Logged in $LogPath."
    } else {
        Write-Log -Level FAILED -Message "${name}: Timeout should be $Timeout but reads $after"
        Write-Warning "Timeout in $name reads $after after the change. Check the file."
    }
}
```

!!! note "More than one way"
    - **A transcript**: one line to start, and it catches everything, but it's long and hard to search, and it keeps anything that was shown, secrets included.
    - **Your own log lines**: you write each one, but they're short, the same every time, and you choose what goes in.

    Most change scripts use both: a transcript for "what happened in that window", and log lines for "what changed".

!!! info "Automate it"
    Name logs with the date (`changes-2026-12-19.log`) and keep them in one folder, so a scheduled clean-up can delete the old ones. `Get-Date -Format 'yyyy-MM-dd'` gives you the date part.

## Lab

1. Run the transcript block from **Try it**. Find the header, your commands and the end time in the file.
2. Define `Write-Log` and write three lines: one INFO, one CHANGE and one FAILED. Use `Select-String` to find only the FAILED line.
3. Run the example script (`C:\Lab\Scripts\day-07-Set-ConfigTimeout.ps1`) with `-WhatIf`, then without it. Read the log line it wrote.
4. Run the example script a second time with the same `-Timeout`. What does it log this time, and why is that useful?
5. Run it with `-Timeout 120`. Using only the log, write down every value Timeout has had since you started.
6. On your lab VM: add `Write-Log` to your capstone so every server it skips is logged with its exact name.

## Check yourself

1. Why should the "before" value in a log line be read from the file just before the change?

    ??? question "Answer"
        Because that's the only way to know what it really was. A value you remember or assume could be wrong, and then the log can't be trusted to put things back.

2. What does a transcript record, and what's the risk?

    ??? question "Answer"
        Everything typed and shown in the window. If a secret is ever shown, the transcript keeps it in plain text.

3. Why use `yyyy-MM-dd HH:mm:ss` for the time in a log line?

    ??? question "Answer"
        It sorts correctly as text and has no AM/PM to misread, so lines from different days and logs line up.

4. Name four things a good change log line holds.

    ??? question "Answer"
        Any four of: when, who, which server, what was changed, the value before and after, and the result.
