# Day 2: Functions

**Goal:** wrap a job in a named function, give it parameters, and understand what comes out of it and which variables it can see.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### A script inside a script

A **function** is a named block of code you can run like a command. You've been running Microsoft's commands for a month; now you write your own.

```powershell
function Get-DiskFree {
    Get-CimInstance -ClassName Win32_LogicalDisk |
        Select-Object -Property DeviceID, @{ Name = 'FreeGB'; Expression = { [math]::Round($_.FreeSpace / 1GB, 1) } }
}

Get-DiskFree
```

The first part **defines** the function: it teaches PowerShell a new command and runs nothing. The last line **calls** it. Define once, call as often as you like.

Why bother?

- **A name explains the code.** `Get-DiskFree` says what twenty lines do.
- **One fix, every caller.** Fix a bug in the function and every place that uses it is fixed.
- **Small pieces are easy to test.** You can run one function on its own and check its output.

### Name it like a cmdlet

Use an approved verb (`Get-Verb` lists them) and a singular noun: `Get-DiskFree`, `Test-CertExpiry`, `Restart-AppPool`. People will guess what your function does from its name, so make the guess right. A `Get-` function should never change anything.

### Parameters work the same way

A function takes a `param()` block exactly like a script:

```powershell
function Get-OldLog {
    param(
        [string]$Path = 'C:\Lab\Logs',
        [ValidateRange(1, 365)]
        [int]$Days = 30
    )
    Get-ChildItem -Path $Path -Filter *.log |
        Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$Days) }
}

Get-OldLog -Days 40
```

Everything from Day 1 (types, defaults, `Mandatory`, validation, switches) works here unchanged.

### Output is everything left on the pipeline

This is the part that surprises people. A function doesn't just return one thing at the end. **Anything a line produces that isn't captured goes out of the function.**

```powershell
function Get-Total {
    $total = 0
    'Adding up...'          # this text goes out too!
    foreach ($n in 1..4) { $total += $n }
    $total
}

$result = Get-Total
$result     # two things: 'Adding up...' and 10
```

So:

- To send something out, just leave it on its own line, like `$total`.
- To show a message without sending it out, use `Write-Verbose` (Day 3), `Write-Warning` or `Write-Host`.
- To throw away output you don't want, pipe it to `Out-Null`, like `New-Item ... | Out-Null`.

`return` stops the function. `return $total` is the same as `$total` followed by `return`. It doesn't mean "only this goes out".

### Scope: who can see which variable

A function gets its own **scope**. Variables you create inside it vanish when it ends, and changing a variable inside doesn't change one with the same name outside:

```powershell
$server = 'LAB-WEB01'
function Show-Server {
    $server = 'LAB-SQL01'     # a new, local $server
    "Inside: $server"
}
Show-Server
"Outside: $server"           # still LAB-WEB01
```

A function *can read* a variable from outside if it doesn't make its own, but don't rely on that: it hides where the value came from. Pass it in as a parameter instead.

!!! warning "Security"
    Never let a function quietly depend on a variable set somewhere else, like `$cred` or `$servers`. If that variable is ever empty or wrong, the function acts on the wrong thing and nothing tells you. Parameters make every input visible.

### Where functions live

A function only exists in the window where you defined it. Close the window and it's gone. To keep it:

- Put it at the top of the script that uses it, and call it further down.
- Put it in a module (Month 3) so every script can use it.
- Put it in your `$PROFILE` so it loads in every window you open (handy for your own tools, not for shared scripts).

A script has its own scope too. Run one by typing its path and the functions and variables it makes are gone when it ends. To keep them in your window, **dot-source** it: a dot, a space, then the path.

```powershell
C:\Lab\Scripts\day-02-Get-ServerStatus.ps1      # runs, then forgets Get-ServerStatus
. C:\Lab\Scripts\day-02-Get-ServerStatus.ps1    # runs, and Get-ServerStatus stays
Get-ServerStatus
```

Pressing F5 in the ISE runs a script the second way, which is why a function you ran there is still around in the console pane afterwards.

## Try it

```powershell
function Get-DiskFree {
    param([string]$Drive = 'C:')
    Get-CimInstance -ClassName Win32_LogicalDisk |
        Where-Object DeviceID -eq $Drive |
        Select-Object -Property DeviceID, @{ Name = 'FreeGB'; Expression = { [math]::Round($_.FreeSpace / 1GB, 1) } }
}
Get-DiskFree
Get-Command Get-DiskFree
```

```powershell
function Get-Total {
    $total = 0
    'Adding up...'
    foreach ($n in 1..4) { $total += $n }
    $total
}
$result = Get-Total
$result.Count
$result[1]
```

`$result` holds two things, because the text line went out too. Change `'Adding up...'` to `Write-Host 'Adding up...'` and run it again: now `$result.Count` is 1.

```powershell
$server = 'LAB-WEB01'
function Show-Server { $server = 'LAB-SQL01'; "Inside: $server" }
Show-Server
"Outside: $server"
```

## Example script

```powershell
<#
    Day 2 example: one job split into small functions.

    Reads the lab server list, tests each name, and reports which answered.
    Each function does one thing, so each can be tested on its own.
#>

function Get-ServerName {
    # Reads exact server names from a file, skipping blank lines and spaces.
    param(
        [string]$Path = 'C:\Lab\servers.txt'
    )
    Get-Content -Path $Path |
        ForEach-Object { $_.Trim() } |
        Where-Object { $_ -ne '' }
}

function Test-ServerOnline {
    # Returns $true or $false for one server. Only the answer goes out.
    param(
        [Parameter(Mandatory)]
        [string]$ComputerName
    )
    Test-Connection -ComputerName $ComputerName -Count 1 -Quiet
}

function Get-ServerStatus {
    # Builds one result object per server. This is the only function that
    # knows about the others, so the order of work is easy to follow.
    param(
        [string]$Path = 'C:\Lab\servers.txt'
    )
    foreach ($name in Get-ServerName -Path $Path) {
        [pscustomobject]@{
            Server = $name
            Online = Test-ServerOnline -ComputerName $name
        }
    }
}

# ---- the script itself is now one line ----
Get-ServerStatus | Sort-Object -Property Online, Server
```

!!! note "More than one way"
    Two genuinely different ways to reuse code:

    - **A function**, called by name. Best for a job you'll repeat with different inputs.
    - **A script block in a variable**, like `$check = { Test-Connection $args[0] -Count 1 -Quiet }`, run with `& $check 'LAB-WEB01'`. Handy for a short job passed to another command, but it has no name, no help and no proper parameters, so it's harder to read.

!!! info "Automate it"
    Splitting a script into functions is how it stays readable as it grows. The last line of the example says what the whole script does; each function says how one part works.

## Lab

1. Define `Get-DiskFree` from **Try it** and run it. Then run it with `-Drive D:`. What comes back?
2. Run the `Get-Total` example and check `$result.Count`. Change the text line to `Write-Host` and check again.
3. Write a function `Get-StoppedService` that lists services whose `Status` is `Stopped`. Give it a `[string]$Name = '*'` parameter so `Get-StoppedService -Name W*` works.
4. Run the scope example. Then add `$script:server = 'LAB-SQL01'` inside the function and run it again. What changed outside?
5. Run the example script (`C:\Lab\Scripts\day-02-Get-ServerStatus.ps1`). Which server is offline?
6. On your lab VM: split your Month 1 capstone into at least three functions: one to read the list, one to collect from one server, one to write the report.

## Check yourself

1. What's the difference between defining a function and calling it?

    ??? question "Answer"
        Defining teaches PowerShell a new command and runs nothing. Calling runs it, as many times as you like.

2. A function has `"Starting"` on one line and `$result` on the last. What comes out?

    ??? question "Answer"
        Both: the text "Starting" and the value of `$result`. Anything left on the pipeline goes out. Use `Write-Verbose` or `Write-Host` for messages.

3. Why pass a value as a parameter instead of reading a variable set outside the function?

    ??? question "Answer"
        The input is visible where the function is called, can be checked by validation, and can't silently be empty or wrong because of code somewhere else.

4. Which verb fits a function that changes nothing: `Get`, `Set` or `Update`?

    ??? question "Answer"
        `Get`. People assume `Get-` functions are read-only, so keep them that way.
