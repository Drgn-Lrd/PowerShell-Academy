# Day 18: Documenting your tools

**Goal:** document every function in a module so `Get-Help` answers a new coworker's questions, add an `about_` topic for the module, and keep a change history in the files themselves.

**Time:** about 20 minutes reading, 40 minutes lab.

## Read

### Who reads the help

A new coworker opens the module a year from now, at 2 AM, with a server down. They type `Get-Help Restart-LabSite -Full`. Whatever they find there is all the documentation that exists, because the wiki page is out of date and you're asleep. Write for them.

The questions they'll ask:

1. What does this do? (**SYNOPSIS**, one line)
2. What exactly happens, and what doesn't? (**DESCRIPTION**)
3. What do I give it? (**PARAMETER**, one per parameter)
4. Show me. (**EXAMPLE**, at least one, ideally the common case and the careful case)
5. What does it take from the pipeline, and what comes out? (**INPUTS**, **OUTPUTS**)
6. Anything I should know? Who to ask? What changed? (**NOTES**)
7. Where do I go next? (**LINK**)

### Comment-based help, all of it

Month 1 introduced comment-based help. For a module, every function gets the full set, inside the function, just after the opening brace:

```{.powershell .no-try}
function Restart-LabSite {
    <#
    .SYNOPSIS
        Restarts the LabApp application pool on this server.

    .DESCRIPTION
        Recycles LabAppPool only. IIS itself and other sites keep running,
        so this is the first thing to try when LabApp stops answering.
        Writes event 1010 (source LabTools) with who ran it.

    .PARAMETER Force
        Restart even if the pool is already stopped (starts it instead).

    .EXAMPLE
        Restart-LabSite
        Restarts LabAppPool on this server.

    .EXAMPLE
        Invoke-Command -ComputerName LAB-WEB02 -ConfigurationName WebOps -ScriptBlock { Restart-LabSite }
        Restarts it on LAB-WEB02 through the WebOps JEA endpoint.

    .INPUTS
        None. It doesn't take pipeline input.

    .OUTPUTS
        System.String. A line saying which server's pool was restarted.

    .NOTES
        Owner: Web team. Safe during business hours: users see one slow request.

    .LINK
        Get-LabCertStatus
    #>
    [CmdletBinding()]
    param([switch]$Force)
    ...
}
```

Things that make help useful rather than present:

- An **example per real use**, with a line underneath saying what it does. Examples are what people copy.
- Say what it **won't** do: "Recycles LabAppPool only. IIS itself keeps running."
- **Parameter descriptions say what values make sense**, not just repeat the name: "The number of days before expiry to warn. 30 matches the certificate team's lead time."
- `.LINK` to the related functions, so `Get-Help` becomes a map of the module.

### about_ topics

A module-wide topic explains what no single function can: what the module is for, how the functions fit together, setup steps, event IDs. Save it as plain text in an `en-US` folder inside the module, named `about_<ModuleName>.help.txt`:

```{.powershell .no-try}
C:\Program Files\WindowsPowerShell\Modules\LabTools\en-US\about_LabTools.help.txt
```

The usual layout:

```{.powershell .no-try}
TOPIC
    about_LabTools

SHORT DESCRIPTION
    Helpers for the LabApp web servers: certificate checks, restarts, reports.

LONG DESCRIPTION
    ...

EVENT IDS
    1000-1003  config changes (see Set-AppSettingSafely)
    1010       Restart-LabSite

SEE ALSO
    Get-LabCertStatus, Restart-LabSite
```

Then `Get-Help about_LabTools` shows it.

### Regions, history and comments that explain why

- **`#region Name` ... `#endregion`** groups the parts of a long module (Private helpers, Certificate functions, Restart functions). The ISE folds them, which makes a 600-line module navigable.
- **A change history** at the top of the `.psm1` (or in `.NOTES`): date, version, what changed, who. "1.3.0, 2026-12-20: Restart-LabSite writes event 1010." The ticket number goes there too.
- **Comments say why, not what.** `# Restart the pool` above `Restart-WebAppPool` tells the reader nothing. `# Recycle, don't stop: stopping drops in-flight requests` tells them something they'd otherwise have to learn the hard way.

### Checking it

`Get-Help Name -Full`, `-Examples`, and `-Parameter Name` show what a coworker will see. Read them as if you'd never seen the code. If you have to look at the code to understand the help, the help isn't done.

!!! warning "Security"
    Help text is read by everyone and copied into tickets and wikis. Never put a password, an API key, an internal-only address that shouldn't be widely known, or "temporary" workaround credentials in help or comments, even as an example. Use made-up values that are obviously fake, like the lab names in this course.

!!! tip "Same command, different spelling"
    You'll see help placed **inside** the function after the opening brace, **just before** the `function` keyword, or at the end of the function before the closing brace. All three work. Pick one for your module (inside, at the top, is the most common) and keep to it.

## Try it

Write a function with full comment-based help:

```powershell
function Get-LabUptime {
    <#
    .SYNOPSIS
        Shows how long each named server has been up.

    .DESCRIPTION
        Reads the last boot time over CIM. Read-only: changes nothing.
        Servers that don't answer get a row with Reached set to False.

    .PARAMETER ComputerName
        The servers to check, by name. Use exact names, not groups.

    .EXAMPLE
        Get-LabUptime -ComputerName LAB-WEB01, LAB-WEB02
        Uptime for both web servers.

    .OUTPUTS
        PSCustomObject with Server, Reached, LastBoot and UpDays.

    .NOTES
        1.0.0, 2026-12-20: first version.

    .LINK
        Get-LabCertStatus
    #>
    [CmdletBinding()]
    param([Parameter(Mandatory)][string[]]$ComputerName)
    foreach ($name in $ComputerName) {
        try {
            $os = Get-CimInstance -ComputerName $name -ClassName Win32_OperatingSystem -ErrorAction Stop
            [pscustomobject]@{ Server = $name; Reached = $true; LastBoot = $os.LastBootUpTime; UpDays = [int]((Get-Date) - $os.LastBootUpTime).TotalDays }
        } catch {
            [pscustomobject]@{ Server = $name; Reached = $false; LastBoot = $null; UpDays = $null }
        }
    }
}
```

Read it the way a coworker would:

```powershell
Get-Help Get-LabUptime
Get-Help Get-LabUptime -Examples
Get-Help Get-LabUptime -Parameter ComputerName
```

Now look at a module with no help at all:

```powershell
Get-Command -Module LabTools
Get-Help Get-LabCertStatus
```

Add an `about_` topic for LabTools and read it:

```powershell
New-Item -Path 'C:\Program Files\WindowsPowerShell\Modules\LabTools\en-US' -ItemType Directory -Force | Out-Null
@'
TOPIC
    about_LabTools

SHORT DESCRIPTION
    Helpers for the LabApp web servers: certificate checks, restarts, reports.

LONG DESCRIPTION
    Import-Module LabTools, then Get-Command -Module LabTools for the list.
    Get-LabCertStatus and Restart-LabSite are also available to the
    Web Operators group through the WebOps JEA endpoint.

SEE ALSO
    Get-LabCertStatus, Restart-LabSite
'@ | Set-Content -Path 'C:\Program Files\WindowsPowerShell\Modules\LabTools\en-US\about_LabTools.help.txt'
Get-Help about_LabTools
```

## Example script

```powershell
<#
.SYNOPSIS
    Checks every function in a module file for complete comment-based help:
    synopsis, description, at least one example, and a .PARAMETER entry
    for every parameter.

.DESCRIPTION
    Reads the .psm1 as text, so it works before the module is imported and
    on a module that won't import. It's a quick check, not a full parser:
    help placed before the function keyword isn't seen.

.PARAMETER Path
    The .psm1 file to check.

.EXAMPLE
    .\day-18-Test-HelpCoverage.ps1 -Path 'C:\Program Files\WindowsPowerShell\Modules\LabTools\LabTools.psm1'
    One row per function, with what's missing.

.OUTPUTS
    PSCustomObject with Function, Synopsis, Description, Examples, MissingParameters and Complete.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidateScript({ Test-Path -Path $_ -PathType Leaf })]
    [string]$Path
)

$text = Get-Content -Path $Path -Raw

# A function runs from "function Name {" to a closing brace at the start of a line.
$functions = [regex]::Matches($text, '(?ms)^function\s+(?<name>[\w-]+)\s*\{(?<body>.*?)^\}')

foreach ($f in $functions) {
    $name = $f.Groups['name'].Value
    $body = $f.Groups['body'].Value
    $help = if ($body -match '(?s)<#(?<help>.*?)#>') { $Matches.help } else { '' }

    # Parameter names: every $name inside param( ... ), skipping automatic variables.
    $params = @()
    if ($body -match '(?s)param\s*\((?<p>.*?)\)\s*\r?\n') {
        $params = [regex]::Matches($Matches.p, '\$(?!_\b|true\b|false\b|null\b|env:)(?<n>\w+)') |
            ForEach-Object { $_.Groups['n'].Value } | Sort-Object -Unique
    }
    $missing = foreach ($p in $params) {
        if ($help -notmatch "(?m)^\s*\.PARAMETER\s+$p\b") { $p }
    }
    $examples = [regex]::Matches($help, '(?m)^\s*\.EXAMPLE').Count

    [pscustomobject]@{
        Function          = $name
        Synopsis          = $help -match '(?m)^\s*\.SYNOPSIS'
        Description       = $help -match '(?m)^\s*\.DESCRIPTION'
        Examples          = $examples
        MissingParameters = $missing -join ', '
        Complete          = ($help -match '\.SYNOPSIS') -and ($help -match '\.DESCRIPTION') -and $examples -gt 0 -and -not $missing
    }
}
```

!!! note "More than one way"
    Two genuinely different ways to check that help is complete:

    - **Read the source text**, as here: works on a file that won't import, and in Constrained Language Mode.
    - **Ask `Get-Help` for its object**: on your lab VM, `(Get-Help Restart-LabSite).Synopsis`, `.examples.example` and `.parameters.parameter` show what PowerShell actually parsed, including help placed before the `function` keyword. More accurate, but the module must import first.

!!! info "Automate it"
    Run the coverage check as part of review (Day 19): a module with a function that isn't `Complete` doesn't get signed. Help that's checked every release stays current; help that's written once goes stale.

## Lab

1. Run the first **Try it** blocks. Does `Get-Help Get-LabUptime` answer all seven questions from **Read**? Which are missing?
2. Run `Get-Help Get-LabCertStatus`. What would a new coworker learn from it?
3. Add the `about_LabTools` topic and read it with `Get-Help`.
4. Run the example script against `LabTools.psm1`. How many functions are complete?
5. Add full comment-based help to `Get-LabCertStatus` and `Restart-LabSite` in `LabTools.psm1` (with `Get-Content`, your edit, and `Set-Content`, or on your lab VM in the ISE). Run the coverage check again until both show `Complete`.
6. Add `#region` blocks and a change history to the top of the module.
7. On your lab VM: document every function in your own module until `Get-Help -Full` answers every question without opening the code, and the coverage check shows every function complete.

## Check yourself

1. Which comment-based help keywords answer "what do I give it?" and "show me"?

    ??? question "Answer"
        `.PARAMETER` (one per parameter) and `.EXAMPLE`.

2. Where does an `about_` topic for a module go?

    ??? question "Answer"
        In an `en-US` folder inside the module folder, named `about_<ModuleName>.help.txt`.

3. Which comment is more useful, and why: `# Restart the pool` or `# Recycle, don't stop: stopping drops in-flight requests`?

    ??? question "Answer"
        The second. It explains why the code is written that way, which the code itself can't tell the reader.

4. How do you know the help is finished?

    ??? question "Answer"
        When someone reading `Get-Help -Full` can use the function correctly without opening the code.
