# Day 4: Get-Help is your best friend

**Goal:** answer your own questions about any command, even on a network with no internet access.

**Time:** about 15 minutes reading, 20 minutes lab.

## Read

Every cmdlet has a help page built in. Experienced admins look things up all the time. The difference is that they know where to look.

```powershell
Get-Help Get-Service              # short help
Get-Help Get-Service -Examples    # just the examples (often the most useful part)
Get-Help Get-Service -Full        # everything, including every parameter
Get-Help Get-Service -Parameter Name   # one parameter only
Get-Help Get-Service -ShowWindow  # a searchable window (Windows PowerShell 5.1)
Get-Help Get-Service -Online      # the web version, if you have internet access
```

### Help needs updating

Fresh Windows installs ship with only basic help. To get the full pages, update them. In Windows PowerShell 5.1, run this in an **elevated** window:

```powershell
Update-Help
```

Some modules have no downloadable help, so a few red errors at the end are normal.

### Help without internet access

Secure networks often have no internet access. Help still works:

1. On a machine **with** internet access, save the help files:
    ```powershell
    Save-Help -DestinationPath 'C:\HelpFiles' -Module *
    ```
2. Copy the folder to a share the secure network can reach (following your organization's rules for moving files in).
3. On each offline machine, update from the share:
    ```powershell
    Update-Help -SourcePath '\\FILESERVER\HelpFiles'
    ```

!!! info "Automate it"
    Step 3 is the same command on every machine. That's a perfect candidate for running against a server list, which you'll learn on Day 19.

### About topics

Concepts, not commands, have their own pages called **about topics**:

```powershell
Get-Help about_*                      # list them
Get-Help about_Comparison_Operators   # how -eq, -like and friends work
Get-Help about_Pipelines              # how the pipeline works
```

### Searching help

`Get-Help` takes wildcards and searches inside pages:

```powershell
Get-Help *service*
Get-Help -Name 'restart'      # finds pages that mention "restart"
```

## Try it

```powershell
Get-Help Get-ChildItem -Examples
Get-Help about_Wildcards
Get-Help Stop-Service -Parameter Force
```

## Example script

```powershell
<#
    Day 4 example: keep help current on a machine with no internet access.

    Assumes someone has already run Save-Help on an internet-connected
    machine and copied the files to the share below.

    Run in an ELEVATED Windows PowerShell 5.1 window.
#>

# Where the saved help files live. Change this to your share.
$helpSource = '\\FILESERVER\HelpFiles'

# Check the share is reachable before trying. Test-Path returns True or False.
if (-not (Test-Path -Path $helpSource)) {
    # Write-Warning prints in yellow so it stands out.
    Write-Warning "Can't reach $helpSource. Check the path and your access."
    return    # stop the script here
}

# Update help from the share.
# -ErrorAction SilentlyContinue hides the normal "no help for this module" errors,
# and -ErrorVariable collects them in $helpErrors in case we want to look later.
Update-Help -SourcePath $helpSource -ErrorAction SilentlyContinue -ErrorVariable helpErrors

# Report how it went.
Write-Output "Help updated from $helpSource on $env:COMPUTERNAME."
Write-Output "Modules with no help available: $($helpErrors.Count)"
```

## Lab

Use only help to answer these. Write your answers down.

1. What parameter of `Get-ChildItem` shows hidden files?
2. What does the `-Force` parameter of `Stop-Service` do?
3. Find an example in `Get-Help Get-Process -Examples` that sorts processes. What does it sort by?
4. Which about topic explains the `-like` operator?
5. Run `Get-Help Restart-Computer -Full`. Which parameter makes it wait until the machine is back?
6. If your lab has internet access, run `Update-Help` in an elevated window and compare `Get-Help Get-Service -Full` before and after.

## Check yourself

1. Which `Get-Help` parameter is usually the fastest way to learn a new command?

    ??? question "Answer"
        `-Examples`.

2. How do you get help onto a machine with no internet access?

    ??? question "Answer"
        `Save-Help` on a connected machine, copy the files over by your organization's approved route, then `Update-Help -SourcePath` on the offline machine.

3. Where would you look to learn how comparison operators work?

    ??? question "Answer"
        `Get-Help about_Comparison_Operators`.
