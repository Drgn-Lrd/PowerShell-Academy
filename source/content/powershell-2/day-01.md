# Day 1: Scripts that take input

**Goal:** turn a script with values typed into it into one that takes them as parameters, with defaults and checks, so anyone can run it safely.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### The problem with settings at the top

Your Month 1 capstone started with a settings block:

```powershell
$serverFile = 'C:\Lab\servers.txt'
$warnDays   = 60
```

That works for you. But the next person who wants a 30-day warning has to open the script and edit it, and an edited script is a different script: nobody can be sure what else changed. A **parameter** lets them pass the value in when they run it, and leaves the script untouched.

### param()

A `param()` block, at the very top of a script, lists the values the script accepts. Each one is a variable:

```powershell
param(
    [string]$ServerFile = 'C:\Lab\servers.txt',
    [int]$WarnDays = 60
)
"Reading $ServerFile, warning at $WarnDays days"
```

Run it with no parameters and you get the defaults. Run it with `-WarnDays 30` and `$WarnDays` is 30 for that run. The names become the parameter names, so pick them the way cmdlets do: a capital at the start of each word, and a noun that says what it holds.

Three things make parameters safe for other people:

1. **Types.** `[int]` means the value must be a whole number. `-WarnDays abc` fails before your script runs a single line, with a message that names the parameter.
2. **Defaults.** `= 60` is what you get when nobody passes a value. Pick the safest sensible value.
3. **Validation.** Attributes on the line above a parameter check the value before the script starts.

### Mandatory parameters

Some values have no safe default. Mark them mandatory:

```{.powershell .no-try}
param(
    [Parameter(Mandatory)]
    [string]$ComputerName
)
```

If someone leaves it out, PowerShell stops and asks for it. In a script that runs unattended, that prompt would wait forever, so mandatory is for things a person runs by hand.

### Validation attributes

These sit above the parameter and check the value as it comes in:

| Attribute | Checks that the value... |
| --- | --- |
| `[ValidateSet('Web','Sql')]` | is one of the listed values (and Tab offers them) |
| `[ValidateRange(1, 365)]` | is a number between the two limits |
| `[ValidateNotNullOrEmpty()]` | isn't empty |
| `[ValidatePattern('^LAB-')]` | matches a regular expression (Month 3 goes deeper) |
| `[ValidateScript({ Test-Path $_ })]` | makes the script block return True; `$_` is the value |

A bad value stops the script with a message that names the parameter and the rule it broke. That's much better than a script that starts, gets half way, and fails on server six.

!!! warning "Security"
    Validation is your first defense against a typo doing damage. A script that deletes logs older than `-Days` should refuse `-Days 0`, which would mean "everything". `[ValidateRange(7, 365)]` makes that mistake impossible.

### Switches

A `[switch]` parameter is on or off. It takes no value: you either add it or you don't.

```powershell
param(
    [switch]$IncludeStopped
)
if ($IncludeStopped) { 'Showing stopped services too' }
```

Run with `-IncludeStopped` and it's `$true`; leave it off and it's `$false`. Cmdlets use switches the same way, like `-Recurse` and `-Force`.

### Reading other people's param blocks

You'll see the same thing written in several styles. These are all one optional string parameter:

```powershell
param([string]$Path)
param([Parameter()][string]$Path)
param(
    [Parameter(Mandatory = $false)]
    [string]
    $Path
)
```

`Mandatory`, `Mandatory = $true` and `Mandatory=$True` all mean the same, too.

!!! tip "Same command, different spelling"
    `[Parameter(Mandatory)]` and `[Parameter(Mandatory = $true)]` are the same attribute. Older scripts use the long form; newer ones use the short form. Write either, but recognize both.

## Try it

Make a small script in the lab and run it with different values. The first block writes the script file; the lines after it run it.

```powershell
@'
param(
    [ValidateRange(1, 90)]
    [int]$Days = 7,

    [ValidateSet('Logs', 'Reports')]
    [string]$Folder = 'Logs'
)
"Looking in C:\Lab\$Folder for files older than $Days days"
Get-ChildItem -Path "C:\Lab\$Folder" -File |
    Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$Days) }
'@ | Set-Content -Path C:\Lab\Scripts\Get-OldFile.ps1

C:\Lab\Scripts\Get-OldFile.ps1
C:\Lab\Scripts\Get-OldFile.ps1 -Days 30 -Folder Logs
C:\Lab\Scripts\Get-OldFile.ps1 -Days 400
C:\Lab\Scripts\Get-OldFile.ps1 -Folder Temp
```

The last two fail on purpose. Read each message: it names the parameter, the value and the rule.

```powershell
Get-Help C:\Lab\Scripts\Get-OldFile.ps1
```

Even with no comment-based help, `Get-Help` shows the parameters a script takes.

## Example script

```powershell
<#
.SYNOPSIS
    Lists files older than a number of days in one folder.

.DESCRIPTION
    Read-only. Shows the name, size and age of every file older than -Days
    in -Path, oldest first. Use it to see what a clean-up would remove
    before you remove anything.

.PARAMETER Path
    The folder to look in. It must already exist. Default: C:\Lab\Logs.

.PARAMETER Days
    How old a file must be to count, from 1 to 365. Default 30.

.PARAMETER Filter
    Which files to look at, like *.log. Default: every file.

.EXAMPLE
    .\day-01-Get-OldFile.ps1 -Path C:\Lab\Logs -Days 30 -Filter *.log
#>
param(
    # The folder must exist: the check runs before anything else.
    [ValidateScript({ Test-Path -Path $_ -PathType Container })]
    [string]$Path = 'C:\Lab\Logs',

    # A range stops a slip like -Days 0, which would match everything.
    [ValidateRange(1, 365)]
    [int]$Days = 30,

    [ValidateNotNullOrEmpty()]
    [string]$Filter = '*'
)

# Work out the cutoff once, not once per file.
$cutoff = (Get-Date).AddDays(-$Days)

Get-ChildItem -Path $Path -Filter $Filter -File |
    Where-Object { $_.LastWriteTime -lt $cutoff } |
    Sort-Object -Property LastWriteTime |
    Select-Object -Property Name,
        @{ Name = 'SizeKB';  Expression = { [math]::Round($_.Length / 1KB, 1) } },
        @{ Name = 'AgeDays'; Expression = { ((Get-Date) - $_.LastWriteTime).Days } }
```

!!! note "More than one way"
    Three genuinely different ways to get a value into a script:

    - **Parameters**, as here. Best for anything a person or another script chooses each run.
    - **A settings file**, read with `Import-Csv` or `Get-Content`. Best when there are many values or they change rarely, like a server list.
    - **`Read-Host`**, which asks a question while the script runs. Handy for a quick interactive tool, but a scheduled task can't answer it.

!!! info "Automate it"
    A script with parameters is one you can schedule. The same file runs as `-Days 30` every night and `-Days 7` when someone checks by hand, and nobody edits it to make that happen.

## Lab

1. Run the **Try it** script with no parameters, then with `-Days 30`, then with `-Folder Reports`.
2. Try `-Days 0` and `-Days abc`. Compare the two error messages: which part of each tells you what went wrong?
3. Add a `[switch]$Newest` parameter to `Get-OldFile.ps1`. When it's set, sort newest first instead of oldest first.
4. Run the example script (`C:\Lab\Scripts\day-01-Get-OldFile.ps1`) on `C:\Lab\Logs`, then on a folder that doesn't exist. Which line stopped it?
5. On your lab VM: take your Month 1 capstone script and turn its settings block into a `param()` block. Give `-WarnDays` a `[ValidateRange()]` and `-ServerFile` a `[ValidateScript()]` that checks the file exists.

## Check yourself

1. Where does a `param()` block have to go in a script?

    ??? question "Answer"
        At the top, before any other code. Only comments, comment-based help and `[CmdletBinding()]` may come before it.

2. What's the difference between `[int]$Days = 30` and `[Parameter(Mandatory)][int]$Days`?

    ??? question "Answer"
        The first is optional and is 30 when nobody passes it. The second has no default: PowerShell asks for it if it's left out.

3. Why is `[ValidateRange(7, 365)]` a safety feature on a delete script?

    ??? question "Answer"
        It refuses a value like 0 or 1 that would select far more files than anyone meant to delete, before the script runs a single line.

4. How do you turn a `[switch]` parameter on?

    ??? question "Answer"
        Add it to the command, with no value: `-IncludeStopped`. Leaving it off means `$false`.
