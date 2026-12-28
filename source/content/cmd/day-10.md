# Day 10: From Command Prompt to PowerShell

**Goal:** read someone else's batch file line by line, run cmd tools from PowerShell and PowerShell from cmd, schedule a job with `schtasks`, and rewrite a batch file in PowerShell when it's worth it.

**Time:** about 20 minutes reading, 30 minutes lab.

## Read

### Reading a batch file you didn't write

You'll inherit batch files: logon scripts, vendor tools, jobs written years ago. Before you change or run one:

1. **Read it top to bottom, without running it.** Open it in Notepad, not by double-clicking.
2. **Find the inputs:** `%1` and friends, `set /p`, files it reads with `for /f`.
3. **Find what it changes:** `del`, `rd /s /q`, `move`, `robocopy /mir`, `reg add`, `sc config`, `icacls`, `net user`, `shutdown`. Anything that deletes or overwrites gets a second look.
4. **Follow the jumps:** every `goto` and `call :label`.
5. **Check the exit code:** how does it say it failed?
6. **Test a copy** on the lab machine, with `echo` in front of the dangerous lines first, so it prints what it would do instead of doing it.

`robocopy /mir` is the classic trap: it makes the destination match the source exactly, **deleting** anything in the destination that isn't in the source. Point it at the wrong folder and it empties it.

### Running cmd tools from PowerShell

Most cmd tools are programs, so PowerShell runs them as they are:

```powershell
ipconfig /all
robocopy C:\Lab\Source C:\Lab\Backup /e
$LASTEXITCODE
```

- `$LASTEXITCODE` is PowerShell's `%ERRORLEVEL%`.
- Commands built into `cmd.exe` itself (`dir /s`, `mklink`, `copy /b`, `assoc`) aren't programs; run them through cmd: `cmd /c dir /s C:\Lab`.
- PowerShell reads some characters differently. If arguments get mangled, `--%` (the "stop parsing" token) passes the rest of the line exactly as typed: `icacls --% C:\Lab\Reports /grant "LAB\Web Readers":(OI)(CI)RX`.

### Running PowerShell from cmd

```bat
powershell -NoProfile -ExecutionPolicy Bypass -File "C:\Lab\Scripts\pingcheck.ps1"
powershell -NoProfile -Command "Get-Service W3SVC | Select-Object Status, StartType"
echo %ERRORLEVEL%
```

- `-NoProfile` skips the user's profile, so the script runs the same for everyone.
- `-ExecutionPolicy Bypass` applies to that one run only; it doesn't change the machine's policy. Use it only where your organization allows it.
- A script's `exit 3` comes back as `%ERRORLEVEL%` 3.

### Scheduling a job: schtasks

```bat
schtasks /create /tn "Lab\Ping check" /tr "\"C:\Lab\Scripts\pingcheck.bat\"" /sc daily /st 06:00 /ru SYSTEM
schtasks /query /tn "Lab\Ping check" /v /fo list
schtasks /run /tn "Lab\Ping check"
schtasks /change /tn "Lab\Ping check" /disable
schtasks /delete /tn "Lab\Ping check" /f
```

- `/tn` is the task's name; `Lab\` puts it in a Lab folder in Task Scheduler.
- `/tr` is what to run. Quote the path, escaping the inner quotes with `\"`.
- `/sc daily /st 06:00` runs every day at 6 AM; `/sc weekly /d SUN` and `/sc onstart` are common too.
- `/ru SYSTEM` runs it as the computer's own account, with no password to store. It can do anything on the machine, so the script must be somewhere only administrators can change (Day 8).
- `/query ... /v` shows the **Last Run Result**: the exit code your script left.

### When cmd is still the right tool

- A one-line check at a prompt, on any Windows machine, with nothing to install.
- Recovery and setup environments (WinRE, WinPE) where PowerShell may not exist.
- Tools that are already programs: `robocopy`, `icacls`, `netstat`, `nslookup`, `schtasks` work the same from either shell.
- Reading and fixing the batch files you inherit.

For anything new with loops, decisions, error handling or data to sort, PowerShell is easier to write and much easier to read later. A rewrite is worth it when the batch file keeps breaking, keeps growing, or needs to report what it found.

!!! warning "Security"
    Don't run a batch file you found, were sent, or downloaded until you've read it. Batch files can delete, change permissions, add users and download other programs, and they run with your rights. If you can't tell what a line does, look it up or ask before running it.

!!! tip "Coming from PowerShell"
    The same job in both shells usually comes out shorter and clearer in PowerShell: no delayed expansion, real objects, `try`/`catch` for errors, and `Export-Csv` for the report. `Register-ScheduledTask` is PowerShell's `schtasks`, though `schtasks` is often quicker to type.

!!! note "More than one way"
    To schedule a job you can use the Task Scheduler window (best for seeing every option), `schtasks` (one line, works anywhere, easy to put in a ticket), or PowerShell's `Register-ScheduledTask` (best when you build many tasks from data).

## Try it

Read-only:

```bat
schtasks /query /fo table | more
powershell -NoProfile -Command "$PSVersionTable.PSVersion"
```

And from a PowerShell window:

```powershell
ping -n 1 127.0.0.1
$LASTEXITCODE
cmd /c ver
```

## Example

Day 9's `pingcheck.bat`, rewritten in PowerShell, side by side in spirit: same list, same log, same exit code, but each server's result is an object you can sort, filter or export.

```powershell
<#
    pingcheck.ps1 - ping every server in servers.txt, log who answered,
    and exit with the number that didn't (for Task Scheduler's Last Run Result).
#>
$list = Join-Path -Path $PSScriptRoot -ChildPath 'servers.txt'
$log  = Join-Path -Path $PSScriptRoot -ChildPath 'pingcheck.log'

if (-not (Test-Path -Path $list)) {
    Write-Warning "Can't find $list"
    exit 99
}

# Skip blank lines and ; comments, the same as the batch file's for /f
$servers = Get-Content -Path $list | Where-Object { $_ -and $_ -notmatch '^\s*;' }

$results = foreach ($server in $servers) {
    [pscustomobject]@{
        Time     = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
        Server   = $server.Trim()
        Answered = Test-Connection -ComputerName $server.Trim() -Count 1 -Quiet
    }
}

$results | Format-Table -AutoSize
$results | ForEach-Object { "$($_.Time) $($_.Server) $(if ($_.Answered) { 'answered' } else { 'NO REPLY' })" } |
    Add-Content -Path $log

$failed = @($results | Where-Object { -not $_.Answered }).Count
"$failed of $($results.Count) servers didn't answer."
exit $failed
```

Each line gets its own time without any trick, and `$results | Export-Csv` would turn it into a report.

## Lab

1. Read `copy-folder.bat` from Day 8 as if you'd never seen it, using the six steps in Read. Write one line for what each section does.
2. Put `echo` in front of its `robocopy` line and run it: it now prints the command instead of running it. Take the `echo` out again.
3. From PowerShell, run `robocopy` on a lab folder and check `$LASTEXITCODE`. Run `dir /s` through `cmd /c`.
4. From cmd, run a one-line PowerShell command with `-NoProfile -Command`, and a script with `-File` that ends with `exit 3`. Check `%ERRORLEVEL%`.
5. Schedule Day 9's `pingcheck.bat` daily at 6 AM with `schtasks` (lab machine only). Run it once with `/run`, read its Last Run Result with `/query /v`, then delete the task.
6. Save the Example as `pingcheck.ps1` next to `servers.txt`, run it, and compare it with the batch file: which is easier to read, and which tells you more when something fails?

## Check yourself

1. Why is `robocopy /mir` dangerous?

    ??? question "Answer"
        It makes the destination match the source exactly, deleting anything in the destination that isn't in the source. Pointed at the wrong folder, it empties it.

2. How do you run a command that's built into `cmd.exe`, like `dir /s`, from PowerShell?

    ??? question "Answer"
        Through cmd: `cmd /c dir /s C:\Lab`. Programs like `robocopy` run directly.

3. Where does Task Scheduler show the exit code a script left?

    ??? question "Answer"
        In the task's Last Run Result, also shown by `schtasks /query /tn ... /v`.

4. Name two jobs where Command Prompt is still the right tool.

    ??? question "Answer"
        Any two: a quick one-line check on any machine; recovery or setup environments without PowerShell; running tools that are programs anyway; reading and fixing inherited batch files.
