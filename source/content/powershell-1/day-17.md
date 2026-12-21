# Day 17: Your first script

**Goal:** save your work as a `.ps1` script, comment it well, give it help that `Get-Help` can read, run it, and understand execution policy.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### A script is just saved commands

A PowerShell script is a text file ending in `.ps1` holding the commands you'd otherwise type. Everything you've run this month can go in one.

To run a script, give its path. For a script in the current folder, start with `.\`:

```powershell
C:\Lab\Scripts\Get-CertState.ps1
.\Get-CertState.ps1
```

PowerShell won't run a script by just its name from the current folder (`Get-CertState.ps1` alone). That's on purpose: it stops a file planted in a folder from running when you meant a real command.

### Execution policy

The first time you run a script you may see "running scripts is disabled on this system". That's the **execution policy**.

```powershell
Get-ExecutionPolicy -List
```

| Policy | Means |
| --- | --- |
| `Restricted` | No scripts at all (Windows client default) |
| `RemoteSigned` | Your own scripts run; scripts downloaded from the internet must be signed (Windows Server default) |
| `AllSigned` | Every script must be signed by a trusted publisher |
| `Bypass` / `Unrestricted` | Little or no checking |

Policies can be set at several **scopes** (machine, user, process), and Group Policy settings win over everything else.

!!! warning "Security"
    Execution policy is a **safety belt, not a lock**. It stops you running a script by accident. It doesn't stop someone determined, because anyone can paste the commands in or start PowerShell with `-ExecutionPolicy Bypass`. Real protection comes from things like application control and signing (Month 3).

    On work machines, the policy is usually set by Group Policy. Don't try to work around it; ask whoever owns the policy.

If a script you copied from a download or an email won't run under `RemoteSigned`, Windows has marked it as coming from the internet. Read the whole script first. Only if you trust it, run `Unblock-File -Path .\script.ps1`.

### Comments

A comment is a note for people. PowerShell skips it. There are two kinds:

```powershell
# A one-line comment. Everything after # on the line is ignored.
$warnDays = 60    # a comment can also sit at the end of a line

<#
   A block comment,
   over as many lines as you need.
#>
```

#### Good comments explain why

The code already says *what* it does. A good comment says *why*, or warns about something a reader couldn't guess:

| Not much help | Helpful |
| --- | --- |
| `# set days to 60` | `# 60 days gives us two renewal cycles before a certificate expires` |
| `# loop through servers` | `# Skip FAKE names; they're test entries in the lab list` |
| `# get date` | `# Capture "now" once so every certificate is judged against the same moment` |

Comment more than feels necessary while you're learning. Someone new (or you, six months from now) will read it.

#### Regions

In longer scripts, `#region` and `#endregion` group related lines. The ISE and VS Code let you fold a region shut with the small `-` in the margin, so a long script reads like a table of contents:

```powershell
#region Settings
$warnDays = 60
$store    = 'Cert:\LocalMachine\My'
#endregion
```

#### A header

Start every script with who wrote it, when, and what changed. The `.NOTES` section of the help block (below) is the usual place:

```powershell
.NOTES
    Author:  J. Smith
    Created: 2026-12-19
    Changes: 2026-12-22  Added the private key check
```

### Comment-based help

A special block comment at the top of a script turns into real help. `Get-Help` then works on your script exactly like a built-in command. Each section starts with a keyword:

| Keyword | Holds |
| --- | --- |
| `.SYNOPSIS` | One line: what the script does |
| `.DESCRIPTION` | A paragraph or two of detail, including anything it changes |
| `.PARAMETER Name` | What one parameter is for (one section per parameter; you'll add parameters in Month 2) |
| `.EXAMPLE` | A command line, then a sentence on what it does. Add several. |
| `.NOTES` | Author, dates and change history |

```powershell
<#
.SYNOPSIS
    One line saying what the script does.
.DESCRIPTION
    A paragraph with more detail.
.EXAMPLE
    .\Get-CertState.ps1
    Shows every certificate's state on this machine.
.NOTES
    Author, date, change history.
#>
```

```powershell
Get-Help .\Get-CertState.ps1             # synopsis and syntax
Get-Help .\Get-CertState.ps1 -Examples   # just your examples
Get-Help .\Get-CertState.ps1 -Full       # everything
```

The block must come before any code in the file (blank lines before it are fine), or `Get-Help` won't find it.

!!! note "More than one way"
    There are other places to document a script: a README file beside it, or a page on a team share. Comment-based help has one big advantage: it travels inside the script, so whoever has the script has the help, and `Get-Help` finds it without anyone knowing where the README went.

### Script names

Name scripts like commands: `Verb-Noun.ps1`, with an approved verb. `Get-CertState.ps1` tells a reader it only reads. `Fix-Stuff.ps1` tells them nothing.

## Try it

```powershell
Get-ExecutionPolicy
Get-ExecutionPolicy -List
'Write-Output "Hello from a script"' | Out-File C:\Lab\Scripts\Test-Hello.ps1
C:\Lab\Scripts\Test-Hello.ps1
```

## Example script

Save this as `C:\Lab\Scripts\Get-CertState.ps1`.

```powershell
<#
.SYNOPSIS
    Reports the state of every certificate in this computer's Personal store.

.DESCRIPTION
    Lists each certificate with its subject, expiry date, days left and a
    state label:
        Expired  - already past its expiry date
        Warning  - expires within the warning window (60 days)
        OK       - otherwise
    Certificates without a private key are flagged, because IIS can't use
    them for HTTPS.

    This script only READS. It changes nothing.

.EXAMPLE
    .\Get-CertState.ps1
    Shows the report on screen.

.EXAMPLE
    .\Get-CertState.ps1 | Export-Csv C:\Lab\Reports\certs.csv -NoTypeInformation
    Saves the report as a CSV.

.NOTES
    Day 17 lab script. Built from the Day 11 to 16 lessons.
#>

# --- Settings -----------------------------------------------------------
# Days before expiry at which a certificate counts as "Warning".
$warnDays = 60

# The store to check. LocalMachine\My is where server certificates live.
$store = 'Cert:\LocalMachine\My'

# --- Collect ------------------------------------------------------------
# Capture "now" once, so every certificate is judged against the same moment.
$now   = Get-Date
$certs = Get-ChildItem -Path $store

# --- Judge each certificate ---------------------------------------------
foreach ($cert in $certs) {

    # Whole days until expiry. Negative = already expired.
    $daysLeft = ($cert.NotAfter - $now).Days

    # Apply the rules, most serious first.
    if ($daysLeft -lt 0) {
        $state = 'Expired'
    }
    elseif ($daysLeft -le $warnDays) {
        $state = 'Warning'
    }
    else {
        $state = 'OK'
    }

    # Output one tidy object per certificate. Because we OUTPUT objects
    # (instead of formatting them), the caller can sort, filter or export them.
    [PSCustomObject]@{
        Computer      = $env:COMPUTERNAME
        Subject       = $cert.Subject
        Expires       = $cert.NotAfter
        DaysLeft      = $daysLeft
        State         = $state
        HasPrivateKey = $cert.HasPrivateKey
        Thumbprint    = $cert.Thumbprint
    }
}
```

## Lab

1. Run `Get-ExecutionPolicy -List`. Which scope sets the effective policy on your lab machine?
2. Save the example script as `C:\Lab\Scripts\Get-CertState.ps1` and run it. If execution policy blocks it, find out why (`Get-ExecutionPolicy -List`) before changing anything, and on a work machine, don't change it.
3. Run `Get-Help C:\Lab\Scripts\Get-CertState.ps1 -Full`. Your help shows up like a real command's.
4. Run the second example from the help to save a CSV.
5. Pipe the script into `Where-Object State -ne 'OK'`. You get only the certificates that need attention.
6. Add a `.NOTES` header with your name, today's date and a change line, wrap the settings in a `#region`, and fold it shut in the ISE.
7. Find two comments in the example script that only say *what*, and rewrite them to say *why*.

## Check yourself

1. Why does PowerShell need `.\` to run a script in the current folder?

    ??? question "Answer"
        So a file planted in a folder can't run when you meant to type a real command name.

2. Is execution policy a security boundary?

    ??? question "Answer"
        No. It prevents accidents but is easy to bypass. Real protection comes from application control and code signing.

3. Where must the comment-based help block go for `Get-Help` to find it?

    ??? question "Answer"
        At the very top of the script, before any code.

4. Why should the script output objects instead of `Format-Table`?

    ??? question "Answer"
        So whoever runs it can sort, filter or export the results. Formatted output can only be looked at.
