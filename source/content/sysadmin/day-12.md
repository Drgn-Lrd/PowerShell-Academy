# Day 12: IIS 10 fundamentals

**Goal:** know what sites, application pools and bindings are, where their settings live, and how to see and create them in IIS Manager, with appcmd and with PowerShell.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### The three pieces

- A **site** is a website IIS serves: a name, an ID, a folder on disk (its **physical path**) and one or more bindings.
- A **binding** says which requests belong to the site: protocol (http or https), IP address (`*` for any), port, and an optional host name. `https *:443:lab-web01.lab.local` means "https on port 443, any IP, for the name lab-web01.lab.local". Two sites can't share the same binding.
- An **application pool** (app pool) is the worker process (`w3wp.exe`) that runs a site's code, under its own identity. Sites in separate pools can't crash each other, and you can recycle one pool without touching the rest.

The site's root application is assigned to one pool. "LabApp runs in LabAppPool" is the sentence to remember.

### Where the settings live

- **applicationHost.config** in `C:\Windows\System32\inetsrv\config` holds the server-wide settings: every site, binding and app pool. IIS Manager, appcmd and PowerShell all read and write this one file.
- **web.config** in a site's folder (and its subfolders) holds settings for that site or folder. A mistake in a web.config breaks that site or folder (Day 14), not the whole server.

Back up `applicationHost.config` before a big change. IIS also keeps automatic copies in `C:\inetpub\history`.

### Three ways to see and change IIS

**The click way: IIS Manager** (`inetmgr`). Sites and Application Pools in the left pane; **Bindings**, **Basic Settings** and **Advanced Settings** in the right pane. Good for exploring and one-off changes.

**The command way: appcmd.** The IIS command-line tool, at `C:\Windows\System32\inetsrv\appcmd.exe`. Its output is text:

```{.powershell .no-try}
C:\Windows\System32\inetsrv\appcmd.exe list site
C:\Windows\System32\inetsrv\appcmd.exe list apppool
C:\Windows\System32\inetsrv\appcmd.exe add apppool /name:LabTest2Pool
C:\Windows\System32\inetsrv\appcmd.exe add site /name:LabTest2 /physicalPath:C:\inetpub\LabTest /bindings:http/*:8082:
C:\Windows\System32\inetsrv\appcmd.exe set app "LabTest2/" /applicationPool:LabTest2Pool
```

**The PowerShell way.** Two modules ship with IIS 10. **IISAdministration** is the newer one (`Get-IISSite`, `New-IISSite`, `Get-IISAppPool`); **WebAdministration** is older but still everywhere (`New-WebAppPool`, `New-Website`, `Get-WebBinding`, the `IIS:\` drive):

```{.powershell .no-try}
Get-IISSite
Get-IISAppPool
Get-WebBinding -Name LabApp
New-WebAppPool -Name LabTestPool
New-Website -Name LabTest -Port 8081 -PhysicalPath C:\inetpub\LabTest -ApplicationPool LabTestPool
```

PowerShell gives objects, so "list the bindings of every site on both web servers" is one `Invoke-Command`.

!!! abstract "Ticket it"
    For a new site, note the site name, folder, every binding, the app pool and its identity, on each server by name. Paste `Get-IISSite` and `Get-IISAppPool` output from after the change.

!!! success "Name it"
    Two web servers behind a load balancer must have the same sites, bindings and pools. Check both by name: a binding that's on LAB-WEB01 but not LAB-WEB02 fails for half the users.

!!! warning "Security"
    Give each site its own app pool, running as its built-in app pool identity or a dedicated service account with only the rights it needs. Never run an app pool as a domain admin or as LocalSystem to "make it work".

## Try it

What sites and app pools does this web server have?

```powershell
Get-IISSite
Get-IISAppPool
```

Every binding on both web servers, in one table:

```powershell
Invoke-Command -ComputerName LAB-WEB01, LAB-WEB02 -ScriptBlock { Get-WebBinding } |
    Select-Object -Property PSComputerName, protocol, bindingInformation, sslFlags
```

The same information from appcmd, as text:

```powershell
C:\Windows\System32\inetsrv\appcmd.exe list site
C:\Windows\System32\inetsrv\appcmd.exe list apppool
```

Create a test site with its own app pool, the PowerShell way:

```powershell
New-Item -Path C:\inetpub\LabTest -ItemType Directory -Force | Out-Null
Set-Content -Path C:\inetpub\LabTest\index.html -Value '<h1>LabTest</h1>'
New-WebAppPool -Name LabTestPool
New-Website -Name LabTest -Port 8081 -PhysicalPath C:\inetpub\LabTest -ApplicationPool LabTestPool
Get-IISSite -Name LabTest
Get-ItemProperty -Path 'IIS:\Sites\LabTest' -Name applicationPool
```

## Example script

```powershell
<#
    Sysadmin Day 12 example: an IIS inventory of every web server.

    One row per binding: server, site, binding, and the app pool with its
    state. Run it on all web servers to check they match, and
    paste it into the ticket after any IIS change.
#>
param(
    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02')
)

Invoke-Command -ComputerName $ComputerName -ScriptBlock {
    $pools = @{}
    foreach ($pool in Get-IISAppPool) { $pools[$pool.Name] = $pool.State }

    foreach ($site in Get-IISSite) {
        $poolName = Get-ItemProperty -Path "IIS:\Sites\$($site.Name)" -Name applicationPool
        foreach ($binding in Get-WebBinding -Name $site.Name) {
            [pscustomobject]@{
                Server    = $env:COMPUTERNAME
                Site      = $site.Name
                State     = $site.State
                Binding   = "$($binding.protocol) $($binding.bindingInformation)"
                Folder    = $site.PhysicalPath
                AppPool   = "$poolName ($($pools[$poolName]))"
            }
        }
    }
} | Select-Object -Property Server, Site, Binding, AppPool
```

!!! example "Three ways"
    Creating a site with its own app pool:

    - **Click:** IIS Manager > Application Pools > Add, then Sites > Add Website, picking the pool.
    - **Command:** appcmd `add apppool`, `add site` and `set app`, or `New-WebAppPool` and `New-Website` in PowerShell.
    - **At scale:** the PowerShell commands in a script run with `Invoke-Command` on every web server, then the inventory to prove they match.

!!! info "Automate it"
    An inventory saved after every change gives you a record of how each server's IIS looked, and comparing two servers' inventories with `Compare-Object` finds the binding someone added to only one of them.

## Lab

1. Run the first **Try it** block. Which sites and pools exist, and which pool runs LabApp?
2. Run the bindings block. What's different between LAB-WEB01 and LAB-WEB02's https bindings?
3. Run the appcmd block. What does appcmd show that `Get-IISSite` doesn't, and the other way round?
4. Create LabTest with the fourth block, then create LabTest2 on port 8082 with its own pool the appcmd way (the commands in **Read**).
5. Run the example script (`C:\Lab\Scripts\day-12-Get-IISInventory.ps1`). Which pool is stopped, and on which server?
6. On your lab VM: open IIS Manager, find LabTest and its binding, and change its pool in Basic Settings.
7. Write the ticket note for the new site: name, folder, binding, pool, server.

## Check yourself

1. What's a binding, and what are its four parts?

    ??? question "Answer"
        What tells IIS which requests belong to a site: protocol, IP address, port and an optional host name.

2. Why give each site its own app pool?

    ??? question "Answer"
        A crash or recycle in one pool doesn't affect the other sites, and each pool can run under an identity with only the rights its site needs.

3. Where do IIS server-wide settings live?

    ??? question "Answer"
        In applicationHost.config in C:\Windows\System32\inetsrv\config. Per-site and per-folder settings go in web.config files.

4. Why compare the IIS inventory of two load-balanced web servers?

    ??? question "Answer"
        They must match. A site, binding or pool that exists on only one of them fails for the users sent to the other.
