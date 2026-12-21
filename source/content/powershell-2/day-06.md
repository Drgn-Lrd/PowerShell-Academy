# Day 6: Errors, part 2

**Goal:** catch errors with `try`, `catch` and `finally`, stop on purpose with `throw`, and write error messages that say which server failed and what to do next.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### try and catch

Day 5 showed the two kinds of error. Today you handle them. Put the risky code in a `try` block. If anything in it throws a **terminating** error, PowerShell jumps straight to the `catch` block:

```powershell
try {
    Get-Item -Path C:\Nope -ErrorAction Stop
    'This line never runs'
}
catch {
    "Couldn't read the folder: $($_.Exception.Message)"
}
```

Inside `catch`, `$_` is the error record, the same object you read with `$Error[0]` yesterday. `$_.Exception.Message` is the message, and `$_.TargetObject` is often the thing it was working on.

!!! warning "Security"
    `catch` only sees terminating errors. Most cmdlet errors are non-terminating, so without `-ErrorAction Stop` the error shows, the script carries on, and your `catch` never runs. Every `try` block around a cmdlet needs `-ErrorAction Stop` (or `$ErrorActionPreference = 'Stop'` at the top of the script).

### finally

A `finally` block runs whether the `try` worked or not. Use it for clean-up that must happen either way, like stopping a transcript or closing a session:

```powershell
try {
    'Working...'
    Get-Item -Path C:\Nope -ErrorAction Stop
}
catch {
    "Failed: $($_.Exception.Message)"
}
finally {
    'Clean-up runs every time'
}
```

### Catching one kind of error

You can have several `catch` blocks, each for one type of exception, then a plain `catch` for everything else. PowerShell uses the first one that fits:

```powershell
try {
    Get-Item -Path C:\Nope -ErrorAction Stop
}
catch [System.Management.Automation.ItemNotFoundException] {
    'Not there. Check the path.'
}
catch {
    "Something else went wrong: $($_.Exception.Message)"
}
```

To find an error's type, make it happen once and look: `$Error[0].Exception.GetType().FullName`.

### throw: stop on purpose

`throw` makes your own terminating error. Use it when carrying on would do damage, like changing files when the list of files is empty:

```powershell
$files = @()
if ($files.Count -eq 0) {
    throw 'No config files found in C:\Lab\Config. Nothing was changed. Check the path and run it again.'
}
```

### Error messages people can act on

The person reading your error may be you at 2 AM, or a colleague who has never seen the script. A good message answers three questions:

1. **Which one?** Name the exact server, file or account.
2. **What happened?** In words, plus the original message.
3. **What next?** One thing to check or try.

| Weak | Strong |
| --- | --- |
| `Error!` | `LAB-FAKE99: couldn't connect with WinRM. Check the name in servers.txt, then run Test-WSMan LAB-FAKE99.` |
| `Failed to update` | `web2.config: the LogLevel line wasn't found, so nothing was changed in that file.` |

### One bad server shouldn't stop the run

Put the `try` **inside** the loop, so a failure on one server is caught, recorded, and the loop moves on to the next:

```powershell
$results = foreach ($server in 'LAB-WEB01', 'LAB-FAKE99', 'LAB-SQL01') {
    try {
        $os = Invoke-Command -ComputerName $server -ScriptBlock { (Get-CimInstance -ClassName Win32_OperatingSystem).Caption } -ErrorAction Stop
        [pscustomobject]@{ Server = $server; Status = 'OK'; Detail = $os }
    }
    catch {
        [pscustomobject]@{ Server = $server; Status = 'Failed'; Detail = 'No WinRM connection. Run Test-WSMan ' + $server }
    }
}
$results
```

Every server gets a row, including the one that failed, so the report can't quietly leave a server out.

!!! tip "Same command, different spelling"
    `trap { ... }` is an older way to catch errors for a whole script or function. You'll see it in old scripts. `try`/`catch` is clearer about which lines it covers, so write that.

## Try it

```powershell
try {
    Get-Item -Path C:\Nope -ErrorAction Stop
}
catch {
    "Caught it: $($_.Exception.Message)"
}
```

Now take away `-ErrorAction Stop` and run it again. The catch block doesn't run: the error is non-terminating.

```powershell
try {
    Get-Item -Path C:\Nope
}
catch {
    'You will not see this line'
}
```

```powershell
try {
    Get-Item -Path C:\Nope -ErrorAction Stop
}
catch [System.Management.Automation.ItemNotFoundException] {
    "Not found: $($_.TargetObject)"
}
finally {
    'finally ran'
}
```

```powershell
function Test-Folder {
    param([string]$Path)
    if (-not (Test-Path -Path $Path)) {
        throw "$Path doesn't exist. Create it or pick another folder, then run Test-Folder again."
    }
    "$Path is there"
}
Test-Folder -Path C:\Lab
Test-Folder -Path C:\Lab\Missing
```

## Example script

```powershell
<#
    Day 6 example: a remote inventory that keeps going when a server fails.

    For each server in C:\Lab\servers.txt it asks for the OS name and the
    last boot time. A server that can't be reached still gets a row, with
    a message that says what to check next.
#>

$servers = Get-Content -Path C:\Lab\servers.txt | Where-Object { $_.Trim() }

$results = foreach ($server in $servers) {
    $server = $server.Trim()
    try {
        # -ErrorAction Stop makes a connection failure terminating,
        # so the catch block below sees it.
        $info = Invoke-Command -ComputerName $server -ErrorAction Stop -ScriptBlock {
            $os = Get-CimInstance -ClassName Win32_OperatingSystem
            [pscustomobject]@{ OS = $os.Caption; LastBoot = $os.LastBootUpTime }
        }
        [pscustomobject]@{
            Server   = $server
            Status   = 'OK'
            OS       = $info.OS
            LastBoot = $info.LastBoot
            Next     = ''
        }
    }
    catch {
        # Which server, what happened, what to do next.
        [pscustomobject]@{
            Server   = $server
            Status   = 'Failed'
            OS       = ''
            LastBoot = $null
            Next     = "Check the name, then run: Test-WSMan $server"
        }
        Write-Warning "${server}: $($_.Exception.Message)"
    }
}

$results | Format-Table -Property Server, Status, OS, Next -AutoSize
"$(@($results | Where-Object Status -eq 'Failed').Count) of $($results.Count) servers failed."
```

!!! note "More than one way"
    Two genuinely different ways to keep going past a bad server:

    - **`try`/`catch` inside the loop**, as in the example: you choose exactly what each failure produces.
    - **One `Invoke-Command` for all the servers** with `-ErrorAction SilentlyContinue -ErrorVariable failed`, then list `$failed.TargetObject`. Faster for a long list (Day 15 does this), but you get less control over each failure.

!!! info "Automate it"
    A script that runs on a schedule has nobody watching. Make every failure produce a row or a log line with the server name, so the morning report shows it. Day 7 adds the log.

## Lab

1. Run the first **Try it** block, then the same block without `-ErrorAction Stop`. Explain in one sentence why the second one never reaches `catch`.
2. Make `Get-Item C:\Nope -ErrorAction Stop` fail once, then find its type with `$Error[0].Exception.GetType().FullName`.
3. Run `Test-Folder` from **Try it** on a folder that exists and one that doesn't. Rewrite its message so it names one thing to check.
4. Run the example script (`C:\Lab\Scripts\day-06-Get-RemoteInventory.ps1`). Which server failed, and what does its row tell you to do next?
5. Add a `finally` block to the example that writes `Inventory finished at` and the time.
6. On your lab VM: wrap the remote part of your capstone in `try`/`catch` so one dead server doesn't stop the run.

## Check yourself

1. Why does a `try` block around `Get-Item C:\Nope` not catch anything unless you add `-ErrorAction Stop`?

    ??? question "Answer"
        `Get-Item`'s "not found" error is non-terminating, and `catch` only sees terminating errors. `-ErrorAction Stop` turns it into a terminating one.

2. When does a `finally` block run?

    ??? question "Answer"
        Every time: after the `try` block if it worked, or after the `catch` block if it didn't.

3. Where should the `try` go so one bad server doesn't stop the whole loop?

    ??? question "Answer"
        Inside the loop, around the work for one server. Then the `catch` records that server and the loop carries on with the next.

4. What three things should a good error message say?

    ??? question "Answer"
        Which server or file it was, what happened, and what to check or try next.
