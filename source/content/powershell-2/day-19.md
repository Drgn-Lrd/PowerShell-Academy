# Day 19: Comments, help and readable code

**Goal:** write help inside your functions that `Get-Help` can show, organize long scripts, and write code the next person can read cold.

**Time:** about 20 minutes reading, 30 minutes lab.

## Read

### Help inside a function

Month 1 put comment-based help at the top of a script. Functions take the same help block, and then `Get-Help` works on them exactly as on a built-in cmdlet:

```powershell
function Get-CertReport {
    <#
    .SYNOPSIS
        Lists the certificates in this computer's Personal store with their days left.

    .DESCRIPTION
        Reads Cert:\LocalMachine\My and labels each certificate Expired, Warning
        (inside -WarnDays) or OK. It only reads: nothing is changed.

    .PARAMETER WarnDays
        How many days ahead counts as Warning. 1 to 365. The default is 60.

    .EXAMPLE
        Get-CertReport
        Lists every certificate with the default 60-day warning.

    .EXAMPLE
        Get-CertReport -WarnDays 30 | Where-Object State -ne 'OK'
        Shows only the certificates that need attention within 30 days.
    #>
    [CmdletBinding()]
    param(
        [ValidateRange(1, 365)][int]$WarnDays = 60
    )
    foreach ($c in Get-ChildItem -Path Cert:\LocalMachine\My) {
        $days = ($c.NotAfter - (Get-Date)).Days
        [pscustomobject]@{ Subject = $c.Subject; DaysLeft = $days; State = if ($days -lt 0) { 'Expired' } elseif ($days -le $WarnDays) { 'Warning' } else { 'OK' } }
    }
}
Get-Help Get-CertReport
```

| Keyword | What goes in it |
| --- | --- |
| `.SYNOPSIS` | one sentence: what it does |
| `.DESCRIPTION` | more detail, including what it changes (or that it changes nothing) |
| `.PARAMETER Name` | one per parameter: what it's for, allowed values, the default |
| `.EXAMPLE` | one or more. The first line is the command, the lines after explain it |
| `.NOTES` | anything else: author, version, what it needs |

`Get-Help Get-CertReport -Examples` shows just the examples, `-Full` shows everything, and `-Parameter WarnDays` shows one parameter. Give every parameter a `.PARAMETER` and at least two examples: one simple, one that shows a real use.

### Where the help can go

For a **function**, the help block can go just **inside** the opening `{` (as above, the usual place), at the **end** just before the closing `}`, or just **above** the `function` line with no blank line between. For a **script**, it goes at the very top (or the very end). Pick one place and use it everywhere.

### #region: organizing a long script

`#region` and `#endregion` mark a section. The ISE (and VS Code) let you fold it shut, so a 300-line script reads like a table of contents:

```powershell
#region Settings
$warnDays = 60
$logPath  = 'C:\Lab\Logs\certreport.log'
#endregion

#region Functions
function Write-Log { param([string]$Message) Add-Content -Path $logPath -Value $Message }
#endregion

#region Main
Write-Log -Message "Started with a $warnDays-day warning"
#endregion
```

### Splatting: long commands you can read

A command with many parameters runs off the side of the screen. **Splatting** puts the parameters in a hashtable, one per line, and passes the hashtable with `@` instead of `$`:

```powershell
$params = @{
    ComputerName = 'LAB-WEB01', 'LAB-SQL01'
    ScriptBlock  = { Get-Service -Name Spooler }
    ErrorAction  = 'SilentlyContinue'
}
Invoke-Command @params
```

Each key is a parameter name; each value is its value. It's also easy to add a parameter only sometimes: `if ($Credential) { $params.Credential = $Credential }`.

### Naming and layout

- **Functions**: approved verb, dash, singular noun: `Get-CertReport`, not `CertReports` or `Do-Certs`. `Get-Verb` lists the approved verbs.
- **Variables**: say what's in them. `$daysLeft`, not `$d`; `$servers`, not `$s` (one letter is fine for a tiny loop, like `$c` in two lines).
- **Full command and parameter names** in scripts: `Get-ChildItem -Path`, not `gci`.
- **One idea per line**, and indent the inside of every `{ }` by four spaces.

### Comments that explain why

The code already says *what* it does. A comment earns its place by saying **why**, which the code can't:

| Adds nothing | Worth keeping |
| --- | --- |
| `# loop through servers` | `# Trim(): the list comes from Excel and has trailing spaces` |
| `# set timeout to 90` | `# 90 seconds: the SQL failover takes up to 60, plus margin` |

!!! warning "Security"
    Help and comments are read by everyone who opens the script, so they're no place for real server names, account names, passwords or internal details. Use the lab names in examples, as this course does.

!!! tip "Same command, different spelling"
    Older scripts use `# .SYNOPSIS` line comments instead of a `<# #>` block; `Get-Help` reads both. You'll also see backticks at line ends to wrap long commands. Splatting does the same job, and doesn't break when someone adds a space after the backtick.

## Try it

```powershell
function Get-CertReport {
    <#
    .SYNOPSIS
        Lists the certificates in this computer's Personal store with their days left.
    .DESCRIPTION
        Labels each certificate Expired, Warning (inside -WarnDays) or OK. It only reads.
    .PARAMETER WarnDays
        How many days ahead counts as Warning. 1 to 365. The default is 60.
    .EXAMPLE
        Get-CertReport
        Lists every certificate with the default 60-day warning.
    .EXAMPLE
        Get-CertReport -WarnDays 30 | Where-Object State -ne 'OK'
        Shows only the certificates that need attention within 30 days.
    #>
    [CmdletBinding()]
    param([ValidateRange(1, 365)][int]$WarnDays = 60)
    foreach ($c in Get-ChildItem -Path Cert:\LocalMachine\My) {
        $days = ($c.NotAfter - (Get-Date)).Days
        [pscustomobject]@{ Subject = $c.Subject; DaysLeft = $days; State = if ($days -lt 0) { 'Expired' } elseif ($days -le $WarnDays) { 'Warning' } else { 'OK' } }
    }
}
Get-Help Get-CertReport
```

```powershell
Get-Help Get-CertReport -Examples
Get-Help Get-CertReport -Parameter WarnDays
```

```powershell
$params = @{
    ComputerName = 'LAB-WEB01', 'LAB-SQL01'
    ScriptBlock  = { Get-Service -Name Spooler }
    ErrorAction  = 'SilentlyContinue'
}
Invoke-Command @params | Select-Object -Property PSComputerName, Status
```

```powershell
Get-Verb | Where-Object Verb -like 'Re*'
```

## Example script

```powershell
<#
.SYNOPSIS
    Checks the certificates on a list of servers and reports any that need attention.

.DESCRIPTION
    Runs Get-CertReport (below) on every server in -ServerFile, and shows the
    certificates that are Expired or inside -WarnDays, plus any server that
    couldn't be reached. Changes nothing.

.PARAMETER ServerFile
    A text file with one exact server name per line.

.PARAMETER WarnDays
    How many days ahead counts as Warning. 1 to 365. The default is 60.

.EXAMPLE
    .\day-19-Get-CertAttention.ps1
    Checks every server in C:\Lab\servers.txt with a 60-day warning.

.EXAMPLE
    .\day-19-Get-CertAttention.ps1 -WarnDays 30 | Export-Csv C:\Lab\Reports\attention.csv -NoTypeInformation
    Saves the certificates needing attention in the next 30 days to a CSV.

.NOTES
    Day 19 example: the same job as the messy sample, rewritten to be read cold.
#>
[CmdletBinding()]
param(
    [ValidateScript({ Test-Path -Path $_ -PathType Leaf })]
    [string]$ServerFile = 'C:\Lab\servers.txt',

    [ValidateRange(1, 365)]
    [int]$WarnDays = 60
)

#region Functions
function Get-CertReport {
    <#
    .SYNOPSIS
        Lists this computer's certificates with their days left and a state.
    .PARAMETER WarnDays
        How many days ahead counts as Warning.
    .EXAMPLE
        Get-CertReport -WarnDays 60
    #>
    param([int]$WarnDays = 60)
    foreach ($cert in Get-ChildItem -Path Cert:\LocalMachine\My) {
        $daysLeft = ($cert.NotAfter - (Get-Date)).Days
        [pscustomobject]@{
            Subject  = $cert.Subject
            DaysLeft = $daysLeft
            State    = if ($daysLeft -lt 0) { 'Expired' } elseif ($daysLeft -le $WarnDays) { 'Warning' } else { 'OK' }
        }
    }
}
#endregion

#region Main
# Trim and skip blanks: the list is often pasted from a spreadsheet.
$servers = Get-Content -Path $ServerFile | ForEach-Object { $_.Trim() } | Where-Object { $_ }

# Send the function's code to each server, so it runs there, not here.
$remote = @{
    ComputerName  = $servers
    ScriptBlock   = ${function:Get-CertReport}
    ArgumentList  = $WarnDays
    ErrorAction   = 'SilentlyContinue'
    ErrorVariable = 'unreachable'
}
$results = Invoke-Command @remote

$results | Where-Object State -ne 'OK' |
    Select-Object -Property PSComputerName, Subject, DaysLeft, State

foreach ($err in $unreachable) {
    [pscustomobject]@{ PSComputerName = $err.TargetObject; Subject = '(not reached)'; DaysLeft = $null; State = 'Unknown' }
}
#endregion
```

!!! note "More than one way"
    Wrapping a long command so it's readable:

    - **Splatting**: one parameter per line in a hashtable, and parameters can be added conditionally. The clearest for long calls.
    - **Breaking after a pipe**: a line ending in `|` carries on to the next line, no backtick needed. Good for pipelines.
    - **Backticks** at the end of each line: works, but a space after the backtick breaks it silently. Recognize it; prefer the other two.

!!! info "Automate it"
    Good help is what lets a colleague run your script without asking you. A script with examples in its help can be handed over, scheduled and maintained by someone else, which is the whole point of automating it.

## Lab

1. Define `Get-CertReport` from **Try it** and run `Get-Help` with `-Examples`, `-Full` and `-Parameter WarnDays`.
2. Add a `.NOTES` section to the help, define it again, and find your notes in `Get-Help Get-CertReport -Full`.
3. Rewrite this as a splat and run it: `Get-ChildItem -Path C:\Lab\WebLogs -Filter *.log -File -Recurse`.
4. Open `C:\Lab\Scripts\day-19-Messy.ps1`. List five things that make it hard to read, then compare it with the example script (`C:\Lab\Scripts\day-19-Get-CertAttention.ps1`).
5. Run `Get-Help C:\Lab\Scripts\day-19-Get-CertAttention.ps1 -Full`, then run the script.
6. On your lab VM: add full help to every function in your LabCert module, and have a classmate read one function cold and tell you what it does.

## Check yourself

1. Where can a function's comment-based help go?

    ??? question "Answer"
        Just inside the opening brace (the usual place), just before the closing brace, or just above the `function` line with no blank line between.

2. What should a `.PARAMETER` section say?

    ??? question "Answer"
        What the parameter is for, the values it accepts, and its default.

3. What is splatting, and why use it?

    ??? question "Answer"
        Putting a command's parameters in a hashtable and passing it with `@name`. Long commands become one parameter per line, and you can add parameters only when needed.

4. What makes a comment worth keeping?

    ??? question "Answer"
        It says why the code does something, which the code itself can't show. A comment that repeats what the code does adds nothing.
