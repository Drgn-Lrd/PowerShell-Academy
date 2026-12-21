# Day 13: Certificates and HTTPS in IIS

**Goal:** see which certificate each https site serves and when it expires, renew and bind a certificate, prove the new one is in use, and know why config files that hold thumbprints need checking too.

**Time:** about 20 minutes reading, 30 minutes lab.

## Read

### The pieces

- The **certificate store**: web server certificates live in `Cert:\LocalMachine\My` ("Personal" in the Certificates console, `certlm.msc`). Each has a **thumbprint**, a 40-character fingerprint that identifies it exactly.
- The **private key**: a web server certificate is only useful with its private key (`HasPrivateKey` True). The app pool's identity needs permission to read it; in `certlm.msc` that's **All Tasks > Manage Private Keys**.
- The **https binding** in IIS points at one certificate by thumbprint. With **SNI** (Server Name Indication, `sslFlags` 1) several https sites can share port 443, each with its own certificate chosen by host name.

### Getting a certificate: certreq

Your certificate authority (CA) issues certificates from a **request**. `certreq` builds the request from a small `.inf` file, on the server that will use it, so the private key never leaves it:

```{.powershell .no-try}
# request.inf
[NewRequest]
Subject = "CN=lab-web01.lab.local"
KeyLength = 2048
Exportable = FALSE
MachineKeySet = TRUE
[Extensions]
2.5.29.17 = "{text}"
_continue_ = "dns=lab-web01.lab.local&dns=lab-web01"

certreq -new request.inf lab-web01.req      # send lab-web01.req to the CA
certreq -accept lab-web01.cer               # install what the CA sends back
```

Sometimes the certificate arrives as a `.pfx` file (certificate and private key together, protected by a password). `Import-PfxCertificate` puts it in the store. Keep the password in a vault, not in a script.

### Which certificate is a site actually serving?

Three places should agree:

```{.powershell .no-try}
Get-WebBinding -Name LabApp -Protocol https | Select-Object bindingInformation, certificateHash
netsh http show sslcert hostnameport=lab-web01.lab.local:443
Get-ChildItem Cert:\LocalMachine\My | Where-Object Thumbprint -eq $hash
```

`netsh http show sslcert` shows what the server's HTTP.sys really hands to browsers. If it disagrees with IIS Manager, `netsh` wins.

### Renewing and binding

1. Get the new certificate into `Cert:\LocalMachine\My` (certreq or `Import-PfxCertificate`), and check its subject, names, expiry and private key.
2. Point the https binding at the new thumbprint: **IIS Manager** > site > Bindings > Edit > pick the certificate, or in PowerShell `(Get-WebBinding -Name LabApp -Protocol https).AddSslCertificate($thumbprint, 'My')`.
3. Prove it: `netsh http show sslcert` shows the new hash, and the site answers over https.
4. Remove the old certificate only after every server and app has moved off it.

### The thumbprint in config files

Some applications don't ask IIS for the certificate: they keep the thumbprint in their own config file (`appsettings.json`, `web.config`, a service's XML) to sign tokens or call other systems. After a renewal, those files still point at the **old** thumbprint until someone changes them.

Hand-typing a 40-character hex value into several files on several servers is exactly where outages come from: one wrong character, one file missed, one hidden space copied from the Certificates console. A short script that *finds* every file still holding the old thumbprint (and a script that changes them all the same way) removes those mistakes. Today you'll write the finding part; the change itself is a careful, tested change with its own ticket.

!!! abstract "Ticket it"
    For a renewal: the old and new thumbprints, the new expiry, each server and site by name, the `netsh` output after the change, and the list of config files checked for the old thumbprint, with the result.

!!! success "Name it"
    Certificates expire per server. "Renewed the LabApp certificate" can't be checked; "LAB-WEB01 LabApp https now 4D5E…6F70, expires next year; LAB-WEB02 still on its own certificate with about 50 days left, renewal ticket opened" can.

!!! warning "Security"
    Treat private keys and `.pfx` passwords as secrets: request with non-exportable keys where you can, keep pfx files off shared folders, and keep their passwords in a vault. Never paste a private key or pfx password into a ticket.

## Try it

Which certificate does LabApp's https binding use, and when does it expire?

```powershell
$hash = (Get-WebBinding -Name LabApp -Protocol https).certificateHash
$hash
Get-ChildItem -Path Cert:\LocalMachine\My |
    Where-Object Thumbprint -eq $hash |
    Select-Object -Property Subject, NotAfter, @{ Name = 'DaysLeft'; Expression = { ($_.NotAfter - (Get-Date)).Days } }
```

What does HTTP.sys say it serves?

```powershell
netsh http show sslcert hostnameport=lab-web01.lab.local:443
```

Import the renewed certificate (its password is in the vault) and check it:

```powershell
$pw  = Get-Secret -Name LabPfxPassword
$new = Import-PfxCertificate -FilePath C:\Lab\Certs\lab-web01-2027.pfx -CertStoreLocation Cert:\LocalMachine\My -Password $pw
$new | Select-Object -Property Thumbprint, Subject, NotAfter, HasPrivateKey
```

Bind it, then prove the site serves it:

```powershell
$binding = Get-WebBinding -Name LabApp -Protocol https
$binding.AddSslCertificate($new.Thumbprint, 'My')
netsh http show sslcert hostnameport=lab-web01.lab.local:443
(Invoke-WebRequest -Uri https://lab-web01.lab.local/ -UseBasicParsing).StatusCode
```

Which config files still hold the old thumbprint?

```powershell
Select-String -Path C:\inetpub\LabApp\*.json, C:\inetpub\LabApp\*.config -Pattern $hash -SimpleMatch |
    Select-Object -Property Path, LineNumber
```

## Example script

```powershell
<#
    Sysadmin Day 13 example: what certificate does each server's site serve?

    For each server: the https binding's thumbprint, the certificate's
    subject and days left, and whether any of the app's config files still
    point at a different thumbprint. It changes nothing.
#>
param(
    [string]$SiteName = 'LabApp',

    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02'),

    # Where the app keeps config files that might hold a thumbprint.
    [string]$ConfigFolder = 'C:\inetpub\LabApp'
)

Invoke-Command -ComputerName $ComputerName -ArgumentList $SiteName, $ConfigFolder -ScriptBlock {
    param($Site, $Folder)

    $binding = Get-WebBinding -Name $Site -Protocol https
    $cert = Get-ChildItem -Path Cert:\LocalMachine\My | Where-Object Thumbprint -eq $binding.certificateHash

    # Any 40-character hex value in the config files that isn't the bound one.
    $stale = Get-ChildItem -Path $Folder -Recurse -File -Include *.json, *.config |
        Select-String -Pattern '[0-9A-Fa-f]{40}' -AllMatches |
        Where-Object { $_.Matches.Value -notcontains $binding.certificateHash } |
        ForEach-Object { Split-Path -Path $_.Path -Leaf }

    [pscustomobject]@{
        Server   = $env:COMPUTERNAME
        Subject  = $cert.Subject
        DaysLeft = ($cert.NotAfter - (Get-Date)).Days
        Config   = if ($stale) { 'Old thumbprint in: ' + ($stale -join ', ') } else { 'Matches the binding' }
    }
} | Select-Object -Property Server, Subject, DaysLeft, Config
```

!!! example "Three ways"
    Binding a renewed certificate:

    - **Click:** IIS Manager > site > Bindings > Edit > choose the certificate.
    - **Command:** `AddSslCertificate` on the binding from `Get-WebBinding`, or `New-IISSiteBinding -CertificateThumbPrint`.
    - **At scale:** a script run on every server that imports, binds and checks with `netsh`, followed by the example's report to prove every server serves the new certificate.

!!! info "Automate it"
    The report above, run weekly against every web server, gives you the days left per server long before monitoring complains, and it catches the config file still pointing at last year's thumbprint before the app breaks.

## Lab

1. Run the first two **Try it** blocks. Which certificate is bound, how many days does it have, and does `netsh` agree?
2. Import the renewed certificate. What are its thumbprint and expiry, and does it have its private key?
3. Bind it and prove it with `netsh` and a request over https.
4. Run the config check. Which file still holds the old thumbprint, and on which line?
5. Run the example script (`C:\Lab\Scripts\day-13-Test-SiteCertificate.ps1`). How many days does LAB-WEB02's certificate have, and what does it say about each server's config?
6. On your lab VM: open `certlm.msc`, find the certificate, and look at Manage Private Keys.
7. Write the renewal note: old and new thumbprints, expiry, server and site, the `netsh` proof, the config file to update (as its own change), and a follow-up for LAB-WEB02.

## Check yourself

1. What does `netsh http show sslcert` tell you that IIS Manager might not?

    ??? question "Answer"
        Which certificate HTTP.sys is really serving for each https binding. If it disagrees with IIS Manager, it's the one browsers get.

2. What does SNI let you do?

    ??? question "Answer"
        Run several https sites on the same port 443, each with its own certificate chosen by host name.

3. Why check config files after a renewal?

    ??? question "Answer"
        Some apps keep the thumbprint in their own config files. Those still point at the old certificate until they're changed, and the app breaks when the old one expires or is removed.

4. Why prefer a script to typing thumbprints by hand?

    ??? question "Answer"
        A 40-character value typed into several files on several servers is easy to get wrong or miss. A script finds every file and treats them all the same way.
