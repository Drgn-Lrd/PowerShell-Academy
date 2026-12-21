# Day 13: Backup, restore and rebuild

**Goal:** back up a server's IIS configuration and certificates, put a configuration back after a mistake, rebuild a site on a clean server from scripts, and prove the rebuild matches the original.

**Time:** about 20 minutes reading, 40 minutes lab.

## Read

### What makes up a web server

If LAB-WEB01 died tonight, what would you need to build its replacement?

| Part | Where it lives | How you get it back |
| --- | --- | --- |
| IIS configuration | `C:\Windows\System32\inetsrv\config\applicationHost.config` (plus `administration.config`, `redirection.config`) | A configuration backup on the same server, or a rebuild script |
| Roles and features | Windows | `Install-WindowsFeature` from a list |
| Site content | `C:\inetpub\<site>` | The deployment package (Day 9), not a copy of the server |
| Per-server files | `appsettings.json` and the like | Kept with the server's record, or rebuilt from the data in it |
| Certificates and their private keys | `Cert:\LocalMachine\My` | A password-protected PFX export, or a new certificate from your CA |

### Three kinds of copy

1. **Configuration history** (Day 2): IIS saves `applicationHost.config` to `C:\inetpub\history` on its own when it changes. Good for "what changed yesterday", but only the last 10 or so copies, and only on that server.
2. **Configuration backups:** `Backup-WebConfiguration -Name <name>` saves the configuration files to `C:\Windows\System32\inetsrv\backup\<name>`, and `Restore-WebConfiguration` puts them back. Take one before every change you make by hand, named for the ticket. It restores **everything** on the server to that moment: every site and pool, not just the one you broke.
3. **Rebuild scripts:** a script (or a data file and a script, Day 14) that builds the pools, sites and bindings from nothing. This is your real disaster plan: it works on a new server, and it's readable, so a reviewer can see exactly what a server should have.

### Why not copy applicationHost.config to a new server?

It's tempting, and it mostly works, until it doesn't. The file names sites by ID, can reference features the new server lacks, and holds secrets (app pool passwords, for example) **encrypted with keys that belong to the old server**. On the new server those secrets don't decrypt. Rebuild with a script instead, and treat the old file as a reference to compare against.

### Certificates

A site's certificate is only useful with its **private key**. To move one, export it with the key to a `.pfx` file protected by a strong password (from the vault, never typed into a script), copy it to the new server, import it into `Cert:\LocalMachine\My`, and bind it. Then delete the `.pfx` from places it doesn't need to be. Remember the name: a certificate for `lab-web01.lab.local` is valid only when users reach the server by that name.

### Prove the rebuild matches

A rebuild isn't done until you've compared it with the original: the same pools with the same settings, the same sites with the same paths and bindings, the same files (by hash, Day 9), and the site answering. Compare objects, not screenshots: export both servers' settings the same way and let `Compare-Object` list the differences.

!!! example "Three ways"
    Making sure you can rebuild a web server:

    - **Click:** IIS Manager's **Shared Configuration** > **Export Configuration**, and a certificate export from the Certificates console.
    - **Command:** `Backup-WebConfiguration` on one server before a change, and `Export-PfxCertificate` for its certificate.
    - **At scale:** a rebuild script plus today's example script, which exports the pools, sites and bindings from any two servers the same way and lists every difference.

!!! abstract "Ticket it"
    For a backup or restore: the backup's name and server, why you restored it (what broke and when), what else on the server went back with it, and the checks after. For a rebuild drill: the source and target servers, what was rebuilt, the certificate's thumbprint, and the comparison result.

!!! success "Name it"
    Name backups after the ticket and the server: `CHG1234-LAB-WEB01-before`. "backup1" on five servers tells nobody which one to restore.

!!! info "Automate it"
    A rebuild you've only done by hand is a rebuild you can't promise. Script it, run it on a spare server now and then, and compare: that's the only proof it still works.

!!! warning "Security"
    A PFX file and its password together are the server's identity. Keep the password in the vault, never in the script or the ticket, store PFX files only where your policy allows, and delete working copies after the import.

## Try it

A backup named for the ticket, and where it went:

```powershell
Backup-WebConfiguration -Name 'CHG1234-LAB-WEB01-before'
Get-WebConfigurationBackup
Get-ChildItem -Path 'C:\Windows\System32\inetsrv\backup\CHG1234-LAB-WEB01-before' | Select-Object -Property Name, Length
```

A mistake: the wrong site is removed. Then the restore:

```powershell
Remove-Website -Name LabApp
Get-Website | Select-Object -Property Name, State
Restore-WebConfiguration -Name 'CHG1234-LAB-WEB01-before'
Get-Website | Select-Object -Property Name, State
```

LAB-WEB03 is a fresh server with IIS installed and nothing else:

```powershell
Invoke-Command -ComputerName LAB-WEB03 -ScriptBlock { Get-Website; Get-ChildItem -Path IIS:\AppPools | Select-Object -Property Name, State; Get-ChildItem -Path Cert:\LocalMachine\My }
```

LabApp's certificate on LAB-WEB01, exported with its key:

```powershell
$cert = Get-ChildItem -Path Cert:\LocalMachine\My | Where-Object -Property Subject -eq 'CN=lab-web01.lab.local'
$password = Get-Secret -Name LabPfxPassword
Export-PfxCertificate -Cert $cert -FilePath 'C:\Lab\Certs\labapp-web01-rebuild.pfx' -Password $password
```

## Example script

```powershell
<#
    IIS Day 13 example: compare two web servers' IIS setup, setting by setting.

    Exports the app pools (runtime, start mode, identity, idle timeout), the
    sites (folder, pool) and the bindings from each server the same way, and
    lists every difference. No output after the header means they match.
#>
param(
    [string]$ReferenceComputer = 'LAB-WEB01',
    [string]$DifferenceComputer = 'LAB-WEB03'
)

function Get-IisDefinition([string]$ComputerName) {
    Invoke-Command -ComputerName $ComputerName -ScriptBlock {
        foreach ($pool in Get-ChildItem -Path IIS:\AppPools) {
            $p = Get-ItemProperty -Path "IIS:\AppPools\$($pool.Name)"
            [pscustomobject]@{ Item = "Pool $($pool.Name)"; Setting = 'Runtime'; Value = $p.managedRuntimeVersion }
            [pscustomobject]@{ Item = "Pool $($pool.Name)"; Setting = 'StartMode'; Value = $p.startMode }
            [pscustomobject]@{ Item = "Pool $($pool.Name)"; Setting = 'Identity'; Value = $p.processModel.identityType }
            [pscustomobject]@{ Item = "Pool $($pool.Name)"; Setting = 'IdleTimeout'; Value = [string]$p.processModel.idleTimeout }
        }
        foreach ($site in Get-Website) {
            [pscustomobject]@{ Item = "Site $($site.Name)"; Setting = 'Path'; Value = $site.PhysicalPath }
            [pscustomobject]@{ Item = "Site $($site.Name)"; Setting = 'Pool'; Value = $site.ApplicationPool }
            foreach ($b in Get-WebBinding -Name $site.Name) {
                [pscustomobject]@{ Item = "Site $($site.Name)"; Setting = 'Binding'; Value = "$($b.protocol) $($b.bindingInformation)" }
            }
        }
    } | Select-Object -Property Item, Setting, Value
}

$ref = Get-IisDefinition -ComputerName $ReferenceComputer
$dif = Get-IisDefinition -ComputerName $DifferenceComputer
"Comparing $ReferenceComputer (<=) with $DifferenceComputer (=>): $(@($ref).Count) and $(@($dif).Count) settings"
Compare-Object -ReferenceObject $ref -DifferenceObject $dif -Property Item, Setting, Value |
    Sort-Object -Property Item, Setting | Format-Table -Property SideIndicator, Item, Setting, Value -AutoSize
```

## Lab

1. Back up LAB-WEB01's configuration with a name for ticket CHG1234, and list the backups.
2. Remove the LabApp site by mistake (it's a lab), check it's gone and that `http://lab-web01:8080/` fails, then restore the backup and check again. What else would the restore have undone if someone had made another change since the backup?
3. Look at LAB-WEB03. What does it have, and what's missing to run LabApp?
4. LAB-WEB03 is the standby that would replace LAB-WEB01. Export LAB-WEB01's LabApp certificate to `C:\Lab\Certs\labapp-web01-rebuild.pfx` with the password from the vault, and copy it to `\\LAB-WEB03\C$\Lab\`.
5. Copy LabApp's content to `\\LAB-WEB03\C$\inetpub\LabApp` (in real life, from the deployment package; here, from LAB-WEB01).
6. Rebuild on LAB-WEB03 in one `Invoke-Command`: import the PFX, create `LabAppPool`, create the `LabApp` site on port 8080 with that pool, add the https binding for `lab-web01.lab.local` on 443 with SNI, and bind the certificate.
7. Run the example script (`C:\Lab\Scripts\day-13-Compare-IisServer.ps1`) before and after the rebuild. Before, what's missing? After, are there any differences left? If there are, fix them on LAB-WEB03 and run it again.
8. Request `http://lab-web03:8080/`. Then delete the PFX from `\\LAB-WEB03\C$\Lab`.
9. Write the ticket note for the drill: the backup and restore, what was rebuilt on LAB-WEB03, the certificate thumbprint, the comparison result, and the PFX cleanup.

## Check yourself

1. You restore a configuration backup to undo one bad change. What else goes back?

    ??? question "Answer"
        Everything in IIS's configuration on that server: every site, pool and setting changed since the backup, not just the one you meant.

2. Why rebuild a new server from a script instead of copying applicationHost.config to it?

    ??? question "Answer"
        Secrets in the file are encrypted with the old server's keys, IDs and features may not match, and a script shows exactly what the server should have.

3. What do you need to move a site's certificate to another server?

    ??? question "Answer"
        The certificate with its private key, exported to a password-protected PFX, the password (from the vault), and an import into Cert:\LocalMachine\My on the new server.

4. When is a rebuild finished?

    ??? question "Answer"
        When a comparison shows the same pools, settings, sites, bindings and files as the original, and the site answers.
