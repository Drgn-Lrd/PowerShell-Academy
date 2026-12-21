# Session 3: New language features

**Goal:** read and write the shorter syntax PowerShell 7 adds, and run work on many servers at once with `ForEach-Object -Parallel`.

**Time:** about 40 minutes, including the exercise.

## Read

None of these do anything you can't already do in 5.1. They make common jobs shorter, and you'll meet them in scripts written for 7, so you need to read them even if you don't write them yet. A script that uses any of them won't run in 5.1 at all: it fails to parse, before a single line runs.

The lab console is 5.1, so each feature below has the 5.1 way in a Try it block and the PowerShell 7 way next to it, for your lab VM.

### The ternary operator: `? :`

Pick one of two values in one line:

```{.powershell .no-try}
# PowerShell 7
$state = $service.Status -eq 'Running' ? 'OK' : 'DOWN'

# Windows PowerShell 5.1
$state = if ($service.Status -eq 'Running') { 'OK' } else { 'DOWN' }
```

Keep it to short, simple choices. When either side does real work, the `if` reads better.

### Pipeline chain operators: `&&` and `||`

Run the next command only if the last one **succeeded** (`&&`) or only if it **failed** (`||`), going by `$?`:

```{.powershell .no-try}
Test-Path -Path C:\Lab\Notes && Get-ChildItem -Path C:\Lab\Notes
Copy-Item -Path .\web.config -Destination .\web.config.bak || Write-Warning 'Backup failed: stopping.'
```

They're handy at the prompt and for native programs (`git`, `robocopy`), where "success" means exit code 0. In scripts, `try`/`catch` is still clearer for anything that matters, because `$?` only says whether the last command reported an error.

### Null-coalescing: `??` and `??=`

Use a fallback when something is `$null`:

```{.powershell .no-try}
$owner = $site.Owner ?? 'unknown'          # $site.Owner, or 'unknown' if it's $null
$config.Timeout ??= 30                     # set it to 30 only if it's $null
```

Only `$null` counts: an empty string or `0` is kept, which is different from `if (-not $x)`.

### Null-conditional member access: `?.` and `?[]`

Read a property or index only if the thing isn't `$null`, instead of getting an error or a wrong answer:

```{.powershell .no-try}
${binding}?.CertificateHash          # $null if $binding is $null, no error
${servers}?[0]
```

The braces around the variable name are needed, because `?` is allowed in variable names.

### `ForEach-Object -Parallel`

The biggest change for admins. Each script block runs in its own runspace, several at a time:

```{.powershell .no-try}
$servers | ForEach-Object -Parallel {
    [pscustomobject]@{
        Server = $_
        Online = Test-Connection -TargetName $_ -Count 1 -Quiet
    }
} -ThrottleLimit 10
```

What to know:

- **`-ThrottleLimit`** is how many run at once (the default is 5).
- **Each block is separate.** Variables from your script aren't visible inside it unless you use `$using:`, like remoting: `$using:Port`.
- **Output comes back in the order it finishes**, not the order you sent it. Sort it, or include the server name in each object (as above) so the order doesn't matter.
- **It has a cost.** Starting a runspace takes time, so it's slower for quick work on a few items and faster for slow work (network checks, waiting on remote servers) on many.
- **It's not a replacement for `Invoke-Command`**, which already runs on many computers at once (32 by default) and runs the work *on* each server. `-Parallel` runs the work *here*, several at a time.

### Errors are easier to read

PowerShell 7 shows errors in a shorter form by default (`$ErrorView = 'ConciseView'`), and `Get-Error` shows everything about the last error, including the inner exceptions that 5.1 makes you dig for.

!!! example "Three ways"
    Checking many servers at once:

    - **`Invoke-Command -ComputerName`:** runs on each server, in parallel, works in 5.1 and 7. The first choice when the work belongs on the server.
    - **`Start-Job` / `Start-ThreadJob`:** background jobs, works in 5.1 (ThreadJob may need installing there), more code to collect results.
    - **`ForEach-Object -Parallel`:** PowerShell 7 only, simplest for work that runs from here, like checks over the network.

!!! info "Automate it"
    A morning check over many servers that takes minutes one at a time can take seconds with `-Parallel` or `Invoke-Command`. Measure both with `Measure-Command` before you choose.

!!! warning "Security"
    Running many at once also means doing damage many times at once. Test a parallel change on one server first, then a few, then the rest, and keep `-ThrottleLimit` modest for anything that changes state.

## Try it

The lab console is 5.1, so try the 5.1 way of each feature here, and the PowerShell 7 way on your lab VM.

The ternary operator, the 5.1 way:

```powershell
$service = Get-Service -Name Spooler
$state = if ($service.Status -eq 'Running') { 'OK' } else { 'DOWN' }
$state
```

Null-coalescing, the 5.1 way:

```powershell
$site = [pscustomobject]@{ Name = 'LabApp'; Owner = $null }
$owner = if ($null -ne $site.Owner) { $site.Owner } else { 'unknown' }
$owner
```

Pipeline chaining, the 5.1 way:

```powershell
if (Test-Path -Path C:\Lab\Logs) { Get-ChildItem -Path C:\Lab\Logs | Select-Object -First 3 }
```

Many servers at once, the way that works in both, and timed:

```powershell
Measure-Command {
    Invoke-Command -ComputerName LAB-WEB01, LAB-WEB02, LAB-SQL01 -ScriptBlock { Get-Service -Name WinRM }
} | Select-Object -Property TotalSeconds
```

## Exercise

On your lab VM, in PowerShell 7:

1. Rewrite the three 5.1 examples in Try it with `? :`, `??` and `&&`. Check each gives the same answer.
2. Write a loop that runs `Test-Connection -TargetName $_ -Count 1 -Quiet` against a list of lab servers, one at a time, and time it with `Measure-Command`.
3. Rewrite it with `ForEach-Object -Parallel` and time it again. Try `-ThrottleLimit` 2, 5 and 10.
4. Pass a port number into the parallel block with `$using:` and test it with `Test-NetConnection -ComputerName $_ -Port $using:Port`.
5. Write down which you'd use for a daily check of your servers, and why: `-Parallel`, `Invoke-Command`, or a plain loop.

## Check yourself

1. What happens if you run a script that uses `??` in Windows PowerShell 5.1?

    ??? question "Answer"
        It fails to parse, so none of the script runs.

2. What does `$a ?? 'x'` return when `$a` is an empty string?

    ??? question "Answer"
        The empty string. Only $null triggers the fallback.

3. How do you use a variable from your script inside a `ForEach-Object -Parallel` block?

    ??? question "Answer"
        With $using:, for example $using:Port, as in remoting.

4. When is `Invoke-Command` a better choice than `-Parallel`?

    ??? question "Answer"
        When the work belongs on each server: it runs there, in parallel, and works in 5.1 and 7.
