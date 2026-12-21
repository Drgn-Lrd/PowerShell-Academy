# Day 7: Hardening IIS

**Goal:** check a web server against the settings assessors look for in the IIS STIGs, fix the failures in the right place, and prove every server by name passes.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### The IIS STIGs

DISA publishes two STIGs for IIS 10: one for the **server** (settings for all of IIS on the machine) and one for the **site** (settings per site). Each item says what to check, where, and how to fix it. Your ACAS compliance scans (the ACAS course, Day 11) check many of them automatically; the rest are checked by hand or by script.

Always work from the current STIG your organization uses: item numbers and details change between releases. This lesson uses the kinds of items every release has, not their numbers.

### What assessors look at

| Area | Typical check | Why |
| --- | --- | --- |
| **Directory browsing** | Off everywhere | A folder listing tells an attacker what files exist |
| **Headers** | No `X-Powered-By`, no `Server` version | Version details help an attacker pick an exploit |
| **Detailed errors** | Detailed errors only for local requests | Detailed errors show paths, code and configuration |
| **Request filtering** | Limits on request size, URL and query length; double escaping and high-bit characters controlled | Stops oversized and disguised requests before the app sees them |
| **Unused features** | Unused modules, handlers and features removed | Less installed means less to attack and patch |
| **Logging** | W3C logs with the required fields, kept for the required time | Investigations need who, what, when and from where |
| **TLS** | Old protocols and weak ciphers off | Day 5 |

### Fix it in the right place

A setting can be set at the server, in a `<location>` tag, or in a folder's web.config, and the most specific wins (Day 2). So:

- A **server-level** fix (applicationHost.config, no location) covers every site, unless a site or folder sets it back.
- A **folder's web.config** can undo it: directory browsing turned on in `reports\web.config` beats "off" at the server.
- **Check the effective setting** where users actually go, not just the server default. `Get-WebConfigurationProperty` with a `-Location` or a site `-PSPath` gives you the effective value there.

The commands are the same three you used on Day 6: `Get-` and `Set-WebConfigurationProperty`, plus `Add-` and `Remove-WebConfigurationProperty` for collections like custom headers. Removing a header that's set at the server writes a `<remove>` at the level you choose; removing it at the server removes it for everyone.

### Check every server, every time

Hardening drifts: a new site, a hand edit, a restored config. A script that checks the same items on every server by name, and prints PASS or FAIL, turns "we hardened it once" into "we checked it today".

!!! example "Three ways"
    Turning off the `X-Powered-By` header:

    - **Click:** IIS Manager > the server > **HTTP Response Headers**: select `X-Powered-By`, **Remove**.
    - **Command:** `Remove-WebConfigurationProperty -PSPath MACHINE/WEBROOT/APPHOST -Filter system.webServer/httpProtocol/customHeaders -Name . -AtElement @{ name = 'X-Powered-By' }`.
    - **At scale:** that line in `Invoke-Command` for every web server, followed by today's check script.

!!! abstract "Ticket it"
    For a hardening change: the STIG and item (from the current release), each server by name with the check result before and after, the exact change and where it was made (server, location or web.config), and anything that needed testing afterward.

!!! success "Name it"
    A finding is closed when every listed server passes, not when the first one does. Record the result per server.

!!! warning "Security"
    Test hardening changes on one server first: request filtering and header changes can break an app that relies on them. Keep a configuration backup (`Backup-WebConfiguration`, Day 2) before each change.

## Try it

The headers LabApp sends now:

```powershell
(Invoke-WebRequest -Uri http://lab-web01:8080/).Headers
```

The broken `reports\web.config` from Day 1 stops IIS reading settings for that folder at all. Fix it first:

```powershell
$file = 'C:\inetpub\LabApp\reports\web.config'
Copy-Item -Path $file -Destination "$file.bak"
(Get-Content -Path $file -Raw) -replace '<configuration>\s*$', '</configuration>' | Set-Content -Path $file
```

Now read the effective settings where users go:

```powershell
Get-WebConfigurationProperty -PSPath MACHINE/WEBROOT/APPHOST -Location 'LabApp/reports' -Filter system.webServer/directoryBrowse -Name enabled
Get-WebConfigurationProperty -PSPath 'IIS:\Sites\LabApp\reports' -Filter system.webServer/httpErrors -Name errorMode
Get-WebConfigurationProperty -PSPath MACHINE/WEBROOT/APPHOST -Filter system.webServer/security/requestFiltering -Name removeServerHeader
Get-WebConfigurationProperty -PSPath MACHINE/WEBROOT/APPHOST -Filter system.webServer/security/requestFiltering/requestLimits -Name maxAllowedContentLength
```

Fix the header items at the server, for every site:

```powershell
Remove-WebConfigurationProperty -PSPath MACHINE/WEBROOT/APPHOST -Filter system.webServer/httpProtocol/customHeaders -Name . -AtElement @{ name = 'X-Powered-By' }
Set-WebConfigurationProperty -PSPath MACHINE/WEBROOT/APPHOST -Filter system.webServer/security/requestFiltering -Name removeServerHeader -Value True
(Invoke-WebRequest -Uri http://lab-web01:8080/).Headers
```

## Example script

```powershell
<#
    IIS Day 7 example: check five hardening items on each web server.

    Prints one line per server and item with PASS or FAIL and the value found.
    Items are read where users go (the LabApp site and its reports folder),
    so a folder's web.config can't hide a failure.
#>
param([string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02'))

Invoke-Command -ComputerName $ComputerName -ScriptBlock {
    $apphost = 'MACHINE/WEBROOT/APPHOST'
    $checks = @(
        @{ Item = 'Directory browsing off (reports)'; Expected = $false
           Get = { (Get-WebConfigurationProperty -PSPath $apphost -Location 'LabApp/reports' -Filter system.webServer/directoryBrowse -Name enabled).Value } }
        @{ Item = 'Detailed errors local only (reports)'; Expected = 'DetailedLocalOnly'
           Get = { (Get-WebConfigurationProperty -PSPath 'IIS:\Sites\LabApp\reports' -Filter system.webServer/httpErrors -Name errorMode).Value } }
        @{ Item = 'Server header removed'; Expected = $true
           Get = { (Get-WebConfigurationProperty -PSPath $apphost -Filter system.webServer/security/requestFiltering -Name removeServerHeader).Value } }
        @{ Item = 'No X-Powered-By header'; Expected = $false
           Get = { [bool](Get-WebConfigurationProperty -PSPath $apphost -Location 'LabApp' -Filter system.webServer/httpProtocol/customHeaders -Name . |
                          Where-Object { $_.name -eq 'X-Powered-By' }) } }
        @{ Item = 'Request size limited'; Expected = $true
           Get = { (Get-WebConfigurationProperty -PSPath $apphost -Filter system.webServer/security/requestFiltering/requestLimits -Name maxAllowedContentLength).Value -le 30000000 } }
    )
    foreach ($check in $checks) {
        try { $found = & $check.Get } catch { $found = "ERROR: $($_.Exception.Message)" }
        [pscustomobject]@{
            Server = $env:COMPUTERNAME
            Item   = $check.Item
            Found  = $found
            Result = if ($found -eq $check.Expected) { 'PASS' } else { 'FAIL' }
        }
    }
} | Select-Object -Property Server, Item, Found, Result
```

## Lab

1. Read LabApp's response headers. Which two tell an attacker too much?
2. Fix the broken `reports\web.config` on LAB-WEB01, keeping a backup.
3. Read the four effective settings in Try it. Which fail, and where does each come from: the server, a location tag, or a web.config?
4. Run the example script (`C:\Lab\Scripts\day-07-Test-IisHardening.ps1`) before any change, and save the output.
5. On LAB-WEB01: remove `X-Powered-By`, remove the `Server` header, turn off directory browsing for `LabApp/reports`, and set the reports folder's `errorMode` to `DetailedLocalOnly`.
6. Make the same changes on LAB-WEB02 through `Invoke-Command`. (Its `reports\web.config` is well formed, so it needs no repair.)
7. Run the check again: every item PASS on both servers.
8. On your lab VM: open **Request Filtering** in IIS Manager and look at the **File Name Extensions**, **Hidden Segments** and **Request Limits** tabs. Which defaults would your STIG want changed?
9. Write the ticket note: each item, each server before and after, and where each fix was made.

## Check yourself

1. Directory browsing is off at the server, but a folder still lists its files. Why?

    ??? question "Answer"
        A location tag or the folder's web.config turns it back on, and the most specific setting wins.

2. Why check the effective setting with `-Location` or a site `-PSPath`?

    ??? question "Answer"
        Because that's what users get. The server default can be overridden lower down.

3. What does removing `X-Powered-By` at the server do?

    ??? question "Answer"
        Removes it for every site on the server, unless a site adds it back.

4. Why test a hardening change on one server first?

    ??? question "Answer"
        Request filtering and header changes can break an app that relies on them.
