# Day 7: Windows Server 2022, three ways

**Goal:** add a role or feature the right way for the job (Server Manager, PowerShell or DISM), and report which servers have it, by exact name.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### Roles, role services and features

Windows Server keeps optional parts switched off until you need them:

- A **role** is a big job the server does: **Web Server (IIS)**, **File and Storage Services**.
- A **role service** is a piece of a role: **Tracing** and **HTTP Logging** are role services of IIS.
- A **feature** supports the server rather than serving users: **Windows Server Backup**, **Telnet Client**, **SMB 1.0**.

Fewer installed parts means fewer things to patch and fewer ways in. That's why a security baseline (Day 10) checks for features that shouldn't be there, like SMB 1.0.

### The click way: Server Manager

**Server Manager** > **Manage** > **Add Roles and Features** walks you through it: pick the server, tick the role or feature, accept anything it depends on, then **Install**. **Remove Roles and Features** is on the same menu. It's the easiest way to explore what exists, and Server Manager can manage other servers you've added to it.

It's the slowest way to do the same change on many servers, and the hardest to prove afterward: there's no record of what you ticked unless you take screenshots.

### The command way: PowerShell

The **ServerManager** module ships with Windows Server:

```{.powershell .no-try}
Get-WindowsFeature                                  # everything, with [X] for installed
Get-WindowsFeature -Name Web-*                      # just the IIS parts
Install-WindowsFeature -Name Web-Http-Tracing       # add one
Install-WindowsFeature -Name Web-Http-Tracing -ComputerName LAB-WEB02   # on another server
Uninstall-WindowsFeature -Name FS-SMB1              # remove one
```

Feature names (like `Web-Http-Tracing`) are the short names; the display name (`Tracing`) is what Server Manager shows. `Install-WindowsFeature` tells you whether a restart is needed, which goes in the ticket. Add `-WhatIf` to see what it would do first.

### The other command way: DISM

**DISM** (Deployment Image Servicing and Management) works on Windows features too. It's handy on Server Core, in recovery, and for images, and it uses *different names*:

```{.powershell .no-try}
dism /online /get-features /format:table
dism /online /get-featureinfo /featurename:IIS-HttpTracing
dism /online /enable-feature /featurename:IIS-HttpTracing /all
```

`Web-Http-Tracing` in PowerShell is `IIS-HttpTracing` in DISM. `/all` also enables anything it depends on. DISM's output is text, so it's harder to use in a script than objects from `Get-WindowsFeature`.

### At scale: check every server by name

The question that matters after a change is "which servers have it now?", answered for every name on the list:

```{.powershell .no-try}
Invoke-Command -ComputerName (Get-Content C:\Lab\servers.txt) -ScriptBlock {
    Get-WindowsFeature -Name Web-Http-Tracing
} | Select-Object PSComputerName, Name, InstallState
```

A table with one row per server is something you can paste into a ticket and tick off.

!!! abstract "Ticket it"
    Note which way you used, the exact feature name, each server by name, and whether it needed a restart. Paste the per-server table from after the change as proof.

!!! success "Name it"
    "Installed Tracing on the web servers" can't be checked. "Installed Web-Http-Tracing on LAB-WEB02 (LAB-WEB01 already had it); LAB-SQL01 not a web server, skipped" can.

!!! warning "Security"
    Install only what the server's job needs, and remove what it doesn't. Each feature adds code to patch. If a baseline (STIG or CIS) says a feature must be off, a change that adds it needs approval first.

## Try it

What IIS parts are on this server (LAB-WEB01)?

```powershell
Get-WindowsFeature -Name Web-*
```

Is the Tracing role service (used for Failed Request Tracing on Day 14) on every lab server?

```powershell
Invoke-Command -ComputerName LAB-WEB01, LAB-WEB02, LAB-SQL01 -ScriptBlock {
    Get-WindowsFeature -Name Web-Http-Tracing
} | Select-Object -Property PSComputerName, Name, InstallState
```

Look at it the DISM way. Same feature, different name:

```powershell
dism /online /get-featureinfo /featurename:IIS-HttpTracing
```

Preview adding it to LAB-WEB02, then add it:

```powershell
Install-WindowsFeature -Name Web-Http-Tracing -ComputerName LAB-WEB02 -WhatIf
Install-WindowsFeature -Name Web-Http-Tracing -ComputerName LAB-WEB02
```

## Example script

```powershell
<#
    Sysadmin Day 7 example: which servers have a feature?

    Asks every server on the list for one feature and reports one row per
    server, by exact name, including servers that didn't answer.
    Paste the output into the ticket before and after a change.
#>
param(
    # The short feature name, like Web-Http-Tracing (not the display name).
    [Parameter(Mandatory)]
    [string]$Name,

    [string[]]$ComputerName = (Get-Content -Path C:\Lab\servers.txt)
)

foreach ($server in $ComputerName) {
    try {
        $feature = Invoke-Command -ComputerName $server -ErrorAction Stop -ScriptBlock {
            param($FeatureName)
            Get-WindowsFeature -Name $FeatureName
        } -ArgumentList $Name

        [pscustomobject]@{
            Server  = $server
            Feature = $Name
            State   = $feature.InstallState
        }
    }
    catch {
        # A server that didn't answer is a finding, not something to skip.
        [pscustomobject]@{
            Server  = $server
            Feature = $Name
            State   = 'NOT REACHED'
        }
    }
}
```

!!! example "Three ways"
    Adding a role or feature:

    - **Click:** Server Manager > Add Roles and Features. Best for exploring and one-off changes.
    - **Command:** `Install-WindowsFeature` (or `dism /online /enable-feature`), with `-WhatIf` first.
    - **At scale:** `Invoke-Command` or `-ComputerName` across the server list, then a per-server report like the example.

!!! info "Automate it"
    Run the report before and after. The "before" shows exactly which servers needed the change; the "after" proves every one got it. Two tables in the ticket beat a sentence that says "done".

## Lab

1. Run the first two **Try it** blocks. Which lab servers have Web-Http-Tracing, and which don't?
2. Run the DISM block. What's the DISM name for the feature, and what state is it in on LAB-WEB01?
3. Preview and then add Web-Http-Tracing to LAB-WEB02. Did it need a restart?
4. Run the example script (`C:\Lab\Scripts\day-07-Get-FeatureReport.ps1 -Name Web-Http-Tracing`). Which server could it not reach, and why does that matter?
5. On your lab VM: add a feature with Server Manager, then remove it with `Uninstall-WindowsFeature`, and check with `Get-WindowsFeature` each time.
6. Write the ticket note for step 3: the way you used, the feature, each server by name and the result.

## Check yourself

1. What's the difference between a feature's name and its display name?

    ??? question "Answer"
        The name (Web-Http-Tracing) is what PowerShell uses; the display name (Tracing) is what Server Manager shows. DISM uses a third name (IIS-HttpTracing).

2. Why report "NOT REACHED" instead of skipping a server?

    ??? question "Answer"
        A server that didn't answer hasn't been checked or changed. Skipping it is how a server gets missed.

3. When is DISM the better choice?

    ??? question "Answer"
        On Server Core, in recovery, or when working on Windows images. For everyday checks across servers, Get-WindowsFeature gives objects that are easier to report on.

4. Why install only the features a server's job needs?

    ??? question "Answer"
        Every installed part is more code to patch and more ways in. Baselines check for features that shouldn't be there.
