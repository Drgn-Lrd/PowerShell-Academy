# Day 6: What defenders see

**Goal:** know what PowerShell records about what you run, turn script block logging on and read it, and write scripts that are easy for a defender to read back.

**Time:** about 20 minutes reading, 30 minutes lab.

## Read

### PowerShell keeps a record

Attackers like PowerShell because it's on every Windows machine and can do almost anything. That's exactly why Windows can record what PowerShell runs, and why security teams turn that recording on. Everything you run on a monitored server can end up in front of a defender. That's a good thing: it's how they tell your 2 AM certificate fix apart from an intruder.

There are four sources to know:

| Source | What it records | Where it goes |
| --- | --- | --- |
| **Script block logging** | the text of every script block PowerShell compiles, after it has been decoded | event **4104** in `Microsoft-Windows-PowerShell/Operational` |
| **Module logging** | each command run from the modules you name, with its parameter values | event **4103** in the same log |
| **Transcription** | everything typed and everything printed, like a recording of the console | text files in a folder you choose |
| **AMSI** | hands script text to the antivirus before it runs | antivirus alerts, not a log you read |

Script block logging is the one to understand best. It records the code itself, even code that was hidden: if someone runs a base64-encoded command, the log shows the decoded text, because PowerShell has to decode it before it can run it.

### Suspicious script blocks are always logged

Even with script block logging turned off, PowerShell logs a script block as a **Warning** (event 4104, level 3) when it contains words attackers commonly use, such as `DownloadString`, `IEX`, `FromBase64String` or `VirtualAlloc`. So a defender filtering for warnings sees those whatever the policy says.

### How it's turned on

In a company it's set by Group Policy: **Computer Configuration > Administrative Templates > Windows Components > Windows PowerShell**. Behind the policy is a registry value, which is how you check it from PowerShell:

```powershell
$key = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\PowerShell\ScriptBlockLogging'
Test-Path -Path $key
Get-ItemProperty -Path $key -ErrorAction SilentlyContinue
```

`EnableScriptBlockLogging` set to `1` means it's on. Module logging and transcription have their own keys beside it, `ModuleLogging` and `Transcription`.

### Reading it back

`Get-WinEvent` reads the log. `-FilterHashtable` filters in the event log service itself, which is much faster than reading everything and using `Where-Object`:

```powershell
Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-PowerShell/Operational'; Id = 4104 } -MaxEvents 5
```

Add `Level = 3` to see only the warnings: the script blocks PowerShell itself found suspicious.

### Writing scripts that read well in a log

A defender reading your script in event 4104 sees exactly the text you wrote. Help them:

- **Use full command and parameter names.** `Get-ChildItem -Path` reads clearly. `gci -pa` looks like someone trying to hide.
- **Don't encode or obfuscate.** `-EncodedCommand` has a few honest uses, but in a log it looks the same as an attack. Run a `.ps1` file instead.
- **Don't download and run code.** `IEX (New-Object Net.WebClient).DownloadString(...)` is the classic attacker line. Copy reviewed scripts to the server instead.
- **Say what you're doing.** A comment at the top with the purpose and ticket number travels into the log with the code.
- **Keep secrets out of the code.** The log records the text, so a password in a script ends up in the event log, readable by anyone who can read the log (Day 9).

!!! warning "Security"
    Never turn logging off to make a problem go away or to hide what you ran. Turning off script block logging is itself something defenders watch for, and on a military-aligned network it's a reportable event. If logging gets in your way, talk to the security team.

!!! tip "Same command, different spelling"
    You'll see the log read as `Get-WinEvent -LogName Microsoft-Windows-PowerShell/Operational`, as `Get-WinEvent -FilterHashtable @{ LogName = '...'; Id = 4104 }`, or in Event Viewer under **Applications and Services Logs > Microsoft > Windows > PowerShell > Operational**. It's one log either way.

## Try it

The practice console has a pretend `Microsoft-Windows-PowerShell/Operational` log, and it already holds one suspicious event from a couple of days ago.

```powershell
$key = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\PowerShell\ScriptBlockLogging'
Test-Path -Path $key
```

Turn script block logging on the way Group Policy would:

```powershell
New-Item -Path $key -Force | Out-Null
Set-ItemProperty -Path $key -Name EnableScriptBlockLogging -Value 1
```

Now run something, so there's something to record:

```powershell
Get-Service -Name W3SVC
```

Read what was recorded:

```powershell
Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-PowerShell/Operational'; Id = 4104 } -MaxEvents 3 |
    Select-Object -Property TimeCreated, UserId, Message
```

Now look only at the warnings. Who ran it, and what did it try to do?

```powershell
Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-PowerShell/Operational'; Id = 4104; Level = 3 } |
    Format-List -Property TimeCreated, UserId, Message
```

## Example script

```powershell
<#
.SYNOPSIS
    Lists the PowerShell script blocks recorded on this server in the last
    few hours, with the suspicious ones first.

.DESCRIPTION
    Reads event 4104 from the PowerShell Operational log. Warnings (level 3)
    are script blocks PowerShell itself flagged as suspicious. Each result
    shows who ran it and the first line of the code.

.EXAMPLE
    .\day-06-Get-PowerShellActivity.ps1 -Hours 72
#>
[CmdletBinding()]
param(
    [ValidateRange(1, 720)]
    [int]$Hours = 24
)

$filter = @{
    LogName   = 'Microsoft-Windows-PowerShell/Operational'
    Id        = 4104
    StartTime = (Get-Date).AddHours(-$Hours)
}
$events = Get-WinEvent -FilterHashtable $filter -ErrorAction SilentlyContinue
if (-not $events) {
    Write-Warning "No script blocks recorded in the last $Hours hours. Is script block logging turned on?"
    return
}

$events | ForEach-Object {
    # The message starts with a fixed phrase, then the code itself.
    $code = $_.Message -replace '^Creating Scriptblock text \(\d+ of \d+\):\s*', ''
    $code = ($code -split 'ScriptBlock ID:')[0].Trim()
    [pscustomobject]@{
        Time       = $_.TimeCreated
        User       = $_.UserId
        Suspicious = ($_.Level -eq 3)
        Code       = if ($code.Length -gt 80) { $code.Substring(0, 80) + '...' } else { $code }
    }
} | Sort-Object -Property @{ Expression = 'Suspicious'; Descending = $true }, @{ Expression = 'Time'; Descending = $true }
```

!!! note "More than one way"
    Two genuinely different ways to see what was run on a server:

    - **The event log**, as here. Every script block, searchable with `Get-WinEvent`, and forwarded to the security team's tools if your network collects logs centrally.
    - **Transcripts**: text files of whole sessions, made by `Start-Transcript` or by the transcription policy. Easier for a person to read start to finish, but they're files on disk that someone has to collect.

!!! info "Automate it"
    Run the example script after a change window and attach its output to the change record. It shows exactly what PowerShell ran on that server during the window, which answers "what did you do?" before anyone asks.

## Lab

1. Check whether script block logging is on in the practice console. Turn it on and run two commands.
2. Read the last three 4104 events. Find your two commands.
3. Filter for warnings only. Who ran the suspicious script block, when, and what address did it try to download from?
4. Run `IEX 'Get-Date'`. The practice console won't run `IEX`, but it still records it, just like real PowerShell. Read the warnings again: why was a harmless command flagged?
5. Run the example script (`C:\Lab\Scripts\day-06-Get-PowerShellActivity.ps1 -Hours 72`). Which row is first?
6. On your lab VM: check `HKLM:\SOFTWARE\Policies\Microsoft\Windows\PowerShell` for all three logging keys. Run your Month 2 module, then find its commands in Event Viewer. Would a defender understand what your module did from the log alone?

## Check yourself

1. Which event ID holds the text of script blocks, and in which log?

    ??? question "Answer"
        Event 4104 in `Microsoft-Windows-PowerShell/Operational`.

2. Someone runs a base64-encoded command. What does script block logging record?

    ??? question "Answer"
        The decoded code, because PowerShell has to decode it before it can run it.

3. Script block logging is off. Can a script block still be logged?

    ??? question "Answer"
        Yes. Script blocks containing words attackers commonly use are logged as warnings anyway.

4. Why use full command and parameter names in scripts that run on servers?

    ??? question "Answer"
        The log records exactly what you wrote. Full names are easy for a defender to read, while short aliases and abbreviations look like someone hiding what they did.
