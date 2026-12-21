# Session 6: Desired State Configuration in Windows PowerShell

**Goal:** write a DSC configuration with the DSC built into Windows PowerShell 5.1, test servers against it without changing anything, apply it to a lab server, and know where DSC is heading.

**Time:** about 45 minutes, including the exercise.

## Read

### Describe the server, not the steps

A script lists **steps**: stop this, set that. **Desired State Configuration** (DSC) describes the **state**: "the print spooler is stopped and disabled, HTTP tracing is installed". DSC then works out what, if anything, needs doing on each server. Run it again on a server that's already right and it changes nothing.

Windows PowerShell 5.1 includes DSC (often called DSC v1), so you can try it on any lab server with nothing to install. The PowerShell 7 course, Session 7, covers DSC v3, the newer standalone tool; the ideas are the same.

### Parts of DSC

| Part | What it is |
| --- | --- |
| **Configuration** | A block of PowerShell that describes the state, using the `Configuration` keyword |
| **Resource** | One kind of thing DSC can manage: `Service`, `WindowsFeature`, `File`, `Registry` and more come built in |
| **Node** | A server the configuration applies to |
| **MOF file** | What a configuration compiles to: one file per server, the instructions DSC reads |
| **Local Configuration Manager** (LCM) | The engine on each server that applies MOF files and can keep checking them |

### A configuration

```{.powershell .no-try}
Configuration WebBaseline {
    Import-DscResource -ModuleName PSDesiredStateConfiguration

    Node 'LAB-WEB01', 'LAB-WEB02' {
        Service PrintSpoolerOff {
            Name        = 'Spooler'
            State       = 'Stopped'
            StartupType = 'Disabled'
        }
        WindowsFeature HttpTracing {
            Name   = 'Web-Http-Tracing'
            Ensure = 'Present'
        }
    }
}

WebBaseline -OutputPath C:\Lab\DSC\WebBaseline    # makes LAB-WEB01.mof and LAB-WEB02.mof
```

Running the configuration like a function **compiles** it: it writes one MOF file per node and changes nothing on any server.

### Test, then apply

```{.powershell .no-try}
# Which servers are out of state, and which resources? Changes nothing.
Test-DscConfiguration -ComputerName LAB-WEB01, LAB-WEB02 -ReferenceConfiguration C:\Lab\DSC\WebBaseline\LAB-WEB01.mof

# Apply to one lab server and watch what it does
Start-DscConfiguration -Path C:\Lab\DSC\WebBaseline -ComputerName LAB-WEB01 -Wait -Verbose

# Afterwards: is it in state now?
Test-DscConfiguration -ComputerName LAB-WEB01 -Detailed
```

`-Verbose` shows each resource being tested and, only where needed, set. Run `Start-DscConfiguration` again and every resource reports it's already in state.

You can also test or set a single resource without writing a configuration at all, which is handy for checking one thing:

```{.powershell .no-try}
Invoke-DscResource -Name Service -ModuleName PSDesiredStateConfiguration -Method Test -Property @{
    Name = 'Spooler'; State = 'Stopped'; StartupType = 'Disabled'
}
```

### Separating what from where

Typing server names into the configuration gets messy fast. **Configuration data** keeps the list of nodes, and anything that differs between them, in a separate hashtable:

```{.powershell .no-try}
$ConfigurationData = @{
    AllNodes = @(
        @{ NodeName = 'LAB-WEB01'; Role = 'Web' }
        @{ NodeName = 'LAB-WEB02'; Role = 'Web' }
    )
}
# In the configuration:  Node $AllNodes.Where({ $_.Role -eq 'Web' }).NodeName { ... }
WebBaseline -ConfigurationData $ConfigurationData -OutputPath C:\Lab\DSC\WebBaseline
```

The same configuration then serves every environment; only the data changes. That's the same idea as the data files in the IIS course.

### The LCM's modes

Each server's LCM has a **ConfigurationMode**: `ApplyOnly` (apply once), `ApplyAndMonitor` (apply, then report drift without fixing it) or `ApplyAndAutoCorrect` (put drift back automatically). `Get-DscLocalConfigurationManager -CimSession LAB-WEB01` shows it. Automatic correction sounds attractive and needs real care: it silently undoes emergency fixes too. Most teams start with monitoring.

### Where DSC is going

DSC in Windows PowerShell 5.1 still works, and Microsoft isn't adding to it. DSC v3 replaces the LCM with a command-line tool you call from your own scheduler or pipeline, uses YAML or JSON documents, and can still run the classic resources through an adapter. Learning v1's ideas here (resources, test before set, configuration data) carries straight over.

!!! info "Automate it"
    Compile the configuration from a repository (Session 1), test every node nightly with `Test-DscConfiguration`, and report drift by server name. Apply only through a reviewed change.

!!! warning "Security"
    DSC runs as SYSTEM on each server, so a configuration is as powerful as a domain admin script: review every change to it. Never put passwords in a configuration in plain text; compiled MOF files keep whatever you give them, so they need encrypting with a certificate if a credential must be in them. Keep `ApplyAndAutoCorrect` off until the team has agreed how emergency changes are handled.

## Try it

The lab console doesn't run DSC, but you can see what `Test-DscConfiguration` does: for each node in the configuration data, check each resource and report whether it's in the desired state. Nothing changes:

```powershell
$ConfigurationData = @{
    AllNodes = @(
        @{ NodeName = 'LAB-WEB01'; Role = 'Web' }
        @{ NodeName = 'LAB-WEB02'; Role = 'Web' }
        @{ NodeName = 'LAB-SQL01'; Role = 'Sql' }
    )
}
$webNodes = $ConfigurationData.AllNodes | Where-Object { $_.Role -eq 'Web' }
foreach ($node in $webNodes) {
    $svc = Invoke-Command -ComputerName $node.NodeName -ScriptBlock { Get-Service -Name Spooler | Select-Object -Property Status, StartType }
    $tracing = Get-WindowsFeature -ComputerName $node.NodeName -Name Web-Http-Tracing
    [pscustomobject]@{ Node = $node.NodeName; Resource = '[Service]Spooler';             InDesiredState = ("$($svc.Status)" -eq 'Stopped') -and ("$($svc.StartType)" -eq 'Disabled') }
    [pscustomobject]@{ Node = $node.NodeName; Resource = '[WindowsFeature]HttpTracing'; InDesiredState = [bool]$tracing.Installed }
}
```

The print spooler is out of state on both web servers, and HTTP tracing is missing on LAB-WEB02. LAB-SQL01 isn't tested at all, because its role isn't Web: configuration data decides which servers each part applies to. `Start-DscConfiguration` would fix only those three resources and leave the rest alone.

## Exercise

On a lab server (DSC needs WinRM, which is on by default on Windows Server):

1. Write the `WebBaseline` configuration from the reading and compile it. Open a MOF file in Notepad and find the spooler settings.
2. Run `Test-DscConfiguration` against your lab server with the MOF as the reference. Which resources are out of state?
3. Apply it with `Start-DscConfiguration -Wait -Verbose`. Read the verbose output: which resources were set, and which were already right?
4. Apply it again. What's different in the output?
5. Start the print spooler by hand, then run `Test-DscConfiguration -Detailed`. What does it report?
6. Move the node names into configuration data with a `Role`, and add a third node with a different role that the web settings shouldn't touch.

## Check yourself

1. What does running a configuration like a function do to servers?

    ??? question "Answer"
        Nothing. It compiles the configuration into one MOF file per node.

2. Which command reports drift without changing anything?

    ??? question "Answer"
        Test-DscConfiguration.

3. What does the LCM's `ApplyAndMonitor` mode do?

    ??? question "Answer"
        Applies the configuration, then reports drift without fixing it.

4. Why keep node names in configuration data instead of in the configuration?

    ??? question "Answer"
        So the same configuration serves every server and environment, and only the data changes.

5. Why be careful with `ApplyAndAutoCorrect`?

    ??? question "Answer"
        It silently undoes any change that doesn't match, including emergency fixes, so the team needs an agreed process first.
