# Day 1: Designing automation

**Goal:** design a change script before you write it, so it's safe to run twice, checks before it acts, shows its plan, and can be undone.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### Most failed changes were designed to fail

When a scripted change goes wrong, the code is rarely the problem. The design is: it assumed the file was there, it ran twice and doubled something, it stopped half way and left servers in a mixed state, or nobody could put it back. This month is about building scripts that don't do that. It starts on paper.

Five ideas carry most of the weight.

### 1. Idempotent: safe to run twice

An **idempotent** script gives the same end result however many times you run it. Running it again after a partial failure is then always safe, which is exactly when you'll need to.

```{.powershell .no-try}
# Not idempotent: every run adds another line
Add-Content -Path $config -Value 'LogLevel=Info'

# Idempotent: check the current state, change only what's different
if ((Get-Content -Path $config) -notcontains 'LogLevel=Info') {
    Add-Content -Path $config -Value 'LogLevel=Info'
}
```

The pattern is always **read the current state, compare it to the state you want, change only the difference.** Many cmdlets already work this way: `New-Item -Force` on a folder that exists, `Set-Service -StartupType` to the value it already has.

### 2. Pre-flight checks: refuse early

Before touching anything, check everything the change depends on, and stop with a clear message if any check fails:

- the target exists (file, folder, service, site),
- you can reach every server on the list,
- you have the rights you need,
- there's room on the disk,
- the input looks right (a thumbprint is 40 hex characters, a server name matches your naming pattern).

A failed pre-flight check costs nothing. A failure half way through costs a clean-up.

### 3. Dry run: show what would happen

`-WhatIf` (Month 2) is a dry run. Design for it from the start: every change goes through `ShouldProcess`, so a dry run shows exactly what a real run would do, server by server, file by file.

### 4. Plan, then apply

For bigger changes, split the script in two. The **plan** step works out every change and returns it as objects: server, setting, current value, new value. The **apply** step takes that plan and makes the changes.

```{.powershell .no-try}
$plan = Get-ConfigPlan -ComputerName $servers -Setting 'LogLevel' -Value 'Info'
$plan | Format-Table           # a person reads it
$plan | Invoke-ConfigPlan      # then it runs, exactly as reviewed
```

The plan is the thing you attach to the change ticket and get approved. What runs is exactly what was approved.

### 5. Rollback: know how to undo it

Before you change something, save what was there: copy the file, export the setting, record the old value in the plan. Then undoing it is a known step, not an emergency. If a change can't be undone, the script should say so loudly and ask for confirmation (`ConfirmImpact = 'High'`).

!!! warning "Security"
    A backup of a config file can hold the same secrets as the original. Keep backups next to the original with the same permissions, never in a temp or shared folder, and remove them once the change is confirmed.

### Put it together

A well-designed change script reads like a checklist:

1. Pre-flight checks. Stop if any fail.
2. Build the plan: what's there now, what it will be.
3. Show the plan (and stop here with `-WhatIf`).
4. Back up what will change.
5. Apply, one target at a time, logging each.
6. Verify the end state (Day 4).
7. Report: changed, already right, failed.

## Try it

Make a small config file, then change it the idempotent way.

```powershell
Set-Content -Path C:\Lab\app.config -Value 'Server=LAB-SQL01', 'LogLevel=Debug', 'Timeout=30'

function Set-ConfigValue {
    [CmdletBinding(SupportsShouldProcess)]
    param(
        [Parameter(Mandatory)][string]$Path,
        [Parameter(Mandatory)][string]$Name,
        [Parameter(Mandatory)][string]$Value
    )
    if (-not (Test-Path -Path $Path)) { throw "Pre-flight: $Path doesn't exist." }
    $lines   = Get-Content -Path $Path
    $current = ($lines | Where-Object { $_ -like "$Name=*" }) -replace "^$Name=", ''
    if ($current -eq $Value) { "$Name is already $Value. Nothing to do."; return }
    if ($PSCmdlet.ShouldProcess($Path, "Set $Name from '$current' to '$Value'")) {
        Copy-Item -Path $Path -Destination "$Path.bak"
        $lines -replace "^$Name=.*", "$Name=$Value" | Set-Content -Path $Path
        "Changed $Name from '$current' to '$Value'. Backup: $Path.bak"
    }
}

Set-ConfigValue -Path C:\Lab\app.config -Name LogLevel -Value Info -WhatIf
Set-ConfigValue -Path C:\Lab\app.config -Name LogLevel -Value Info
Set-ConfigValue -Path C:\Lab\app.config -Name LogLevel -Value Info
Get-Content -Path C:\Lab\app.config
```

The third call changes nothing: that's idempotent. Now a failed pre-flight check:

```powershell
Set-ConfigValue -Path C:\Lab\missing.config -Name LogLevel -Value Info
```

## Example script

```powershell
<#
.SYNOPSIS
    Plans a config change across several files, shows the plan, then applies it.

.DESCRIPTION
    Get-ConfigPlan reads each file and returns one row per file: its current
    value, the wanted value and what will happen (Change, NoChange, Missing).
    Invoke-ConfigPlan applies a plan, backing up each file first.
    Nothing changes until the plan is applied, and -WhatIf works on the apply.
#>

function Get-ConfigPlan {
    param(
        [Parameter(Mandatory)][string[]]$Path,
        [Parameter(Mandatory)][string]$Name,
        [Parameter(Mandatory)][string]$Value
    )
    foreach ($file in $Path) {
        if (-not (Test-Path -Path $file)) {
            [pscustomobject]@{ Path = $file; Current = $null; Wanted = $Value; Action = 'Missing' }
            continue
        }
        $current = (Get-Content -Path $file | Where-Object { $_ -like "$Name=*" }) -replace "^$Name=", ''
        $action  = if ($current -eq $Value) { 'NoChange' } else { 'Change' }
        [pscustomobject]@{
            Path    = $file
            Name    = $Name
            Current = $current
            Wanted  = $Value
            Action  = $action
        }
    }
}

function Invoke-ConfigPlan {
    [CmdletBinding(SupportsShouldProcess)]
    param(
        [Parameter(Mandatory, ValueFromPipeline)]
        [object]$Step
    )
    process {
        if ($Step.Action -ne 'Change') { return }     # nothing to do for this file
        if ($PSCmdlet.ShouldProcess($Step.Path, "Set $($Step.Name) to '$($Step.Wanted)'")) {
            Copy-Item -Path $Step.Path -Destination "$($Step.Path).bak"      # rollback point
            (Get-Content -Path $Step.Path) -replace "^$($Step.Name)=.*", "$($Step.Name)=$($Step.Wanted)" |
                Set-Content -Path $Step.Path
            Write-Verbose "Changed $($Step.Path)"
        }
    }
}

# ---- use it ----
Set-Content -Path C:\Lab\web1.config -Value 'LogLevel=Debug'
Set-Content -Path C:\Lab\web2.config -Value 'LogLevel=Info'

$plan = Get-ConfigPlan -Path C:\Lab\web1.config, C:\Lab\web2.config, C:\Lab\web3.config -Name LogLevel -Value Info
$plan | Format-Table -Property Path, Current, Wanted, Action
$plan | Invoke-ConfigPlan -WhatIf
```

!!! note "More than one way"
    Three genuinely different ways to make a change repeatable:

    - **Check, then change** in your own script, as here. Works everywhere, and you control every step.
    - **A tool that only takes the wanted state**, like `Set-Service -StartupType Automatic`, which is already idempotent. Use those first when they exist.
    - **Desired State Configuration (DSC)**, where you describe the end state and Windows makes it so. Powerful, and covered in the optional extras, but heavier than most one-off changes need.

!!! info "Automate it"
    A plan made of objects can go straight into the change ticket with `Export-Csv`, and the same file can be read back later to apply exactly what was approved.

## Lab

1. Run the **Try it** block. Run the last `Set-ConfigValue` line three times and check the file each time.
2. Run the pre-flight failure. Which line stopped it, and what did it change? (Nothing, which is the point.)
3. Dot-source the example script (`. C:\Lab\Scripts\day-01-ConfigPlan.ps1`) so `$plan` and both functions stay. Read the plan table. Which file is `NoChange`, which is `Change`, and which is `Missing`?
4. Apply the plan without `-WhatIf`. Run `Get-ConfigPlan` again: every file that exists should now say `NoChange`.
5. Roll back `web1.config` from its `.bak` file by hand, and run the plan once more.
6. On paper: take your Month 2 config-change script and list every pre-flight check it should make, what its plan rows would hold, and how you'd roll it back.

## Check yourself

1. What does idempotent mean, and why does it matter after a partial failure?

    ??? question "Answer"
        Running it again gives the same end result. After a failure half way, you can simply run it again without doubling or breaking what already worked.

2. Why split a change into plan and apply?

    ??? question "Answer"
        The plan can be read, attached to the ticket and approved, and the apply step runs exactly that plan, with nothing worked out differently at run time.

3. Name three pre-flight checks for a script that edits a config file on many servers.

    ??? question "Answer"
        Any three of: every server answers, the file exists on each, you can write to it, there's a backup location, the new value is valid, the setting exists in the file.

4. Where should a config backup go?

    ??? question "Answer"
        Next to the original, with the same permissions, and removed once the change is confirmed. Never in a temp or shared folder, because it may hold secrets.
