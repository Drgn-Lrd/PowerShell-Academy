# Day 17: Modules

**Goal:** package your functions as a module, with a manifest, so any script or window can load them with one `Import-Module`.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### Why a module

By now you have useful functions: `Get-CertReport`, `Write-Log`, `ConvertTo-CleanThumbprint`. Copying them into the top of every script means fixing a bug in five places. A **module** is one file of functions that any script loads by name:

```{.powershell .no-try}
Import-Module LabCert
Get-CertReport -WarnDays 60
```

### The simplest module: a .psm1 file

A script module is a `.psm1` file holding functions. Put it in a folder **with the same name**, inside one of the module folders PowerShell searches:

| Folder | Who sees it |
| --- | --- |
| `$HOME\Documents\WindowsPowerShell\Modules` | just you |
| `C:\Program Files\WindowsPowerShell\Modules` | everyone on this computer |

So a module called `LabCert` lives at `...\Modules\LabCert\LabCert.psm1`. `$env:PSModulePath` lists the folders PowerShell looks in.

```powershell
$folder = "$HOME\Documents\WindowsPowerShell\Modules\LabCert"
New-Item -Path $folder -ItemType Directory -Force | Out-Null
Set-Content -Path "$folder\LabCert.psm1" -Value @'
function Get-CertDaysLeft {
    param([Parameter(Mandatory)]$Certificate)
    ($Certificate.NotAfter - (Get-Date)).Days
}
function Get-CertReport {
    param([int]$WarnDays = 60)
    foreach ($c in Get-ChildItem -Path Cert:\LocalMachine\My) {
        $days = Get-CertDaysLeft -Certificate $c
        [pscustomobject]@{ Subject = $c.Subject; DaysLeft = $days; Warn = $days -le $WarnDays }
    }
}
Export-ModuleMember -Function Get-CertReport
'@
Import-Module LabCert
Get-Command -Module LabCert
```

### Public and private functions

`Export-ModuleMember -Function Get-CertReport` shares only `Get-CertReport`. `Get-CertDaysLeft` stays **private**: the module's own functions can call it, but nobody else sees it. That lets you change helpers freely without breaking anyone's scripts. Without an `Export-ModuleMember` line, every function is shared.

### Loading, reloading, unloading

```powershell
Get-Module                       # what's loaded now
Get-Module -ListAvailable        # what could be loaded
Import-Module LabCert -Force     # reload after you've edited the .psm1
Remove-Module LabCert            # unload
```

`-Force` matters while you're working on a module: without it, `Import-Module` sees the module is already loaded and does nothing, so you keep running the old code.

Windows PowerShell also **auto-loads** modules from those folders the first time you use one of their commands, so in day-to-day use you often don't need `Import-Module` at all.

### The manifest: a .psd1 file

A **manifest** describes the module: its version, author, what it needs, and what it exports. `New-ModuleManifest` writes one:

```powershell
New-ModuleManifest -Path "$HOME\Documents\WindowsPowerShell\Modules\LabCert\LabCert.psd1" `
    -RootModule 'LabCert.psm1' -ModuleVersion '1.0.0' -Author 'Lab Team' `
    -Description 'Certificate reports for lab servers' -FunctionsToExport 'Get-CertReport'
Test-ModuleManifest -Path "$HOME\Documents\WindowsPowerShell\Modules\LabCert\LabCert.psd1"
```

| Setting | Why it matters |
| --- | --- |
| `RootModule` | the `.psm1` that holds the code |
| `ModuleVersion` | lets you see which version a server has, and change it when you change the code |
| `FunctionsToExport` | the public functions, listed by name (faster to load than `*`) |
| `Description`, `Author` | the next person knows what it is and who to ask |

With a manifest, `Import-Module LabCert` loads the `.psd1`, which loads the `.psm1`.

!!! warning "Security"
    A module in `C:\Program Files\WindowsPowerShell\Modules` runs for everyone who uses it, admins included. Only admins should be able to write to it, and a module put there should be reviewed like any other code that runs as admin. Month 3 covers signing modules so changes can't slip in unnoticed.

!!! tip "Same command, different spelling"
    `ipmo` is `Import-Module`, `gmo` is `Get-Module`, and `rmo` is `Remove-Module`. You'll also see `using module LabCert` at the top of scripts that use classes from a module; for functions, `Import-Module` is what you need.

## Try it

```powershell
$folder = "$HOME\Documents\WindowsPowerShell\Modules\LabCert"
New-Item -Path $folder -ItemType Directory -Force | Out-Null
Set-Content -Path "$folder\LabCert.psm1" -Value @'
function Get-CertDaysLeft {
    param([Parameter(Mandatory)]$Certificate)
    ($Certificate.NotAfter - (Get-Date)).Days
}
function Get-CertReport {
    param([int]$WarnDays = 60)
    foreach ($c in Get-ChildItem -Path Cert:\LocalMachine\My) {
        $days = Get-CertDaysLeft -Certificate $c
        [pscustomobject]@{ Subject = $c.Subject; DaysLeft = $days; Warn = $days -le $WarnDays }
    }
}
Export-ModuleMember -Function Get-CertReport
'@
Import-Module LabCert
Get-Command -Module LabCert
```

```powershell
Get-CertReport -WarnDays 60
Get-CertDaysLeft
```

The second line fails: `Get-CertDaysLeft` is private to the module.

```powershell
New-ModuleManifest -Path "$HOME\Documents\WindowsPowerShell\Modules\LabCert\LabCert.psd1" -RootModule 'LabCert.psm1' -ModuleVersion '1.0.0' -Author 'Lab Team' -Description 'Certificate reports for lab servers' -FunctionsToExport 'Get-CertReport'
Test-ModuleManifest -Path "$HOME\Documents\WindowsPowerShell\Modules\LabCert\LabCert.psd1"
```

```powershell
Remove-Module LabCert
Import-Module LabCert
Get-Module LabCert
```

## Example script

```powershell
<#
    Day 17 example: install the LabCert module for the current user.

    Builds the module folder, writes LabCert.psm1 (the functions from Days 7 and 11)
    and a manifest, then loads it and lists what it exports. Run it again after you
    change the functions: it overwrites the files and reloads with -Force.
#>
param(
    [string]$Version = '1.0.0'
)

$folder = Join-Path -Path $HOME -ChildPath 'Documents\WindowsPowerShell\Modules\LabCert'
New-Item -Path $folder -ItemType Directory -Force | Out-Null

$code = @'
# LabCert.psm1: certificate tools for lab servers.

function Get-CertReport {
    [CmdletBinding()]
    param([ValidateRange(1, 365)][int]$WarnDays = 60)
    $now = Get-Date
    foreach ($cert in Get-ChildItem -Path Cert:\LocalMachine\My) {
        $daysLeft = ($cert.NotAfter - $now).Days
        $state = if ($daysLeft -lt 0) { 'Expired' } elseif ($daysLeft -le $WarnDays) { 'Warning' } else { 'OK' }
        [pscustomobject]@{
            Computer = $env:COMPUTERNAME
            Subject  = $cert.Subject
            DaysLeft = $daysLeft
            State    = $state
            Flags    = (Get-CertFlag -Certificate $cert) -join ', '
        }
    }
}

function ConvertTo-CleanThumbprint {
    param([Parameter(Mandatory)][string]$Thumbprint)
    $clean = ($Thumbprint -replace '[^0-9A-Fa-f]', '').ToUpper()
    if ($clean.Length -ne 40) { throw "That thumbprint has $($clean.Length) hex characters after cleaning, not 40. Copy it again." }
    $clean
}

# Private helper: not exported, so only this module can call it.
function Get-CertFlag {
    param($Certificate)
    if (-not $Certificate.HasPrivateKey) { 'NoPrivateKey' }
    if ($Certificate.Subject -eq $Certificate.Issuer) { 'SelfSigned' }
}

Export-ModuleMember -Function Get-CertReport, ConvertTo-CleanThumbprint
'@
Set-Content -Path (Join-Path -Path $folder -ChildPath 'LabCert.psm1') -Value $code

$manifest = @{
    Path              = Join-Path -Path $folder -ChildPath 'LabCert.psd1'
    RootModule        = 'LabCert.psm1'
    ModuleVersion     = $Version
    Author            = 'Lab Team'
    Description       = 'Certificate reports for lab servers'
    FunctionsToExport = 'Get-CertReport', 'ConvertTo-CleanThumbprint'
}
New-ModuleManifest @manifest

Import-Module LabCert -Force
Get-Module LabCert | Select-Object -Property Name, Version
Get-Command -Module LabCert | Select-Object -Property Name
```

!!! note "More than one way"
    Sharing functions between scripts:

    - **Dot-sourcing a .ps1** (`. .\LabFunctions.ps1`, Day 2): quick, no folders, but every function is public and there's no version.
    - **A script module** (`.psm1` in a module folder), as here: loads by name, auto-loads, and can keep helpers private.
    - **A module with a manifest**, also here: adds a version, a description and a list of what's exported. The right choice once other people use it.

!!! info "Automate it"
    Copy the module folder to `C:\Program Files\WindowsPowerShell\Modules` on every server with `Copy-Item -ToSession` (or your software deployment tool), and every remote command can call `Get-CertReport` directly: `Invoke-Command -ComputerName $servers -ScriptBlock { Get-CertReport }`.

## Lab

1. Build the `LabCert` module from **Try it**. Which commands does `Get-Command -Module LabCert` list, and why isn't `Get-CertDaysLeft` one of them?
2. Change `Get-CertReport` so it also returns `Thumbprint`. Run `Import-Module LabCert` without `-Force` and call it. Then with `-Force`. What's the difference?
3. Write the manifest with `New-ModuleManifest` and check it with `Test-ModuleManifest`. What version does `Get-Module LabCert` show now?
4. Run the example script (`C:\Lab\Scripts\day-17-Install-LabCert.ps1`). Then call `ConvertTo-CleanThumbprint` with the thumbprint from Day 11.
5. Read the manifest file with `Get-Content`. Find `RootModule` and `FunctionsToExport`.
6. On your lab VM: move your own certificate functions into a module with a manifest, close the window, open a new one, and run one of them without `Import-Module` (auto-loading).

## Check yourself

1. Where does a module called `LabCert` have to live for `Import-Module LabCert` to find it?

    ??? question "Answer"
        In a folder called `LabCert` inside one of the folders in `$env:PSModulePath`, such as `Documents\WindowsPowerShell\Modules` for one user.

2. What does `Export-ModuleMember` do?

    ??? question "Answer"
        It chooses which functions the module shares. Anything not listed stays private to the module.

3. Why do you need `Import-Module -Force` while you're working on a module?

    ??? question "Answer"
        Without it, `Import-Module` sees the module is already loaded and does nothing, so you keep running the old version of your code.

4. Name two things a manifest adds to a module.

    ??? question "Answer"
        Any two of: a version number, an author and description, the list of exported functions, and what the module needs to run.
