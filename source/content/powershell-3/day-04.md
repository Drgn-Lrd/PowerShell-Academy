# Day 4: Proving it worked

**Goal:** after every change, read the real state back from each server and report pass or fail by name, so "done" means checked, not assumed.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### "No errors" isn't proof

A change script that finished without red text tells you the commands ran. It doesn't tell you the result is right. The service you started may have stopped again a second later. The config file you wrote may be overwritten by the app on its next start. The certificate you bound may not be the one the site serves.

**Verification** means reading the state back, separately from the change, and comparing it with what you wanted. It answers the only question that matters at close-out: *is every named server now in the right state?*

### Test- functions: one question, a clear answer

Write verification as its own function, named with the `Test-` verb. A `Test-` function:

- **changes nothing**, so it's safe to run any time, before or after a change, as often as you like;
- **returns one result per target**, with the target's name in it;
- **says pass or fail plainly** (`$true`/`$false`, or a `Result` of `Pass`/`Fail`), plus the actual value so a failure explains itself.

```powershell
function Test-ServiceRunning {
    param(
        [Parameter(Mandatory)][string[]]$Name
    )
    foreach ($n in $Name) {
        $svc = Get-Service -Name $n -ErrorAction SilentlyContinue
        [pscustomobject]@{
            Service = $n
            Wanted  = 'Running'
            Actual  = if ($svc) { $svc.Status } else { 'Not found' }
            Result  = if ($svc.Status -eq 'Running') { 'Pass' } else { 'Fail' }
        }
    }
}
```

Return objects, not text. Objects can be filtered (`Where-Object Result -eq 'Fail'`), counted, and exported to the ticket.

### Before and after

The strongest proof is a comparison: take a **snapshot** of the state before the change, the same snapshot after, and compare them. `Compare-Object` shows exactly what's different:

```powershell
$before = Get-Service | Select-Object -Property Name, Status
# ... make the change ...
$after  = Get-Service | Select-Object -Property Name, Status
Compare-Object -ReferenceObject $before -DifferenceObject $after -Property Name, Status
```

`<=` means only in the first set (before), `=>` only in the second (after). A change that touched three services should show three pairs, and nothing else. Anything else is a side effect you didn't plan.

Save snapshots with `Export-Csv` or `Export-Clixml` so you can compare against them later, or attach them to the ticket.

### Verify by exact name

Report every server on the list, by name, including the ones that couldn't be checked. A summary like "18 passed" hides the two that weren't checked at all. The list of names is the checklist; the verification fills in a result next to each one.

!!! warning "Security"
    Verification should need fewer rights than the change. Run it with read-only access where you can, so it can never "fix" something by accident while it checks.

!!! tip "Same command, different spelling"
    `diff` and `compare` are aliases for `Compare-Object`, and `-Ref`/`-Dif` are common short forms of its parameters. In older scripts you'll see `Compare-Object $a $b`, with both passed by position.

## Try it

```powershell
function Test-ServiceRunning {
    param([Parameter(Mandatory)][string[]]$Name)
    foreach ($n in $Name) {
        $svc = Get-Service -Name $n -ErrorAction SilentlyContinue
        $actual = if ($svc) { $svc.Status } else { 'Not found' }
        $result = if ($actual -eq 'Running') { 'Pass' } else { 'Fail' }
        [pscustomobject]@{ Service = $n; Wanted = 'Running'; Actual = $actual; Result = $result }
    }
}
Test-ServiceRunning -Name Spooler, W32Time, wuauserv, NoSuchService
```

Now a before-and-after comparison:

```powershell
$before = Get-Service | Select-Object -Property Name, Status
Stop-Service -Name Spooler
Start-Service -Name wuauserv
$after = Get-Service | Select-Object -Property Name, Status
Compare-Object -ReferenceObject $before -DifferenceObject $after -Property Name, Status
```

## Example script

```powershell
<#
.SYNOPSIS
    Verifies that every listed server has the wanted services running and
    enough free space, and reports pass or fail per server, by name.

.DESCRIPTION
    Read-only. One row per server and check. Servers that can't be reached
    are reported as "Not checked", never left out.
#>
function Test-ServerBaseline {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory, ValueFromPipeline)]
        [string[]]$ComputerName,

        [string[]]$Service = @('W32Time', 'WinRM'),

        [int]$MinFreeGB = 10
    )
    process {
        foreach ($server in $ComputerName) {
            if (-not (Test-Connection -ComputerName $server -Count 1 -Quiet)) {
                [pscustomobject]@{ Server = $server; Check = 'Reachable'; Actual = 'No answer'; Result = 'Not checked' }
                continue
            }
            foreach ($s in $Service) {
                $svc = Get-Service -Name $s -ErrorAction SilentlyContinue
                $state = if ($svc) { [string]$svc.Status } else { 'Not found' }
                $result = if ($state -eq 'Running') { 'Pass' } else { 'Fail' }
                [pscustomobject]@{ Server = $server; Check = "$s running"; Actual = $state; Result = $result }
            }
            $disk = Get-CimInstance -ClassName Win32_LogicalDisk
            $free = [math]::Round($disk.FreeSpace / 1GB, 1)
            $result = if ($free -ge $MinFreeGB) { 'Pass' } else { 'Fail' }
            [pscustomobject]@{ Server = $server; Check = "C: over $MinFreeGB GB free"; Actual = "$free GB"; Result = $result }
        }
    }
}

$results = Get-Content -Path C:\Lab\servers.txt | Test-ServerBaseline
$results | Format-Table -AutoSize
$results | Group-Object -Property Result | Select-Object -Property Name, Count
```

!!! note "More than one way"
    Three genuinely different ways to prove a change:

    - **A `Test-` function** that checks the wanted state directly. Best when you know exactly what "right" looks like.
    - **Before and after snapshots** compared with `Compare-Object`. Best for catching side effects you didn't expect.
    - **The monitoring system** (like SolarWinds) going green. Useful confirmation, but it checks on its own schedule and only what it was set up to watch, so it backs up your own check rather than replacing it.

!!! info "Automate it"
    Run the same `Test-` function before the change (to show the problem), after it (to prove the fix), and on a schedule afterwards (to catch drift). One function, three uses.

## Lab

1. Run `Test-ServiceRunning` from **Try it**. Which rows fail, and does each one say why?
2. Run the before-and-after block. How many rows does `Compare-Object` show for each service that changed?
3. Start Spooler again, take a new `$after`, and compare it with `$before`. What's left?
4. Dot-source the example script (`. C:\Lab\Scripts\day-04-Test-ServerBaseline.ps1`) so `$results` stays for step 5. Which server is "Not checked"? Why is it in the report at all?
5. Export the results with `Export-Csv C:\Lab\Reports\baseline.csv -NoTypeInformation` and read them back with `Import-Csv`. This is what you'd attach to the ticket.
6. On your lab VM: write a `Test-` function for one setting your Month 2 config-change script sets, and run it before and after the change.

## Check yourself

1. Why isn't "the script ran without errors" proof that a change worked?

    ??? question "Answer"
        It only shows the commands ran. The result could still be wrong, undone a moment later, or overwritten. Proof means reading the real state back.

2. What three things should every row from a `Test-` function hold?

    ??? question "Answer"
        Which target and check it is, the actual value found, and a clear pass or fail.

3. What do `<=` and `=>` mean in `Compare-Object` output?

    ??? question "Answer"
        `<=` is only in the reference (first, before) set; `=>` is only in the difference (second, after) set.

4. Why report unreachable servers instead of skipping them?

    ??? question "Answer"
        Because the list of names is the checklist. A server left out of the report looks done when it was never checked.
