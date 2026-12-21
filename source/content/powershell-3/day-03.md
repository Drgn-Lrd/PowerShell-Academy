# Day 3: Debugging

**Goal:** find out why a script does the wrong thing by stopping it and looking, instead of guessing and adding `Write-Host` lines.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### Look, don't guess

When a script misbehaves, the tempting fix is to change something and run it again. A debugger lets you **pause** the script at a line, **look** at every variable at that moment, and **step** forward one line at a time. Most bugs are obvious the moment you see the real value of the variable you were sure about.

### Breakpoints in the ISE

In the ISE, with the script saved:

| Key | What it does |
| --- | --- |
| **F9** | Toggle a breakpoint on the current line (it turns red) |
| **F5** | Run. The script stops when it reaches a breakpoint |
| **F10** | Step over: run the current line, stop at the next |
| **F11** | Step into: if the line calls a function, go inside it |
| **Shift+F11** | Step out: finish the current function and stop after it |
| **Shift+F5** | Stop debugging |
| **Ctrl+Shift+F9** | Remove every breakpoint |

While the script is paused, the console pane prompt changes to `[DBG]: PS C:\>`. Type a variable name there to see its value, or hover over a variable in the script pane. You can run any command at that prompt, like `$servers.Count` or `$cert | Format-List *`.

Visual Studio Code does the same with the same keys, plus a panel that lists every variable.

### Breakpoints from the command line

`Set-PSBreakpoint` sets breakpoints without the ISE, which helps on a server with only a console. It has three kinds:

```{.powershell .no-try}
Set-PSBreakpoint -Script .\Get-Inventory.ps1 -Line 42          # stop at line 42
Set-PSBreakpoint -Script .\Get-Inventory.ps1 -Variable servers -Mode Write   # stop when $servers changes
Set-PSBreakpoint -Script .\Get-Inventory.ps1 -Command Invoke-Command          # stop before each Invoke-Command
Get-PSBreakpoint | Remove-PSBreakpoint                                         # clear them all
```

The **variable** breakpoint is the one people forget. "Something is overwriting `$servers`" is solved in one run: it stops on the exact line that writes it.

When it stops, the prompt becomes `[DBG]:` and these keys work: `s` (step into), `v` (step over), `o` (step out), `c` (continue), `l` (list the code around here), `q` (quit). The practice console can't pause a script, so try breakpoints on your lab VM.

### Write-Debug: notes for whoever debugs it next

`Write-Debug` is like `Write-Verbose` (Month 2), but for details only someone fixing the script needs: the exact value, the query sent, the branch taken.

```powershell
Write-Debug "Cutoff date is $cutoff, found $($old.Count) files"
```

The messages show when the caller adds `-Debug` to an advanced function, or sets `$DebugPreference = 'Continue'`.

### Reading the error you've got

When a script stops with an error, the error itself says where. Month 2 covered the message and category. For debugging, two more parts matter:

```powershell
$Error[0].InvocationInfo.PositionMessage   # the line and the exact spot
$Error[0].ScriptStackTrace                 # which function called which
```

`ScriptStackTrace` reads from the bottom up: the script called a function, which called another, which failed on the line at the top. When a function is used in many places, it's the only way to know which call failed.

### A short debugging routine

1. **Reproduce it.** Find the smallest input that shows the bug: one server, one file.
2. **Read the error**, if there is one: message, line, stack trace.
3. **Set a breakpoint** just before where it goes wrong, and run.
4. **Check your assumptions.** Look at each variable the line uses. Which one isn't what you expected?
5. **Fix one thing**, and run the same small case again.

!!! warning "Security"
    A paused script still holds whatever it was working with, including credentials in variables. Debug on a lab machine, never leave a `[DBG]` prompt open on a shared server, and don't paste debugger output that shows secrets into a ticket.

!!! tip "Same command, different spelling"
    `sbp` is an alias for `Set-PSBreakpoint`, `gbp` for `Get-PSBreakpoint` and `rbp` for `Remove-PSBreakpoint`. In the console debugger, `s`, `v` and `o` are short for the `stepInto`, `stepOver` and `stepOut` commands.

## Try it

`Write-Debug` and the stack trace work in the practice console.

```powershell
function Get-Cutoff {
    [CmdletBinding()]
    param([int]$Days = 30)
    $cutoff = (Get-Date).AddDays(-$Days)
    Write-Debug "Days is $Days, so the cutoff is $cutoff"
    $cutoff
}
Get-Cutoff
Get-Cutoff -Debug
```

```powershell
function Get-Config { param([string]$Path) Get-Content -Path $Path -ErrorAction Stop }
function Get-Setting { param([string]$Name) Get-Config -Path C:\Lab\missing.config | Where-Object { $_ -like "$Name=*" } }
Get-Setting -Name LogLevel
$Error[0].ScriptStackTrace
$Error[0].InvocationInfo.MyCommand
```

The stack trace shows `Get-Config` was called by `Get-Setting`, which was called from the prompt.

## Example script

```powershell
<#
    Day 3 example: a script with a planted bug, for practising with the debugger.

    It should report only the .log files in C:\Lab\Logs older than 30 days,
    with their age. It reports every log file, even new ones. Why?

    Try: set a breakpoint on the "foreach" line (F9 in the ISE, or
    Set-PSBreakpoint -Line), run it, and check $cutoff and $files.
#>
[CmdletBinding()]
param(
    [int]$Days = 30
)

$cutoff = (Get-Date).AddDays($Days)
Write-Debug "Cutoff: $cutoff"

$files = Get-ChildItem -Path C:\Lab\Logs -Filter *.log
Write-Debug "Found $($files.Count) log files"

foreach ($file in $files) {
    if ($file.LastWriteTime -lt $cutoff) {
        [pscustomobject]@{
            Name    = $file.Name
            AgeDays = ((Get-Date) - $file.LastWriteTime).Days
        }
    }
}
```

??? question "Spoiler: the bug"
    `AddDays($Days)` adds 30 days instead of taking them away, so the cutoff is a month in the future and every file looks old. Watching `$cutoff` shows it at once. The fix is `AddDays(-$Days)`.

!!! note "More than one way"
    Three genuinely different ways to see inside a running script:

    - **The debugger** (breakpoints and stepping). Best when you don't know where the problem is yet.
    - **`Write-Debug` and `Write-Verbose`** left in the script. Best for problems that only happen on one server or at 3 a.m., where you can't sit and step.
    - **A transcript** (`Start-Transcript`), which records everything the session printed to a file. Best for a run you need to read afterwards.

!!! info "Automate it"
    `Write-Debug` lines cost nothing when they're off. Leave the useful ones in: the next person to debug the script (often you) gets the values they need just by adding `-Debug`.

## Lab

1. Run `Get-Cutoff` with and without `-Debug`. Then set `$DebugPreference = 'Continue'` and run it without `-Debug`. Set it back to `'SilentlyContinue'` afterwards.
2. Run the stack trace example. Read `ScriptStackTrace` from the bottom up and say which function failed.
3. Run the example script (`C:\Lab\Scripts\day-03-Debug-Me.ps1 -Debug`). What does the debug line say the cutoff is? Fix the bug and run it again.
4. On your lab VM: open the example script in the ISE, put a breakpoint on the `foreach` line, press F5, and look at `$cutoff` and `$files.Count` at the `[DBG]` prompt. Step through two loops with F10.
5. On your lab VM: set a variable breakpoint with `Set-PSBreakpoint -Script .\day-03-Debug-Me.ps1 -Variable cutoff -Mode Write` and run the script. Where does it stop?
6. On your lab VM: find and fix the three planted bugs in `C:\Lab\Scripts\day-03-Three-Bugs.ps1` using only the debugger, no `Write-Host` lines.

## Check yourself

1. What does the `[DBG]` prompt mean?

    ??? question "Answer"
        The script is paused at a breakpoint. You can look at and change variables, then step or continue.

2. What's the difference between F10 and F11?

    ??? question "Answer"
        F10 steps over: it runs the whole line, including any function it calls. F11 steps into the function so you can go through it line by line.

3. When would you use a variable breakpoint instead of a line breakpoint?

    ??? question "Answer"
        When you know a variable ends up wrong but not which line changes it. A variable breakpoint with `-Mode Write` stops on whichever line writes it.

4. How do you read `ScriptStackTrace`?

    ??? question "Answer"
        Bottom to top: the bottom line is where it started, the top line is where it failed.
