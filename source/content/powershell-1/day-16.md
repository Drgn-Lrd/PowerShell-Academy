# Day 16: Loops

**Goal:** repeat work for every item in a list, and pick the right kind of loop.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### foreach: once per item in a list

```powershell
$servers = Get-Content C:\Lab\servers.txt
foreach ($server in $servers) {
    "Checking $server"
}
```

Read it as: *for each server in the list of servers, do this.* Inside the `{ }`, `$server` holds the current name. You pick that name; make it the singular of the list's name.

### ForEach-Object: once per item in a pipeline

```powershell
Get-Content C:\Lab\servers.txt | ForEach-Object {
    "Checking $_"
}
```

Same result. The difference:

| | `foreach` statement | `ForEach-Object` |
| --- | --- | --- |
| Works on | A list you already have in a variable | Objects flowing down a pipeline |
| Current item | Your own name, like `$server` | `$_` |
| Best for | Scripts, readable multi-line work | One-liners and long pipelines, where items arrive one at a time |

### for: counting

```powershell
for ($i = 1; $i -le 5; $i++) {
    "Attempt $i"
}
```

Three parts: start (`$i = 1`), keep going while (`$i -le 5`), and after each pass (`$i++` adds one). Useful when you need the number itself.

### while and do/until: until something changes

```powershell
# Wait (up to about a minute) for a service to start
$tries = 0
while ((Get-Service -Name Spooler).Status -ne 'Running' -and $tries -lt 12) {
    Start-Sleep -Seconds 5
    $tries++
}
```

Always give a `while` loop a way out, like a try counter. A loop waiting for something that never happens runs forever.

### break and continue

- `continue` skips to the next item.
- `break` leaves the loop completely.

```powershell
foreach ($server in $servers) {
    if ($server -like '*FAKE*') { continue }   # skip test names
    "Working on $server"
}
```

!!! note "More than one way"
    Three different ways to repeat work over a list: the `foreach` statement, the `ForEach-Object` command, and the `.ForEach()` method (`$servers.ForEach({ "Checking $_" })`), which works on a list you already have without using the pipeline. They behave differently with very large lists and in pipelines, but all three get the job done.

!!! tip "Same command, different spelling"
    `%` and `foreach` (in a pipeline) are aliases for `ForEach-Object`. So `$servers | % { $_ }` is the same as `$servers | ForEach-Object { $_ }`.

## Try it

```powershell
foreach ($n in 1..3) { "Number $n" }
1..3 | ForEach-Object { "Number $_" }
foreach ($svc in Get-Service -Name Spooler, W32Time) { "$($svc.Name) is $($svc.Status)" }
```

`1..3` is a quick way to make the list 1, 2, 3.

## Example script

```powershell
<#
    Day 16 example: can we reach every server on the list?

    For each exact name in servers.txt:
      - ping it once (Test-Connection -Quiet returns True or False)
      - record the result
    Then show a table and a count of failures.
#>

$servers = Get-Content -Path 'C:\Lab\servers.txt' |
    ForEach-Object { $_.Trim() } |
    Where-Object { $_ -ne '' }

# An empty array to collect one result row per server.
$results = @()

foreach ($server in $servers) {
    # Show progress so a long list doesn't look frozen.
    Write-Output "Pinging $server ..."

    # -Count 1 sends one ping. -Quiet gives back just True/False.
    $reachable = Test-Connection -ComputerName $server -Count 1 -Quiet

    # Add a row for this server.
    $results += [PSCustomObject]@{
        Server    = $server
        Reachable = $reachable
        Checked   = Get-Date -Format 'HH:mm:ss'
    }
}

# Show every server, failures first.
$results | Sort-Object Reachable, Server | Format-Table -AutoSize

# And a one-line summary.
$failed = @($results | Where-Object { -not $_.Reachable })
Write-Output "$($results.Count) servers checked, $($failed.Count) not reachable."
```

!!! note "More than one way"
    A ping only proves the machine answers pings. Firewalls often block ping on servers that are perfectly healthy. Other checks: `Test-NetConnection -ComputerName LAB-WEB01 -Port 443` tests a specific port, and `Test-WSMan LAB-WEB01` tests PowerShell remoting (Day 19).

## Lab

1. Write a `foreach` that prints "Server: name" for every line of `servers.txt`.
2. Write the same thing with `ForEach-Object`.
3. Use a `for` loop to print "Attempt 1" to "Attempt 5".
4. Run the example script. `LAB-FAKE99` should show as not reachable.
5. Add a `continue` so names containing `FAKE` are skipped, and print "Skipped name" for them instead.
6. Change the script to use `Test-NetConnection -ComputerName $server -Port 3389 -InformationLevel Quiet` (Remote Desktop port). Do the results change?

## Check yourself

1. When would you use `ForEach-Object` instead of `foreach`?

    ??? question "Answer"
        In a pipeline, where objects arrive one at a time, or in a quick one-liner.

2. Why should a `while` loop have a try counter or time limit?

    ??? question "Answer"
        If the thing it's waiting for never happens, it would run forever.

3. What's the difference between `break` and `continue`?

    ??? question "Answer"
        `continue` skips to the next item. `break` stops the loop entirely.
