# Day 4: Bindings, host names and SNI at scale

**Goal:** host several sites on one server with host names, understand how SNI picks a certificate, add the same sites to every server in a farm from one list, and prove the servers match.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### How a request finds its site

A **binding** is protocol, IP address, port and host name: `http *:80:app1.lab.local` means "HTTP on port 80, any IP address, when the browser asks for app1.lab.local". HTTP.sys reads the host name the browser sent (the `Host` header) and picks the site whose binding matches. That's how many sites share port 80 or 443 on one server.

The rules:

- Two bindings can't be identical. The second site won't start (or `New-IISSite` refuses it).
- A binding with no host name (`*:80:`) catches every request on that port that no other binding claims. Default Web Site usually has it.
- A specific IP beats `*`, and a specific host name beats an empty one.

### HTTPS and SNI

For HTTPS, the server has to pick a certificate **before** it sees the `Host` header, because the header is inside the encrypted part. **SNI** (Server Name Indication) solves that: the browser sends the host name in the TLS handshake, and HTTP.sys picks the certificate for it. In IIS that's the **Require Server Name Indication** box, or `sslFlags=1` on the binding.

Without SNI, there's one certificate per IP and port, so several HTTPS sites on one IP all get the same certificate. With SNI, each host name on 443 gets its own. Windows Server 2022 and every current browser support it.

The **Centralized Certificate Store** (CCS) is another option for large farms: certificates live on a file share named after their host names, and every server reads them from there.

### Many servers, one list

In a load-balanced farm, every server must have the same sites, bindings and pools, or users get errors from one server and not the other. Build them from one list (a CSV in the change ticket) with a script that's safe to run twice, then compare the servers.

!!! example "Three ways"
    Adding a site with a host name on two servers:

    - **Click:** IIS Manager on each server: Sites > Add Website, with the host name, then the same on the next server.
    - **Command:** `New-IISSite -Name App1 -PhysicalPath C:\inetpub\app1 -BindingInformation '*:80:app1.lab.local'` through `Invoke-Command` on each server.
    - **At scale:** today's example script reads the sites from a CSV and adds whatever's missing on every server, then the comparison proves they match.

!!! abstract "Ticket it"
    The CSV of sites and bindings, attached; each server by name with the sites added; the comparison output after; and the DNS records (or load balancer entries) the host names need, which may be someone else's change.

!!! success "Name it"
    "Added to the web farm" isn't checkable. "App1, App2 and App3 added to LAB-WEB01 and LAB-WEB02, bindings compared, no differences" is.

!!! info "Automate it"
    A script that adds only what's missing can run again after a rebuild or when a new server joins the farm, and it gives the same result every time.

!!! warning "Security"
    A catch-all `*:443:` binding answers any host name with its certificate, which can show a certificate warning to users of other sites. Use host names and SNI on 443, and don't bind sites to host names you don't own.

## Try it

Every binding on this server, and LAB-WEB02's:

```powershell
Get-WebBinding | Select-Object -Property protocol, bindingInformation, sslFlags
Invoke-Command -ComputerName LAB-WEB02 -ScriptBlock { Get-WebBinding | Select-Object -Property protocol, bindingInformation, sslFlags }
```

The list of sites the change asks for:

```powershell
@'
Name,HostName,Port,Folder
App1,app1.lab.local,80,C:\inetpub\app1
App2,app2.lab.local,80,C:\inetpub\app2
App3,app3.lab.local,80,C:\inetpub\app3
'@ | Set-Content -Path C:\Lab\Notes\sites.csv
Import-Csv -Path C:\Lab\Notes\sites.csv
```

Add the first one by hand on this server:

```powershell
New-Item -Path C:\inetpub\app1 -ItemType Directory | Out-Null
New-WebAppPool -Name App1Pool | Out-Null
New-IISSite -Name App1 -PhysicalPath C:\inetpub\app1 -BindingInformation '*:80:app1.lab.local'
Set-ItemProperty -Path IIS:\Sites\App1 -Name applicationPool -Value App1Pool
```

Try adding a second site with the same binding:

```powershell
New-IISSite -Name App1Copy -PhysicalPath C:\inetpub\app1 -BindingInformation '*:80:app1.lab.local'
```

Now let the example script add the rest, on both servers, and compare:

```powershell
C:\Lab\Scripts\day-04-Sync-IisSite.ps1 -CsvPath C:\Lab\Notes\sites.csv -ComputerName LAB-WEB01, LAB-WEB02
```

## Example script

```powershell
<#
    IIS Day 4 example: add the sites in a CSV to every server, then compare.

    The CSV has Name, HostName, Port and Folder. On each server, any site
    that's missing gets its folder, its own app pool and its binding. Sites
    that already exist are left alone, so it's safe to run again. Then it
    lists every binding on every server and marks any that aren't on all of them.
#>
param(
    [Parameter(Mandatory)]
    [string]$CsvPath,

    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02')
)

# The list travels to each server as JSON text, and is turned back into objects there
$json = Import-Csv -Path $CsvPath | ConvertTo-Json

foreach ($server in $ComputerName) {
    Invoke-Command -ComputerName $server -ArgumentList $json -ScriptBlock {
        param($Json)
        foreach ($site in ($Json | ConvertFrom-Json)) {
            if (Get-IISSite -Name $site.Name -WarningAction SilentlyContinue) { continue }
            if (-not (Test-Path -Path $site.Folder)) { New-Item -Path $site.Folder -ItemType Directory | Out-Null }
            $pool = "$($site.Name)Pool"
            if (-not (Get-IISAppPool -Name $pool -WarningAction SilentlyContinue)) { New-WebAppPool -Name $pool | Out-Null }
            New-IISSite -Name $site.Name -PhysicalPath $site.Folder -BindingInformation "*:$($site.Port):$($site.HostName)" | Out-Null
            Set-ItemProperty -Path "IIS:\Sites\$($site.Name)" -Name applicationPool -Value $pool
            "$env:COMPUTERNAME : added $($site.Name)"
        }
    }
}

# Every binding on every server; which ones aren't everywhere?
$all = Invoke-Command -ComputerName $ComputerName -ScriptBlock {
    Get-WebBinding | ForEach-Object { [pscustomobject]@{ Server = $env:COMPUTERNAME; Binding = "$($_.protocol) $($_.bindingInformation)" } }
}
$all | Group-Object -Property { $_.Binding -replace 'lab-web0\d', 'lab-webNN' } | ForEach-Object {
    [pscustomobject]@{
        Binding   = $_.Name
        OnServers = ($_.Group.Server | Sort-Object -Unique) -join ', '
        Same      = @($_.Group.Server | Sort-Object -Unique).Count -eq $ComputerName.Count
    }
}
```

## Lab

1. List the bindings on both web servers. Which site catches any request on port 80 with no other match?
2. Write the sites CSV from Try it.
3. Add App1 by hand on LAB-WEB01, with its own app pool.
4. Try adding a second site with the same binding. What happens?
5. Run the example script (`C:\Lab\Scripts\day-04-Sync-IisSite.ps1`) for both servers. Which sites did it add where?
6. Run it again. What does it add the second time, and why does that matter?
7. Why does the comparison treat `https *:443:lab-web01.lab.local` and `https *:443:lab-web02.lab.local` as the same binding?
8. Write the ticket note: the CSV, each server's added sites, the comparison, and the DNS records someone needs to add for the host names.

## Check yourself

1. Which part of a binding lets several sites share port 80?

    ??? question "Answer"
        The host name. HTTP.sys matches the Host header the browser sends to the site with that host name.

2. Why does HTTPS need SNI to give each host name its own certificate?

    ??? question "Answer"
        The certificate is chosen during the TLS handshake, before the encrypted Host header can be read. SNI sends the host name in the handshake.

3. What does `sslFlags=1` mean on an HTTPS binding?

    ??? question "Answer"
        Require Server Name Indication: the certificate is picked by host name.

4. Why should a site-adding script skip sites that already exist?

    ??? question "Answer"
        So it's safe to run again, after a failure, a rebuild or when a new server joins, with the same result.
