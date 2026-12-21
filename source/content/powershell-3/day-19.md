# Day 19: Reviewing and sharing tools

**Goal:** review a module with a checklist for bugs, safety and security, read code written in styles you don't use (including code an AI wrote), and share a reviewed module through an internal repository on a file share.

**Time:** about 25 minutes reading, 40 minutes lab.

## Read

### Why review

A script that runs on every server is a change to every server. The second pair of eyes catches the wrong server list, the missing `-WhatIf`, the password left in from testing. Review isn't about style or about who's the better scripter; it's the step that lets the team trust a tool enough to sign it (Day 5) and share it.

### The review checklist

Go through it in this order, because the first sections matter most:

**1. What does it change?**

- [ ] Every function that changes something has `SupportsShouldProcess`, and `-WhatIf` really changes nothing.
- [ ] Risky functions have `ConfirmImpact = 'High'` (Day 17).
- [ ] Targets are exact server names from a parameter or a reviewed list, never "everything in the OU" without a preview.
- [ ] There's a backup, a verification step, and a rollback (Days 1, 4, 17).

**2. Security**

- [ ] No passwords, keys or connection strings in the code, comments or help (Day 9).
- [ ] No `Invoke-Expression`, no downloading and running code, no encoded commands (Day 6).
- [ ] Input that ends up in a path, a filter or a command is validated with an anchored pattern or a `ValidateSet` (Day 10).
- [ ] It works under Constrained Language Mode, or there's a reason it can't and it will be signed (Day 7).
- [ ] Anything that runs as a service account or through JEA allows only what it needs (Day 8).

**3. Does it work?**

- [ ] Errors are handled: `-ErrorAction Stop` inside `try`, no blanket `-ErrorAction SilentlyContinue` hiding failures.
- [ ] One unreachable server doesn't stop the run, and gets its own row in the output (Day 4).
- [ ] Output is objects, not text, so it can be sorted and exported.
- [ ] Run it in the lab: once normally, once with `-WhatIf`, once with a bad server name, once a second time to prove it's safe to repeat.

**4. Can the next person maintain it?**

- [ ] Full names, no aliases (`Get-ChildItem`, not `gci`; `Where-Object`, not `?`).
- [ ] Complete comment-based help for every function (Day 18).
- [ ] Comments explain why. Version and change history are up to date.

### Reading code in other styles

Not everyone writes like you, and code from the internet, old scripts and other teams uses every style there is. Before judging it, translate it:

| You see | It means |
| --- | --- |
| `gci`, `ls`, `dir` | `Get-ChildItem` |
| `%` and `?` | `ForEach-Object` and `Where-Object` |
| `$_` and `$PSItem` | the current pipeline object |
| `-ea 0`, `-EA SilentlyContinue` | `-ErrorAction SilentlyContinue` |
| `iex` | `Invoke-Expression` (stop and look hard) |
| `[void]` or `$null =` or `\| Out-Null` | throw the output away |
| `@()` around a command | always make it an array |

Run it piece by piece in the ISE with breakpoints (Day 3), and write down what it does in plain words before deciding whether it's right.

### Reviewing AI-written code

AI assistants write convincing PowerShell quickly, and the course's AI course shows how to use them well. Review AI-written code with the same checklist, plus a few extra checks, because its mistakes look different from a person's:

- **Commands and parameters that don't exist.** It can invent a cmdlet or a parameter that looks right. Check each one with `Get-Command` and `Get-Help`.
- **PowerShell 7 features in a 5.1 script**: `ForEach-Object -Parallel`, `??`, ternary `? :`, `-AsHashtable`. Run it in Windows PowerShell 5.1 to find out.
- **Confident but wrong comments.** The comment says it backs up the file; the code doesn't. Read the code, not the comments.
- **Missing safety.** Generated code often works but skips `-WhatIf`, verification and error handling. Those are your job to add.
- **Your data in the prompt.** Never paste real server names, internal addresses or secrets into an AI tool your organization hasn't approved for that data.

You own code you run, whoever wrote it.

### Versions

A module manifest (`.psd1`, Month 2) holds the version. Use three numbers, **major.minor.patch**:

- **patch** (1.2.**3**): a fix, nothing else changes.
- **minor** (1.**3**.0): something new, and everything that worked still works the same.
- **major** (**2**.0.0): something that worked before now works differently. People must read the notes before upgrading.

Change the version with `Update-ModuleManifest -Path ... -ModuleVersion 1.3.0`, and record what changed in the change history (Day 18).

### An internal repository on a file share

`Publish-Module` and `Install-Module` work with any registered repository, including a plain folder on a file share. That gives the team one place to get the reviewed, signed version, instead of copies passed around in email:

```{.powershell .no-try}
Register-PSRepository -Name LabRepo -SourceLocation \\LAB-FS01\PSRepo -PublishLocation \\LAB-FS01\PSRepo -InstallationPolicy Trusted
Publish-Module -Name LabTools -Repository LabRepo
Find-Module -Repository LabRepo
Install-Module -Name LabTools -Repository LabRepo -Scope CurrentUser
```

Rules that keep it trustworthy:

- Only reviewed, signed versions are published, by the people who review.
- Everyone can read the share; only reviewers can write to it.
- A version, once published, never changes. A fix is a new version.
- On a network with no internet access, the PowerShellGet module and its NuGet provider may need installing from an offline copy first: ask whoever looks after your build images.

!!! warning "Security"
    Never publish a work module to the public PowerShell Gallery, and never install modules from it on servers without the security team's approval. A module runs with your rights the moment it's imported, so installing one from the internet is the same as running a stranger's script. The internal repository exists so nobody needs to.

!!! tip "Same command, different spelling"
    You'll see modules shared by `Publish-Module` to a file-share repository, by copying the module folder to `C:\Program Files\WindowsPowerShell\Modules` on each server, or with `Save-Module` to download a copy for review before installing. The repository is the one that records versions and makes "which version is on this server?" answerable.

## Try it

Make the module ready to share: a manifest with a version and description.

```powershell
New-ModuleManifest -Path 'C:\Program Files\WindowsPowerShell\Modules\LabTools\LabTools.psd1' `
    -RootModule LabTools.psm1 -ModuleVersion 1.0.0 -Author Test `
    -Description 'Helpers for the LabApp web servers' `
    -FunctionsToExport 'Get-LabCertStatus', 'Get-LabFileText', 'New-LabReportName', 'Send-LabAlert', 'Restart-LabSite'
Test-ModuleManifest -Path 'C:\Program Files\WindowsPowerShell\Modules\LabTools\LabTools.psd1'
```

Register the file share as a repository and publish to it:

```powershell
Register-PSRepository -Name LabRepo -SourceLocation \\LAB-FS01\PSRepo -PublishLocation \\LAB-FS01\PSRepo -InstallationPolicy Trusted
Get-PSRepository
Publish-Module -Name LabTools -Repository LabRepo -Verbose
Get-ChildItem -Path \\LAB-FS01\PSRepo
```

Publishing the same version twice isn't allowed. Raise the version first:

```powershell
Publish-Module -Name LabTools -Repository LabRepo
Update-ModuleManifest -Path 'C:\Program Files\WindowsPowerShell\Modules\LabTools\LabTools.psd1' -ModuleVersion 1.0.1
Publish-Module -Name LabTools -Repository LabRepo
Find-Module -Name LabTools -Repository LabRepo -AllVersions
```

Install it the way a coworker would:

```powershell
Install-Module -Name LabTools -Repository LabRepo -Scope CurrentUser
Get-ChildItem -Path C:\Users\Test\Documents\WindowsPowerShell\Modules -Recurse | Select-Object -ExpandProperty FullName
```

## Example script

```powershell
<#
.SYNOPSIS
    Runs the automatic part of the review checklist against a module folder
    and reports each check as Pass, Fail or Check by hand.

.DESCRIPTION
    Looks for: a manifest with a version and description; secrets; code
    that runs strings or downloads; aliases; changing functions without
    SupportsShouldProcess; calls that fail under Constrained Language Mode;
    blanket SilentlyContinue; missing help; and a valid signature.
    It doesn't replace reading the code: it makes sure the reading starts
    from a list of known problems.

.PARAMETER Path
    The module folder to review.

.EXAMPLE
    .\day-19-Invoke-ToolReview.ps1 -Path 'C:\Program Files\WindowsPowerShell\Modules\LabTools'
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidateScript({ Test-Path -Path $_ -PathType Container })]
    [string]$Path
)

$name = Split-Path -Path $Path -Leaf
$code = Get-ChildItem -Path $Path -Recurse -Include *.ps1, *.psm1
$text = ($code | ForEach-Object { Get-Content -Path $_.FullName -Raw }) -join "`n"

function New-Finding([string]$Check, [string]$Result, [string]$Detail) {
    [pscustomobject]@{ Check = $Check; Result = $Result; Detail = $Detail }
}
function Find-Lines([string]$Pattern) {
    @(Select-String -Path $code.FullName -Pattern $Pattern | ForEach-Object { "$($_.Filename):$($_.LineNumber)" })
}

# Manifest
$manifest = Join-Path -Path $Path -ChildPath "$name.psd1"
if (Test-Path -Path $manifest) {
    $m = Test-ModuleManifest -Path $manifest -ErrorAction SilentlyContinue
    $desc = Select-String -Path $manifest -Pattern "Description\s*=\s*'[^']+'" -Quiet
    New-Finding 'Manifest' $(if ($m -and $desc) { 'Pass' } else { 'Fail' }) "Version $($m.Version)$(if (-not $desc) { ', no description' })"
} else {
    New-Finding 'Manifest' 'Fail' "No $name.psd1"
}

# Security
$hits = Find-Lines '(password|passwd|pwd|apikey|api_key|token)\s*=\s*[''"]'
New-Finding 'No secrets in code' $(if ($hits) { 'Fail' } else { 'Pass' }) ($hits -join ', ')
$hits = Find-Lines '\bInvoke-Expression\b|\biex\b|DownloadString|-EncodedCommand|FromBase64String'
New-Finding 'No running strings or downloads' $(if ($hits) { 'Fail' } else { 'Pass' }) ($hits -join ', ')
$hits = Find-Lines '\[System\.IO\.File\]::|New-Object\s+(System\.)?Net\.WebClient|Add-Type'
New-Finding 'Works in Constrained Language Mode' $(if ($hits) { 'Check by hand' } else { 'Pass' }) ($hits -join ', ')

# Safety: functions with changing verbs must support -WhatIf
$changing = [regex]::Matches($text, '(?ms)^function\s+(?<n>(Set|Remove|Restart|Stop|Start|New|Clear|Reset|Send|Install|Update)-[\w]+)\s*\{(?<b>.*?)^\}')
$noWhatIf = foreach ($f in $changing) { if ($f.Groups['b'].Value -notmatch 'SupportsShouldProcess') { $f.Groups['n'].Value } }
New-Finding 'Changing functions support -WhatIf' $(if ($noWhatIf) { 'Fail' } else { 'Pass' }) ($noWhatIf -join ', ')
$hits = Find-Lines '-ErrorAction\s+SilentlyContinue|-ea\s+0\b'
New-Finding 'No hidden errors' $(if ($hits) { 'Check by hand' } else { 'Pass' }) ($hits -join ', ')

# Maintainability
$hits = Find-Lines '(\|\s*(%|\?|foreach|where)\s*\{)|(^|\s)(gci|ls|dir|cat|gc|sls)\s'
New-Finding 'No aliases' $(if ($hits) { 'Fail' } else { 'Pass' }) ($hits -join ', ')
$all = [regex]::Matches($text, '(?ms)^function\s+(?<n>[\w-]+)\s*\{(?<b>.*?)^\}')
$noHelp = foreach ($f in $all) { if ($f.Groups['b'].Value -notmatch '\.SYNOPSIS') { $f.Groups['n'].Value } }
New-Finding 'Every function has help' $(if ($noHelp) { 'Fail' } else { 'Pass' }) ($noHelp -join ', ')

# Signature
$unsigned = foreach ($f in $code) { if ((Get-AuthenticodeSignature -FilePath $f.FullName).Status -ne 'Valid') { $f.Name } }
New-Finding 'Signed and unchanged' $(if ($unsigned) { 'Fail' } else { 'Pass' }) ($unsigned -join ', ')
```

!!! note "More than one way"
    Two genuinely different ways to share a reviewed module:

    - **An internal repository**, as here: `Install-Module` and `Find-Module -AllVersions` show exactly which versions exist, and installing is one command.
    - **Copying the module folder** to `C:\Program Files\WindowsPowerShell\Modules` on each server, by name, as part of the change: no repository to set up, but you must record which version went where yourself.

!!! info "Automate it"
    Run the review script first, fix what it finds, then do the human review with the checklist. Reviewers then spend their time on what scripts can't judge: is this the right change, on the right servers, with a rollback that works?

## Lab

1. Run the example script against the LabTools folder. Which checks fail, and on which lines?
2. Go through the full checklist by hand for `LabTools.psm1`. What did you find that the script didn't?
3. Fix two of the findings in `LabTools.psm1` (for example, add `SupportsShouldProcess` to `Restart-LabSite` and help to one function). Run the review script again.
4. Create the manifest, register `LabRepo` and publish LabTools 1.0.0, as in **Try it**. Then try to publish again without changing the version. What's the error, and why is that rule useful?
5. Raise the version to 1.0.1 with `Update-ModuleManifest`, publish, and check both versions with `Find-Module -AllVersions`. Was 1.0.1 a patch, minor or major change for what you fixed?
6. Install LabTools from `LabRepo` with `-Scope CurrentUser`. Which version did you get?
7. Try `Publish-Module -Name LabTools` without `-Repository`. Why does the lab refuse?
8. On your lab VM: review a classmate's module with the checklist, then publish your own module to a lab file-share repository and install it on another lab machine.

## Check yourself

1. What should you check first when reviewing a script, and why?

    ??? question "Answer"
        What it changes: `-WhatIf`, targets, backup, verification and rollback. Mistakes there do the most damage.

2. Name two mistakes more common in AI-written PowerShell than in a person's.

    ??? question "Answer"
        Any two of: commands or parameters that don't exist, PowerShell 7 features in a 5.1 script, comments that don't match the code, missing `-WhatIf`, verification or error handling.

3. You fixed a bug and nothing else changed. What part of the version goes up?

    ??? question "Answer"
        The patch number, the third one: 1.2.3 becomes 1.2.4.

4. Why can't you publish the same version of a module twice?

    ??? question "Answer"
        A published version must never change, so everyone with "1.0.0" has exactly the same code. A fix must be a new version.
