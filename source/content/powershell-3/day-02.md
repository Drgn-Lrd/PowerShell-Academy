# Day 2: Advanced parameters

**Goal:** design parameters that guide people to the right input: parameter sets for "either this or that", tighter validation, binding by property name, and Tab completion for your own values.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### Parameter sets: either this or that

Some commands take one kind of input *or* another, never both. `Get-Service` takes `-Name` or `-DisplayName`. Your functions can do the same with **parameter sets**:

```powershell
function Get-LabCert {
    [CmdletBinding(DefaultParameterSetName = 'ByThumbprint')]
    param(
        [Parameter(Mandatory, ParameterSetName = 'ByThumbprint')]
        [string]$Thumbprint,

        [Parameter(Mandatory, ParameterSetName = 'BySubject')]
        [string]$Subject
    )
    "Using the $($PSCmdlet.ParameterSetName) set"
}
```

- Each parameter says which set it belongs to. One with no `ParameterSetName` belongs to every set.
- PowerShell picks the set from the parameters you give. `$PSCmdlet.ParameterSetName` tells your code which one it was.
- `DefaultParameterSetName` decides when the parameters given fit more than one set.
- Giving parameters from two sets at once is an error, which is exactly what you want: "use one or the other" is enforced for you.

`Get-Help` shows each set as its own SYNTAX line, just like a cmdlet.

### Validation that explains itself

Month 2 introduced the validation attributes. Three are worth a closer look:

```{.powershell .no-try}
[ValidateSet('Web', 'Sql', 'App')]                 # a fixed list; Tab offers the values
[ValidatePattern('^LAB-[A-Z]+\d{2}$')]             # must match a regular expression
[ValidateScript({ Test-Path -Path $_ -PathType Leaf })]   # any test you can write
```

`ValidateScript` is the most flexible, but its error message just says the script "did not return True". When the rule isn't obvious, `throw` your own message from inside it:

```{.powershell .no-try}
[ValidateScript({
    if ($_ -match '^[0-9A-F]{40}$') { $true }
    else { throw "A thumbprint is 40 hex characters with no spaces. Got '$_'." }
})]
[string]$Thumbprint
```

### Binding by property name, with aliases

`ValueFromPipelineByPropertyName` (Month 2, Day 4) becomes powerful with `[Alias()]`. A CSV exported by another team might call the column `Server`, `ComputerName` or `Host`. One parameter can take all three:

```{.powershell .no-try}
[Parameter(ValueFromPipelineByPropertyName)]
[Alias('Server', 'Host', 'CN')]
[string]$ComputerName
```

### Tab completion for your own values

`ValidateSet` gives you Tab completion for free, but only for a fixed list. For values that change, like the server names in a file, PowerShell 5.1 has **argument completers**: a script block that returns the choices when someone presses Tab.

```{.powershell .no-try}
Register-ArgumentCompleter -CommandName Get-LabCert, Test-ServerOnline -ParameterName ComputerName -ScriptBlock {
    param($commandName, $parameterName, $wordToComplete)
    Get-Content -Path C:\Lab\servers.txt |
        Where-Object { $_ -like "$wordToComplete*" }
}
```

Put that in your profile or your module, and `Test-ServerOnline -ComputerName LAB-W` then Tab cycles through the matching servers from the list. The practice console doesn't do Tab completion for your own functions, so try this one on your lab VM.

!!! warning "Security"
    Completers and validation help people type the right thing, but they aren't security. Anyone can type a value by hand, or call your function from another script. Check anything that matters (like a server being on the approved list) in the function itself.

!!! tip "Same command, different spelling"
    `[Parameter(Mandatory, ParameterSetName = 'ByName')]` is often split across two attributes in older code: `[Parameter(Mandatory = $true)]` on one line and `[Parameter(ParameterSetName = 'ByName')]` on the next. Read them as one.

## Try it

```powershell
function Get-LabCert {
    [CmdletBinding(DefaultParameterSetName = 'ByThumbprint')]
    param(
        [Parameter(Mandatory, ParameterSetName = 'ByThumbprint')]
        [ValidatePattern('^[0-9A-F]{40}$')]
        [string]$Thumbprint,

        [Parameter(Mandatory, ParameterSetName = 'BySubject')]
        [string]$Subject
    )
    Write-Verbose "Parameter set: $($PSCmdlet.ParameterSetName)"
    $all = Get-ChildItem -Path Cert:\LocalMachine\My
    if ($PSCmdlet.ParameterSetName -eq 'BySubject') {
        $all | Where-Object Subject -like "*$Subject*"
    } else {
        $all | Where-Object Thumbprint -eq $Thumbprint
    }
}
Get-LabCert -Subject lab-web01 -Verbose
Get-LabCert -Thumbprint 1A2B3C4D5E6F708192A3B4C5D6E7F8091A2B3C4D
Get-LabCert -Thumbprint 1A2B
Get-LabCert -Subject lab -Thumbprint 1A2B3C4D5E6F708192A3B4C5D6E7F8091A2B3C4D
```

The last two fail on purpose: a bad thumbprint, then two sets at once.

```powershell
function Test-Thumbprint {
    param(
        [ValidateScript({
            if ($_ -match '^[0-9A-F]{40}$') { $true }
            else { throw "A thumbprint is 40 hex characters with no spaces. Got '$_'." }
        })]
        [string]$Thumbprint
    )
    "$Thumbprint looks right"
}
Test-Thumbprint -Thumbprint '1A2B 3C4D'
```

## Example script

```powershell
<#
.SYNOPSIS
    Finds a certificate on a server by thumbprint or by subject.

.DESCRIPTION
    Two parameter sets: ByThumbprint (the default) and BySubject.
    Thumbprints are checked for the right shape before anything runs,
    with a message that says what's wrong. Server names can come from
    the pipeline or from a CSV column called ComputerName, Server or CN.

.EXAMPLE
    Get-LabCert -Subject lab-web01

.EXAMPLE
    Import-Csv servers.csv | Get-LabCert -Thumbprint 1A2B3C4D5E6F708192A3B4C5D6E7F8091A2B3C4D
#>
function Get-LabCert {
    [CmdletBinding(DefaultParameterSetName = 'ByThumbprint')]
    param(
        # Shape check with a clear message: thumbprints are pasted by hand,
        # and a stray space is the most common mistake.
        [Parameter(Mandatory, ParameterSetName = 'ByThumbprint')]
        [ValidateScript({
            if ($_ -match '^[0-9A-F]{40}$') { $true }
            else { throw "A thumbprint is 40 hex characters with no spaces. Got '$_'." }
        })]
        [string]$Thumbprint,

        [Parameter(Mandatory, ParameterSetName = 'BySubject')]
        [ValidateNotNullOrEmpty()]
        [string]$Subject,

        # In both sets. Takes names from the pipe or a matching CSV column.
        [Parameter(ValueFromPipeline, ValueFromPipelineByPropertyName)]
        [Alias('Server', 'CN')]
        [string]$ComputerName = $env:COMPUTERNAME
    )
    process {
        Write-Verbose "$ComputerName, using the $($PSCmdlet.ParameterSetName) set"
        $certs = Get-ChildItem -Path Cert:\LocalMachine\My
        $match = if ($PSCmdlet.ParameterSetName -eq 'BySubject') {
            $certs | Where-Object Subject -like "*$Subject*"
        } else {
            $certs | Where-Object Thumbprint -eq $Thumbprint
        }
        foreach ($c in $match) {
            [pscustomobject]@{
                ComputerName = $ComputerName
                Subject      = $c.Subject
                Thumbprint   = $c.Thumbprint
                DaysLeft     = ($c.NotAfter - (Get-Date)).Days
            }
        }
    }
}

Get-LabCert -Subject lab -Verbose
```

!!! note "More than one way"
    Two genuinely different ways to offer "either this or that":

    - **Parameter sets**, as here. PowerShell enforces the choice, and `Get-Help` shows it.
    - **One parameter and a type switch**, like `-Value` plus `-By Thumbprint`. Simpler to write, but the rules live in your `if` statements, where `Get-Help` can't show them.

!!! info "Automate it"
    Good parameters make a function safe to call from other scripts: a bad value fails at the call with a message that names the parameter, instead of somewhere deep inside on server twelve.

## Lab

1. Define `Get-LabCert` from **Try it** and run all four calls. Read the two errors: which one came from `ValidatePattern` and which from the parameter sets?
2. Run `Get-Help Get-LabCert`. How many SYNTAX lines does it show?
3. Run `Test-Thumbprint` with a good thumbprint and a bad one. Compare its message with the `ValidatePattern` message from step 1.
4. Dot-source the example script (`. C:\Lab\Scripts\day-02-Get-LabCert.ps1`). Then pipe an object in: `[pscustomobject]@{ Server = 'LAB-WEB02' } | Get-LabCert -Subject lab`.
5. On your lab VM: add the `Register-ArgumentCompleter` block from the reading to your profile, open a new window, and Tab through server names.
6. On your lab VM: give one of your Month 2 functions two parameter sets.

## Check yourself

1. What happens if someone passes parameters from two different sets?

    ??? question "Answer"
        PowerShell stops with "Parameter set cannot be resolved", before your function runs.

2. How does your code know which set was used?

    ??? question "Answer"
        `$PSCmdlet.ParameterSetName`.

3. Why `throw` a message from inside `ValidateScript`?

    ??? question "Answer"
        The default message only says the script didn't return True. Your own message can say what a valid value looks like.

4. What does `[Alias('Server', 'CN')]` add to a pipeline-by-property-name parameter?

    ??? question "Answer"
        It binds from objects or CSV columns called Server or CN, as well as the parameter's own name.
