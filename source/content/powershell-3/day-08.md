# Day 8: Just Enough Administration (JEA)

**Goal:** build an endpoint that lets someone check certificates and restart IIS on a server, and nothing else, without making them an administrator.

**Time:** about 20 minutes reading, 40 minutes lab.

## Read

### The problem JEA solves

The help desk needs to restart IIS on the web servers when the site hangs. Today that means one of two bad choices: give them admin rights on every web server, or have them call you at 2 AM.

**Just Enough Administration** (JEA) is the third choice. It's a special PowerShell remoting endpoint where:

- people connect with their **own** account, which has **no** admin rights on the server,
- they can run **only** the commands you list, with **only** the parameter values you allow,
- the commands run as a temporary admin account that exists only for that session, and
- everything they type is recorded in a transcript.

### The two files

A JEA endpoint is built from two files:

| File | Extension | Answers |
| --- | --- | --- |
| **Role capability** | `.psrc` | *what* can be run: which cmdlets, functions and programs, and which parameter values |
| **Session configuration** | `.pssc` | *who* gets which role, *as which account* it runs, and where transcripts go |

Roles are reusable: one `WebOperator.psrc` can be given to the help desk on every web server.

### Role capability files

You make one with `New-PSRoleCapabilityFile`. It must live in a folder called **RoleCapabilities** inside a module folder, because that's where PowerShell looks for it by name:

```{.powershell .no-try}
C:\Program Files\WindowsPowerShell\Modules\LabTools\RoleCapabilities\WebOperator.psrc
```

The key settings:

- **`VisibleCmdlets`**: cmdlets they may run. A plain name allows every parameter. A hashtable limits the parameters and their values:

    ```{.powershell .no-try}
    @{ Name = 'Restart-Service'; Parameters = @{ Name = 'Name'; ValidateSet = 'W3SVC', 'WAS' } }
    ```

    That allows `Restart-Service -Name W3SVC` and `-Name WAS`, and nothing else.

- **`VisibleFunctions`**: functions they may run, usually from a module you wrote. A function runs with full access *inside*, so a function that wraps several steps is often safer than allowing each cmdlet.
- **`VisibleExternalCommands`**: programs like `C:\Windows\System32\whoami.exe`, by full path.

### Session configuration files

`New-PSSessionConfigurationFile` makes the `.pssc`. The settings that matter most:

- **`SessionType = 'RestrictedRemoteServer'`**: start with almost nothing visible. Always use this for JEA.
- **`RunAsVirtualAccount = $true`**: commands run as a temporary local admin account created for the session and removed after.
- **`TranscriptDirectory`**: where every session's transcript goes.
- **`RoleDefinitions`**: which group gets which role: `@{ 'LAB\Web Operators' = @{ RoleCapabilities = 'WebOperator' } }`.

Check the file with `Test-PSSessionConfigurationFile`, then register it with `Register-PSSessionConfiguration`. Registering restarts WinRM, so plan it.

### Connecting

People connect by naming the endpoint:

```{.powershell .no-try}
Enter-PSSession -ComputerName LAB-WEB01 -ConfigurationName WebOps
Invoke-Command -ComputerName LAB-WEB01 -ConfigurationName WebOps -ScriptBlock { Restart-Service -Name W3SVC }
```

Inside, `Get-Command` lists only what they're allowed. Anything else is "not recognized", as if it didn't exist.

### What to be careful of

A JEA role is only as safe as the commands in it. Some commands hand back everything:

- `Invoke-Expression`, `Start-Process`, `Add-Type`, `New-Service`: run anything.
- `Set-Content` or `Copy-Item` with any path: overwrite a script that an admin runs later.
- A function that takes a script block or a path and runs it.

Allow the narrowest thing that does the job: a function with a fixed task beats a cmdlet with open parameters.

!!! warning "Security"
    Never put `Invoke-Expression`, `Start-Process`, `Add-Type`, or an unrestricted `Set-Content` in a role capability. Any one of them turns "can restart IIS" into "can do anything as an administrator". Review a role file as carefully as you'd review admin group membership, because that's what it is.

!!! tip "Same command, different spelling"
    You'll see an endpoint used with `Enter-PSSession -ComputerName LAB-WEB01 -ConfigurationName WebOps`, with `Invoke-Command ... -ConfigurationName WebOps`, or with `New-PSSession -ConfigurationName WebOps` followed by `Invoke-Command -Session $s`. All three connect to the same endpoint with the same limits.

## Try it

The practice console plays the part of LAB-WEB01, and your account is in the pretend **LAB\Web Operators** group. Make the role capability file:

```powershell
$role = 'C:\Program Files\WindowsPowerShell\Modules\LabTools\RoleCapabilities\WebOperator.psrc'
New-PSRoleCapabilityFile -Path $role -Description 'Check certificates and restart IIS' `
    -VisibleCmdlets 'Get-Service', @{ Name = 'Restart-Service'; Parameters = @{ Name = 'Name'; ValidateSet = 'W3SVC', 'WAS' } } `
    -VisibleFunctions 'Get-LabCertStatus', 'Restart-LabSite'
Get-Content -Path $role
```

Make the session configuration file, check it and register it:

```powershell
New-PSSessionConfigurationFile -Path C:\Lab\JEA\WebOps.pssc -SessionType RestrictedRemoteServer `
    -RunAsVirtualAccount -TranscriptDirectory C:\Lab\Transcripts `
    -RoleDefinitions @{ 'LAB\Web Operators' = @{ RoleCapabilities = 'WebOperator' } }
Test-PSSessionConfigurationFile -Path C:\Lab\JEA\WebOps.pssc
Register-PSSessionConfiguration -Name WebOps -Path C:\Lab\JEA\WebOps.pssc
Get-PSSessionConfiguration -Name WebOps
```

Connect and see what's visible:

```powershell
Invoke-Command -ComputerName LAB-WEB01 -ConfigurationName WebOps -ScriptBlock { Get-Command }
```

What's allowed, and what isn't:

```powershell
Invoke-Command -ComputerName LAB-WEB01 -ConfigurationName WebOps -ScriptBlock { Get-LabCertStatus }
Invoke-Command -ComputerName LAB-WEB01 -ConfigurationName WebOps -ScriptBlock { Restart-Service -Name W3SVC -PassThru }
Invoke-Command -ComputerName LAB-WEB01 -ConfigurationName WebOps -ScriptBlock { Restart-Service -Name WinRM }
Invoke-Command -ComputerName LAB-WEB01 -ConfigurationName WebOps -ScriptBlock { Remove-Item -Path C:\Lab\Config\appsettings.json }
```

## Example script

```powershell
<#
.SYNOPSIS
    Builds and registers the WebOps JEA endpoint: certificate checks and
    IIS restarts for the Web Operators group, nothing else.

.DESCRIPTION
    Writes the role capability file into the LabTools module, writes the
    session configuration file, tests it, and registers it. With -WhatIf it
    shows what it would do. Run it on each web server, by name.

.EXAMPLE
    .\day-08-New-WebOpsEndpoint.ps1 -WhatIf
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [string]$Group = 'LAB\Web Operators',
    [string]$EndpointName = 'WebOps'
)

$moduleRoot = 'C:\Program Files\WindowsPowerShell\Modules\LabTools'
$rolePath = Join-Path -Path $moduleRoot -ChildPath 'RoleCapabilities\WebOperator.psrc'
$confPath = "C:\Lab\JEA\$EndpointName.pssc"

if (-not (Test-Path -Path $moduleRoot)) { throw "LabTools module not found at $moduleRoot" }

$roleSplat = @{
    Path             = $rolePath
    Description      = 'Check certificates and restart IIS'
    VisibleCmdlets   = 'Get-Service', @{ Name = 'Restart-Service'; Parameters = @{ Name = 'Name'; ValidateSet = 'W3SVC', 'WAS' } }
    VisibleFunctions = 'Get-LabCertStatus', 'Restart-LabSite'
}
$confSplat = @{
    Path                = $confPath
    SessionType         = 'RestrictedRemoteServer'
    RunAsVirtualAccount = $true
    TranscriptDirectory = 'C:\Lab\Transcripts'
    RoleDefinitions     = @{ $Group = @{ RoleCapabilities = 'WebOperator' } }
}

if ($PSCmdlet.ShouldProcess($rolePath, 'Write role capability file')) {
    New-PSRoleCapabilityFile @roleSplat
}
if ($PSCmdlet.ShouldProcess($confPath, 'Write session configuration file')) {
    New-PSSessionConfigurationFile @confSplat
    if (-not (Test-PSSessionConfigurationFile -Path $confPath)) { throw "$confPath isn't valid. Nothing was registered." }
}
if ($PSCmdlet.ShouldProcess("$env:COMPUTERNAME endpoint $EndpointName", 'Register (restarts WinRM)')) {
    Register-PSSessionConfiguration -Name $EndpointName -Path $confPath -Force
    Get-PSSessionConfiguration -Name $EndpointName | Select-Object -Property Name, RunAsUser, Permission
}
```

!!! note "More than one way"
    Two genuinely different ways to let the help desk restart IIS:

    - **A JEA endpoint**, as here: they connect with their own account, can run only the listed commands, and everything is transcribed.
    - **A scheduled task they can trigger**, which runs a fixed script as a service account: simpler to set up, but they can't pass any values and there's no record of who started it unless you add one.

!!! info "Automate it"
    The example script makes the endpoint the same on every web server. Run it on each server by name, record the names in the change, and check each with `Get-PSSessionConfiguration -Name WebOps`.

## Lab

1. Build the role capability and session configuration files from **Try it**, test the configuration, and register it.
2. Connect and run `Get-Command`. How many commands can a Web Operator see?
3. Restart W3SVC through the endpoint. Then try WinRM. What stops it?
4. Try `Remove-Item` and `Stop-Computer` through the endpoint. What error do you get, and why is it "not recognized" rather than "access denied"?
5. Try connecting to LAB-WEB02 with `-ConfigurationName WebOps`. Why does it fail?
6. Unregister the endpoint (`Unregister-PSSessionConfiguration -Name WebOps`), then run the example script with `-WhatIf` and then without it. Connect again and check it works.
7. On your lab VM: add `Restart-LabSite` and `Get-LabCertStatus` to your own module, build a JEA endpoint for them, and connect with a non-admin test account. Find the session's transcript afterwards.

## Check yourself

1. What does the role capability file decide, and what does the session configuration file decide?

    ??? question "Answer"
        The role capability (`.psrc`) decides what can be run. The session configuration (`.pssc`) decides who gets which role, which account the commands run as, and where transcripts go.

2. Where must a `.psrc` file be saved?

    ??? question "Answer"
        In a folder called `RoleCapabilities` inside a module folder, such as `C:\Program Files\WindowsPowerShell\Modules\LabTools\RoleCapabilities`.

3. Why is allowing `Restart-Service` with `ValidateSet = 'W3SVC', 'WAS'` safer than allowing `Restart-Service`?

    ??? question "Answer"
        It limits which services they can restart. Plain `Restart-Service` would let them restart anything, including services the server depends on.

4. Name a command that should never be in a JEA role, and say why.

    ??? question "Answer"
        `Invoke-Expression` (or `Start-Process`, `Add-Type`, unrestricted `Set-Content`): each can run or plant any code, which turns a limited role into full admin rights.
