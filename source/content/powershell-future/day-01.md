# Session 1: Windows PowerShell and PowerShell 7

**Goal:** know why there are two PowerShells, which one gets new features, how they live side by side on one machine, and how to tell which one you're in.

**Time:** about 30 minutes, including the exercise.

## Read

### Two PowerShells

Every Windows server and desktop has **Windows PowerShell 5.1**. It's part of Windows, built on the .NET Framework, and it's finished: it gets security fixes, but no new features. Everything in this site's other courses runs in it, and so does the ISE.

**PowerShell 7** is the version that gets new features. It's built on modern .NET, runs on Windows, Linux and macOS, and is open source. It doesn't replace 5.1: you install it alongside, and both keep working.

| | Windows PowerShell 5.1 | PowerShell 7 |
| --- | --- | --- |
| Program | `powershell.exe` | `pwsh.exe` |
| Comes with Windows | Yes | No, you install it |
| Built on | .NET Framework | .NET |
| New features | No | Yes |
| Runs on | Windows | Windows, Linux, macOS |
| ISE | Yes | No (Session 4) |
| `$PSVersionTable.PSEdition` | `Desktop` | `Core` |

### The names

You'll see all of these, and they're the same line of versions:

- **PowerShell Core 6:** the first cross-platform version, built on .NET Core. That's where "Core" comes from.
- **PowerShell 7:** the same thing, renamed when it caught up with most of what 5.1 could do. People still call it "PowerShell Core", and `PSEdition` still says `Core`.

So "PowerShell" on its own is ambiguous. In tickets and documentation, say "Windows PowerShell 5.1" or "PowerShell 7.x" and give the version.

### Support

PowerShell 7 follows the .NET release it's built on. **Long-term support (LTS)** releases come every two years and are supported for about three; the releases in between have shorter support. Servers should run an LTS release, upgraded on a schedule like any other software. The PowerShell support lifecycle page lists the current releases and their end dates; check it rather than trusting a date in a course.

### Side by side

Installing PowerShell 7 changes nothing about 5.1. They keep separate:

- **Programs:** `C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe` and `C:\Program Files\PowerShell\7\pwsh.exe`.
- **Profiles:** `Documents\WindowsPowerShell\` and `Documents\PowerShell\`. `$PROFILE` shows which.
- **Modules:** each has its own folders, and PowerShell 7 can also see the Windows PowerShell module folders (Session 2).
- **Settings:** execution policy is set separately for each.

A scheduled task that runs `powershell.exe` keeps running 5.1, whatever else is installed. Moving a script to 7 means changing what runs it (Session 9).

### Installing

PowerShell 7 comes as an MSI from Microsoft, through `winget` (`winget install --id Microsoft.PowerShell`), or through your software deployment tool. The MSI can turn on updates through Microsoft Update, and add PowerShell remoting (Session 5).

!!! warning "Security"
    On a managed or military-aligned network, install software only through the approved process: an approved version, from the approved source, with whatever scan or sign-off is required. PowerShell 7 is a second shell with its own execution policy and logging, so its Group Policy settings (script block logging, transcription, module logging) need setting too. Check your STIG and baseline before it goes on servers.

!!! success "Name it"
    Record which servers have PowerShell 7 and which version, by name. "PowerShell 7 is on the web servers" doesn't tell anyone which version, or whether LAB-WEB02 got it.

## Try it

The lab console is Windows PowerShell 5.1. Check what you're in:

```powershell
$PSVersionTable
$PSVersionTable.PSEdition
$PSVersionTable.PSVersion.Major
```

Where this PowerShell is installed, and where its profile would be:

```powershell
$PSHOME
$PROFILE
```

In PowerShell 7, the same lines give `Core`, `7`, `C:\Program Files\PowerShell\7` and a profile under `Documents\PowerShell`. A script can check before it does anything version-specific:

```{.powershell .no-try}
if ($PSVersionTable.PSVersion.Major -lt 7) {
    Write-Warning 'This script needs PowerShell 7. Run it with pwsh.exe.'
    return
}
```

Or let PowerShell check for you, with one line at the top of the script:

```{.powershell .no-try}
#Requires -Version 7.4
```

## Exercise

1. On your lab VM, install PowerShell 7 through the approved process (or note which version is already there).
2. Open Windows PowerShell and PowerShell 7 side by side. Run `$PSVersionTable` in each, and write down `PSVersion`, `PSEdition` and the program path.
3. Run `$PROFILE` and `Get-ExecutionPolicy -List` in each. What's different?
4. Run `$env:PSModulePath -split ';'` in each. Which folders does 7 see that 5.1 doesn't, and the other way round?
5. Write a one-line ticket note recording the install: server, version, source, and date.

## Check yourself

1. Which PowerShell gets new features?

    ??? question "Answer"
        PowerShell 7. Windows PowerShell 5.1 gets security fixes only.

2. Does installing PowerShell 7 change what `powershell.exe` runs?

    ??? question "Answer"
        No. They're side by side: powershell.exe is still 5.1, and pwsh.exe is 7.

3. What does `$PSVersionTable.PSEdition` say in each?

    ??? question "Answer"
        Desktop in Windows PowerShell 5.1, Core in PowerShell 7.

4. Why say "PowerShell 7.x" in a ticket and not just "PowerShell"?

    ??? question "Answer"
        Because the two behave differently, and "PowerShell" alone doesn't say which one or which version.
