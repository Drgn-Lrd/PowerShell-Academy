# Day 15: Capstone

**Goal:** put a new app live on two load-balanced servers the way this course has taught: build from a data file, bind and harden HTTPS with each server's own certificate, deploy and prove the files by hash, test, troubleshoot a failure on one server, and record every step per server in the ticket.

**Time:** about 10 minutes reading, 50 minutes lab.

## Read

### The request

The ticket, from the LabShop team:

```{.powershell .no-try}
Request:   New site LabShop 1.0 on LAB-WEB01 and LAB-WEB02 (behind the load balancer)
Package:   C:\Lab\Deploy\LabShop-1.0   (static site, no .NET code)
Settings:  C:\Lab\IIS\LabShop.psd1     (reviewed and approved with this ticket)
Needs:     https only, on port 8443, with each server's own certificate
           Hardened like LabApp (Day 7), plus HSTS
           Proof each server has exactly the package's files
Go-live:   when both servers PASS
```

### What a finished ticket looks like

- [ ] **The plan**, from a `-WhatIf` run, before anything changes.
- [ ] **A checklist with each server by name**: pool, site, binding, certificate thumbprint, hardening, files, HTTPS test.
- [ ] **Evidence as text**: the script's output per server, hashes compared, status codes.
- [ ] **The failure**, if any: which server, what the trace said, the cause, the fix, and where the fix was made (the package, not just one server).
- [ ] **A final run** showing PASS on every server, and the script attached.

### How you'll work it

Read the data file, then run the deployment with `-WhatIf`, then for real. One server won't pass. Use Day 11's tracing to find out why, fix the cause at its source, deploy again, and check both servers. Everything you need is from Days 3 to 14; the reference solution is below if you get stuck, but try the lab first.

!!! abstract "Ticket it"
    One note per step, each listing both servers by name with their result. The ticket should let someone who wasn't there redeploy LabShop tomorrow from the data file and the script alone.

!!! success "Name it"
    "Deployed to the web servers" doesn't say which ones passed. "LAB-WEB01 PASS, LAB-WEB02 PASS after the web.config fix" does.

!!! warning "Security"
    Use each server's own certificate (by thumbprint from the data file), never copy one server's private key to another to save time. Turn tracing off again after you've used it.

## Try it

The data file and the package:

```powershell
Get-Content -Path C:\Lab\IIS\LabShop.psd1
Get-ChildItem -Path C:\Lab\Deploy\LabShop-1.0 -Recurse -File | Select-Object -Property FullName, Length
```

Each server's certificate from the file is really there:

```powershell
$cfg = Import-PowerShellDataFile -Path C:\Lab\IIS\LabShop.psd1
foreach ($server in $cfg.Servers) {
    $thumb = $cfg.Certificates[$server]
    $found = Invoke-Command -ComputerName $server -ArgumentList $thumb -ScriptBlock { param($t) Get-ChildItem -Path Cert:\LocalMachine\My | Where-Object -Property Thumbprint -eq $t }
    '{0}  {1}  {2}' -f $server, $thumb, $(if ($found) { $found.Subject } else { 'NOT FOUND' })
}
```

## Reference solution

```powershell
<#
    IIS Day 15 reference solution: LabShop from its data file to two working servers.

    For each server in the file: copies the package, builds the pool and the
    https-only site with that server's certificate, adds the hardening, then
    checks every file by hash and requests the site over https. Safe to run
    again: it only creates what's missing. Use -WhatIf to see the plan.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [string]$Path = 'C:\Lab\IIS\LabShop.psd1'
)

$cfg = Import-PowerShellDataFile -Path $Path
function Get-FolderHash([string]$Folder) {
    if (-not (Test-Path -Path $Folder)) { return }
    $root = (Get-Item -Path $Folder).FullName
    Get-ChildItem -Path $Folder -Recurse -File | ForEach-Object {
        [pscustomobject]@{ RelativePath = $_.FullName.Substring($root.Length).TrimStart('\'); Hash = (Get-FileHash -Path $_.FullName).Hash }
    }
}
$want = Get-FolderHash -Folder $cfg.Package
Write-Host "Package $($cfg.Package): $(@($want).Count) files"

foreach ($server in $cfg.Servers) {
    $thumb = $cfg.Certificates[$server]
    $share = "\\$server\C$" + $cfg.Site.PhysicalPath.Substring(2)
    if ($PSCmdlet.ShouldProcess($server, "Build and deploy $($cfg.Site.Name)")) {
        # 1. The content, so the site has something to serve when it starts.
        New-Item -Path $share -ItemType Directory -Force | Out-Null
        Copy-Item -Path "$($cfg.Package)\*" -Destination $share -Recurse -Force

        # 2. Pool, site, certificate and hardening, on the server itself.
        Invoke-Command -ComputerName $server -ArgumentList $cfg, $thumb -ScriptBlock {
            param($Cfg, $Thumb)
            $pool = $Cfg.AppPool
            $site = $Cfg.Site
            $poolPath = "IIS:\AppPools\$($pool.Name)"
            if (-not (Get-ChildItem -Path Cert:\LocalMachine\My | Where-Object -Property Thumbprint -eq $Thumb)) {
                throw "$env:COMPUTERNAME has no certificate $Thumb in Cert:\LocalMachine\My"
            }
            if (-not (Test-Path -Path $poolPath)) { New-WebAppPool -Name $pool.Name | Out-Null }
            Set-ItemProperty -Path $poolPath -Name managedRuntimeVersion -Value $pool.ManagedRuntimeVersion
            Set-ItemProperty -Path $poolPath -Name startMode -Value $pool.StartMode
            Set-ItemProperty -Path $poolPath -Name processModel.idleTimeout -Value $pool.IdleTimeout
            if (-not (Test-Path -Path "IIS:\Sites\$($site.Name)")) {
                New-Website -Name $site.Name -Port $site.HttpsPort -Ssl -PhysicalPath $site.PhysicalPath -ApplicationPool $pool.Name | Out-Null
            }
            $binding = Get-WebBinding -Name $site.Name -Protocol https
            if ($binding.certificateHash -ne $Thumb) { $binding.AddSslCertificate($Thumb, 'My') }
            # Hardening (Day 7): no X-Powered-By or Server header, and HSTS for this site.
            Remove-WebConfigurationProperty -PSPath MACHINE/WEBROOT/APPHOST -Filter system.webServer/httpProtocol/customHeaders -Name . -AtElement @{ name = 'X-Powered-By' }
            Set-WebConfigurationProperty -PSPath MACHINE/WEBROOT/APPHOST -Filter system.webServer/security/requestFiltering -Name removeServerHeader -Value True
            $headers = (Get-WebConfiguration -PSPath MACHINE/WEBROOT/APPHOST -Location $site.Name -Filter system.webServer/httpProtocol/customHeaders/add).name
            if ($headers -notcontains 'Strict-Transport-Security') {
                Add-WebConfigurationProperty -PSPath MACHINE/WEBROOT/APPHOST -Location $site.Name -Filter system.webServer/httpProtocol/customHeaders -Name . -Value @{ name = 'Strict-Transport-Security'; value = 'max-age=31536000' }
            }
        }
    }

    # 3. Verify: every file by hash, then the site itself.
    $have = @(Get-FolderHash -Folder $share)
    $diff = if ($have.Count) { Compare-Object -ReferenceObject $want -DifferenceObject $have -Property RelativePath, Hash } else { $want }
    $url = "https://$($server.ToLower()).lab.local:$($cfg.Site.HttpsPort)/health.txt"
    try { $r = Invoke-WebRequest -Uri $url -UseBasicParsing; $status = $r.StatusCode; $hsts = [bool]$r.Headers['Strict-Transport-Security'] }
    catch { $status = $_.Exception.Message; $hsts = $false }
    [pscustomobject]@{
        Server  = $server
        Files   = if (-not $diff) { 'MATCH' } else { "$(@($diff).Count) DIFFERENT" }
        Https   = $status
        Hsts    = $hsts
        Result  = if (-not $diff -and $status -eq 200 -and $hsts) { 'PASS' } else { 'FAIL' }
    }
}
```

!!! example "Three ways"
    Putting a site live on two servers:

    - **Click:** IIS Manager on each server: add the pool, add the site, bind the certificate, copy the files. Easy to make the servers differ.
    - **Command:** `New-WebAppPool`, `New-Website -Ssl`, `AddSslCertificate` and `Copy-Item`, one server at a time.
    - **At scale:** one data file and the reference solution, the same steps on every server, with a PASS or FAIL per server at the end.

!!! info "Automate it"
    The reference solution is safe to run again: it only creates what's missing and always re-checks files and HTTPS. That makes "deploy" and "check" the same command, which is exactly what you want at 2 AM.

## Lab

1. Start the ticket notes (a text file is fine): copy the request, and add a checklist with both servers by name.
2. Read the data file and the package. Which settings will each server get? What's per server?
3. Check that each server's certificate from the data file is in its store.
4. Run the deployment (`C:\Lab\Scripts\day-15-Deploy-LabShop.ps1`) with `-WhatIf`, and save the plan to the ticket.
5. Run it for real. Which server passes, and which fails? What does the failing server's HTTPS test say?
6. Turn on Failed Request Tracing for LabShop on the failing server (Day 11: the site's switch, and a rule for status code 500), request the site again, and read the trace. What status and sub-status, which module, and what does `ConfigExceptionInfo` say?
7. Compare the failing server's server-level default documents with the other server's (Day 2 or Day 14). Why does the same package work on one and fail on the other?
8. Fix it at the source: change the package's `web.config` so it removes `index.html` before adding it (a `<remove value="index.html" />` line just before the `<add>`). Run the deployment again. Do the hashes still match on both servers?
9. Turn the tracing switch off again.
10. Check the headers of `https://lab-web02.lab.local:8443/`. Is HSTS there? Are `X-Powered-By` and `Server` gone?
11. Finish the ticket: each server's results, the failure's cause and fix, the final PASS run, the script attached, and a follow-up to add the default document setting to the LabApp data file so the drift is caught next time.

## Check yourself

1. Why fix the package's web.config instead of editing the file on the one failing server?

    ??? question "Answer"
        A fix on one server is lost at the next deploy and leaves the servers different. Fixing the package fixes every server, and the hashes still match.

2. The same package works on LAB-WEB01 and gives 500.19 on LAB-WEB02. What kind of cause does that point to?

    ??? question "Answer"
        A difference between the servers (drift), here a server-level setting on one of them that clashes with the app's web.config.

3. Why does the deployment script check files and HTTPS even when it changes nothing?

    ??? question "Answer"
        So running it again doubles as the check: the result proves each server's state now, not what the script did once.

4. What does each server need in the data file that the others don't?

    ??? question "Answer"
        Its own certificate thumbprint. Each server binds its own certificate; private keys aren't copied between servers.
