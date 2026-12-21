# Day 17: Patterns for safe changes

**Goal:** wrap a change in the patterns that keep a bad night from becoming a bad week: retries with limits, timeouts, confirmation for risky steps, maintenance-window checks, automatic rollback, and a record in the Windows event log.

**Time:** about 25 minutes reading, 40 minutes lab.

## Read

### The shape of a safe change

Month 3, Day 1 designed changes to be idempotent, checked before acting, and previewed. Today adds what happens **during** and **after** the change:

1. **Check the window**: are we allowed to change this now?
2. **Back up** what you're about to change.
3. **Make the change**, retrying steps that sometimes fail for a moment.
4. **Verify** the result by reading the real state back (Day 4).
5. **Roll back automatically** if verification fails.
6. **Record** what happened where the team and the security tools can see it.

### Retries, with limits

Some failures fix themselves: a service that takes a few seconds to stop, a file locked by antivirus, a network blip. A **retry** tries again after a short wait. Three rules:

- **Always set a limit.** A loop that retries forever turns a five-second blip into a hung script at 3 AM.
- **Wait between tries**, and wait a little longer each time.
- **Only retry things that can fail for a moment.** Retrying "access denied" or "file not found" just fails three times.

```powershell
function Invoke-WithRetry {
    param(
        [Parameter(Mandatory)][scriptblock]$ScriptBlock,
        [ValidateRange(1, 10)][int]$MaxAttempts = 3,
        [int]$DelaySeconds = 2
    )
    for ($attempt = 1; $attempt -le $MaxAttempts; $attempt++) {
        try {
            return (& $ScriptBlock)
        } catch {
            Write-Warning "Attempt $attempt of $MaxAttempts failed: $($_.Exception.Message)"
            if ($attempt -eq $MaxAttempts) { throw }
            Start-Sleep -Seconds ($DelaySeconds * $attempt)
        }
    }
}
```

`throw` on its own inside `catch` re-throws the same error, so the caller sees what really went wrong.

### Timeouts

A step that might hang needs a timeout as much as a retry needs a limit. Many cmdlets have one built in: `Wait-Job -Timeout`, `Invoke-WebRequest -TimeoutSec`, `Restart-Computer -Wait -Timeout`, `Stop-Service` with a wait loop of your own. For your own waits, loop with a deadline:

```powershell
$deadline = (Get-Date).AddSeconds(30)
while ((Get-WebAppPoolState -Name LabAppPool).Value -ne 'Started' -and (Get-Date) -lt $deadline) {
    Start-Sleep -Seconds 1
}
```

### Confirmation for risky steps

`SupportsShouldProcess` gives `-WhatIf` and `-Confirm`. Add **`ConfirmImpact = 'High'`** to a function that does something hard to undo, and PowerShell asks "Are you sure?" every time it's run, unless the caller adds `-Confirm:$false`:

```{.powershell .no-try}
[CmdletBinding(SupportsShouldProcess, ConfirmImpact = 'High')]
```

That's the right default for a restart of every web server, and wrong for a read-only report. For a single extra question in the middle of a function, `$PSCmdlet.ShouldContinue('Restart all 3 servers?', 'Confirm')` always asks, even when `-Confirm:$false` was given, so keep it for the truly dangerous step.

### Maintenance windows

A script that changes production should know when it's allowed to:

```powershell
function Test-MaintenanceWindow {
    param([int]$StartHour = 22, [int]$EndHour = 5, [string[]]$Days = @('Saturday', 'Sunday'))
    $now = Get-Date
    $inHours = ($now.Hour -ge $StartHour) -or ($now.Hour -lt $EndHour)
    ($Days -contains $now.DayOfWeek.ToString()) -or $inHours
}
Test-MaintenanceWindow
```

Outside the window, the script stops with a clear message. An override switch is fine for emergencies, as long as using it is logged.

### Automatic rollback

You already make a backup before a change. **Automatic rollback** means the script uses it, without waiting for a person:

```{.powershell .no-try}
try {
    Make-Change
    if (-not (Test-Change)) { throw 'Verification failed.' }
} catch {
    Restore-Backup
    if (-not (Test-Backup)) { Write-Error 'Rollback failed. Server needs a person now.' }
    throw
}
```

Two things make rollback trustworthy: it's **tested on purpose** (break the change and watch it roll back, in the lab), and it's **verified too**. A rollback that fails silently is worse than no rollback, because everyone thinks the server is fine.

### Writing to the event log

The Windows event log is where the rest of the team, SolarWinds and the security tools already look. Register your script as a **source** once per server (needs admin), then write events with IDs you document:

```{.powershell .no-try}
New-EventLog -LogName Application -Source LabTools
Write-EventLog -LogName Application -Source LabTools -EventId 1000 -EntryType Information -Message 'Config change started on LAB-WEB01: Port 443 to 8443'
Get-EventLog -LogName Application -Source LabTools -Newest 5
```

Pick a small, documented set of IDs (1000 started, 1001 succeeded, 1002 rolled back, 1003 rollback failed) so monitoring can alert on 1003 without anyone reading the messages.

!!! warning "Security"
    A rollback restores the old state; it doesn't undo what happened in between. If a change exposed something (a wrong certificate, an open permission), rolling back closes it, but you still need to record and report that it was open and for how long. Never let an automatic rollback be the end of the story.

!!! tip "Same command, different spelling"
    You'll see events written with `Write-EventLog -LogName Application -Source LabTools ...`, with `New-WinEvent` for event providers that have a manifest, and in PowerShell 7 (which doesn't have `Write-EventLog`) with `[System.Diagnostics.EventLog]::WriteEntry('LabTools', 'message', 'Information', 1000)`. They all end up in the same Application log.

## Try it

A retry, against something that fails twice and then works:

```powershell
function Invoke-WithRetry {
    param([Parameter(Mandatory)][scriptblock]$ScriptBlock, [int]$MaxAttempts = 3, [int]$DelaySeconds = 2)
    for ($attempt = 1; $attempt -le $MaxAttempts; $attempt++) {
        try { return (& $ScriptBlock) }
        catch {
            Write-Warning "Attempt $attempt of $MaxAttempts failed: $($_.Exception.Message)"
            if ($attempt -eq $MaxAttempts) { throw }
            Start-Sleep -Seconds ($DelaySeconds * $attempt)
        }
    }
}
$global:tries = 0
$flaky = { $global:tries++; if ($global:tries -lt 3) { throw "Timed out (try $global:tries)" }; "Worked on try $global:tries" }
Invoke-WithRetry -ScriptBlock $flaky
```

And against something that never works: the limit stops it, and the real error comes through.

```powershell
$global:tries = -10
Invoke-WithRetry -ScriptBlock $flaky
```

A confirmation prompt, and how a caller skips it:

```powershell
function Restart-AllLabSites {
    [CmdletBinding(SupportsShouldProcess, ConfirmImpact = 'High')]
    param()
    if ($PSCmdlet.ShouldProcess('LAB-WEB01, LAB-WEB02', 'Restart LabAppPool')) { 'Restarting...' }
}
Restart-AllLabSites
Restart-AllLabSites -Confirm:$false
```

The event log:

```powershell
New-EventLog -LogName Application -Source LabTools
Write-EventLog -LogName Application -Source LabTools -EventId 1000 -EntryType Information -Message 'Practice event from Day 17'
Get-EventLog -LogName Application -Source LabTools -Newest 5
```

## Example script

```powershell
<#
.SYNOPSIS
    Changes one top-level setting in appsettings.json with a maintenance-
    window check, a backup, a retried app pool restart, verification, and
    automatic rollback, writing each outcome to the event log.

.DESCRIPTION
    Event IDs (source LabTools, Application log):
      1000 change started   1001 change verified
      1002 rolled back      1003 rollback FAILED - needs a person
    Register the source once per server first:
      New-EventLog -LogName Application -Source LabTools

.EXAMPLE
    .\day-17-Set-AppSettingSafely.ps1 -Name Port -Value 8443 -IgnoreWindow -Confirm:$false
#>
[CmdletBinding(SupportsShouldProcess, ConfirmImpact = 'High')]
param(
    [string]$Path = 'C:\Lab\Config\appsettings.json',
    [Parameter(Mandatory)][ValidateSet('Server', 'Port', 'AllowedHosts')][string]$Name,
    [Parameter(Mandatory)][string]$Value,
    [string]$AppPool = 'LabAppPool',
    [switch]$IgnoreWindow
)

function Write-ChangeEvent([int]$Id, [string]$Type, [string]$Message) {
    try { Write-EventLog -LogName Application -Source LabTools -EventId $Id -EntryType $Type -Message $Message -ErrorAction Stop }
    catch { Write-Warning "Couldn't write event $Id ($($_.Exception.Message)). Message was: $Message" }
}

function Invoke-WithRetry([scriptblock]$ScriptBlock, [int]$MaxAttempts = 3) {
    for ($attempt = 1; $attempt -le $MaxAttempts; $attempt++) {
        try { return (& $ScriptBlock) }
        catch {
            Write-Warning "Attempt $attempt of $MaxAttempts failed: $($_.Exception.Message)"
            if ($attempt -eq $MaxAttempts) { throw }
            Start-Sleep -Seconds (2 * $attempt)
        }
    }
}

function Test-Setting([string]$File) {
    # Valid JSON, the value is what we asked for, and the port (if changed) is a real port number.
    try { $cfg = Get-Content -Path $File -Raw | ConvertFrom-Json } catch { return $false }
    if ("$($cfg.$Name)" -ne $Value) { return $false }
    if ($Name -eq 'Port' -and -not ($Value -match '^\d+$' -and [int]$Value -ge 1 -and [int]$Value -le 65535)) { return $false }
    return $true
}

# 1. Window
$now = Get-Date
$inWindow = ($now.DayOfWeek -in 'Saturday', 'Sunday') -or $now.Hour -ge 22 -or $now.Hour -lt 5
if (-not $inWindow -and -not $IgnoreWindow) { throw "Outside the maintenance window (weekends, or 22:00 to 05:00). Use -IgnoreWindow only with approval." }
if (-not $inWindow) { Write-Warning 'Running outside the maintenance window because -IgnoreWindow was used.' }

$old = (Get-Content -Path $Path -Raw | ConvertFrom-Json).$Name
if ("$old" -eq $Value) { "No change needed: $Name is already $Value."; return }
if (-not $PSCmdlet.ShouldProcess("$env:COMPUTERNAME $Path", "Set $Name from '$old' to '$Value'")) { return }

# 2. Backup
$backup = "$Path.$((Get-Date).ToString('yyyyMMdd-HHmmss')).bak"
Copy-Item -Path $Path -Destination $backup
Write-ChangeEvent 1000 Information "Change started on ${env:COMPUTERNAME}: $Name '$old' to '$Value'. Backup: $backup"

try {
    # 3. Change and restart, with retries
    $cfg = Get-Content -Path $Path -Raw | ConvertFrom-Json
    $cfg.$Name = if ($Value -match '^\d+$') { [int]$Value } else { $Value }
    $cfg | ConvertTo-Json -Depth 10 | Set-Content -Path $Path
    Invoke-WithRetry { Restart-WebAppPool -Name $AppPool -ErrorAction Stop }

    # 4. Verify
    if (-not (Test-Setting -File $Path)) { throw "Verification failed: $Name doesn't read back as a valid '$Value'." }
    Write-ChangeEvent 1001 Information "Change verified on ${env:COMPUTERNAME}: $Name is now '$Value'."
    [pscustomobject]@{ Server = $env:COMPUTERNAME; Setting = $Name; Old = $old; New = $Value; Result = 'Changed and verified' }
} catch {
    # 5. Roll back, and verify the rollback
    $reason = $_.Exception.Message
    Copy-Item -Path $backup -Destination $Path -Force
    try { Invoke-WithRetry { Restart-WebAppPool -Name $AppPool -ErrorAction Stop } } catch { }
    $restored = "$((Get-Content -Path $Path -Raw | ConvertFrom-Json).$Name)" -eq "$old"
    if ($restored) {
        Write-ChangeEvent 1002 Warning "Rolled back on ${env:COMPUTERNAME}: $reason"
        [pscustomobject]@{ Server = $env:COMPUTERNAME; Setting = $Name; Old = $old; New = $Value; Result = "Rolled back: $reason" }
    } else {
        Write-ChangeEvent 1003 Error "ROLLBACK FAILED on ${env:COMPUTERNAME}: $reason. Restore $backup by hand."
        throw "Rollback failed on ${env:COMPUTERNAME}. Restore $backup by hand."
    }
}
```

!!! note "More than one way"
    Two genuinely different ways to make sure a failed change doesn't stay:

    - **Automatic rollback**, as here: the script restores the backup the moment verification fails, at 3 AM, without anyone awake.
    - **Stage and swap**: write the new config to a separate file, verify it there, and only then swap it in (rename, or point IIS at the new folder, as in the IIS course's deploy day). Nothing live changes until the new version has passed.

!!! info "Automate it"
    With documented event IDs, monitoring can alert on 1003 ("rollback failed") at once and on 1002 the next morning. The change record then needs only the event IDs and the per-server result, not a story.

## Lab

1. Run the retry **Try it** blocks. How many attempts did the first take? What error did the second end with?
2. Run the confirmation block. When does PowerShell ask, and how does `-Confirm:$false` change that?
3. Register the `LabTools` source and write an event. Find it with `Get-EventLog` and with `Get-WinEvent -FilterHashtable @{ LogName = 'Application'; ProviderName = 'LabTools' }`.
4. Run the example script with `-Name Port -Value 8443 -IgnoreWindow -Confirm:$false`. What result do you get, and which events were written? Check `appsettings.json`.
5. Break it on purpose: run it with `-Name Port -Value 99999 -IgnoreWindow -Confirm:$false`. What happens to the file? Which event ID was written?
6. Run it without `-IgnoreWindow`. Does the window check let it through today? Why?
7. Add the same window check, backup, verification and rollback to your Month 2 config-change script, then break it on purpose in the lab and prove the rollback works.

## Check yourself

1. What three things should every retry loop have?

    ??? question "Answer"
        A limit on attempts, a wait between attempts (ideally growing), and a filter so only failures that can clear by themselves are retried.

2. What does `throw` with nothing after it do inside a `catch` block?

    ??? question "Answer"
        Re-throws the error being handled, so the caller sees the original error.

3. What does `ConfirmImpact = 'High'` change?

    ??? question "Answer"
        PowerShell asks for confirmation every time the function's `ShouldProcess` is called, unless the caller passes `-Confirm:$false`.

4. Why must a rollback be verified too?

    ??? question "Answer"
        A rollback that fails silently leaves everyone believing the server is back to normal when it isn't.
