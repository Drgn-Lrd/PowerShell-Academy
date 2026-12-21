# Day 9: Deploying sites to many servers

**Goal:** deploy a release to every web server from one package, keep each server's own settings, and prove by hash that every server matches the package, file for file.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### One package, many servers

Servers behind a load balancer have to be identical: if LAB-WEB02 has an older DLL or a missing rule, users get different results depending on which server answers, and the problem looks random. The way to keep them identical:

1. **One package:** a folder (or zip) holding exactly what a release puts on a server, built once and never edited after.
2. **The same steps on every server:** a script, not hand copying.
3. **Proof afterward:** compare every file on every server with the package, by hash.

The Sysadmin course did this for one copy (Day 11, copy and verify). Here it's a whole site, repeated per server.

### What differs per server stays out of the package

Some files must differ: a connection string, a server name, a certificate thumbprint. Keep those out of the package and leave them in place on each server. LabApp keeps them in `appsettings.json`, which the package doesn't include. Two rules:

- The deploy never overwrites per-server files, so it can't wipe a server's settings.
- The check knows which files are per-server and compares them differently (with each other's structure, or against an expected value), not with the package.

### Mirror, don't just copy

Copying the new files over the old leaves anything the new release deleted. An old `LabApp.Legacy.dll` left in `bin` can still be loaded, and a hand-added test page is still served. A deploy should **mirror**: make the server's folder match the package, removing files that aren't in it, except the per-server files.

`robocopy source dest /MIR /XF appsettings.json` mirrors in one command (with `/L` to list first, like `-WhatIf`). In PowerShell, compare the two file lists first, copy, then remove the extras.

### The order of a safe deploy

1. Take a server out of the load balancer (or deploy in a quiet window).
2. Stop the app pool, so no file is in use.
3. Back up the current site folder.
4. Mirror the package in, keeping per-server files.
5. Start the app pool, request the site, and check the hashes.
6. Put it back in the load balancer, and do the next server.

One server at a time means users are always served by a working server.

!!! example "Three ways"
    Proving a server matches the package:

    - **Click:** open both folders and compare sizes and dates. Quick, but sizes can match while content differs.
    - **Command:** `Get-FileHash` on both and `Compare-Object` on the hashes, for one server.
    - **At scale:** today's example script: every file, every server, extras and missing files included, with one line per difference.

!!! abstract "Ticket it"
    For a deploy: the release and package location, each server by name with its backup location, the time it was done, and the hash comparison result for each (all match, or the differences and what you did about them).

!!! success "Name it"
    "Deployed to the web servers" can't be checked. "LabApp 2.5 mirrored to LAB-WEB01 and LAB-WEB02, all 12 files match the package by SHA-256 on both, appsettings.json kept" can.

!!! info "Automate it"
    A deploy script that runs the same steps on every server, and checks itself afterward, is the difference between "we think they match" and "they match".

!!! warning "Security"
    Only deploy packages from an approved, controlled location, and keep a hash of the package itself in the change record, so you can prove what you installed. Don't leave backups of config files in a site folder where IIS might serve them.

## Try it

The package and what's in it:

```powershell
$package = 'C:\Lab\Deploy\LabApp-2.5'
Get-ChildItem -Path $package -Recurse -File | Select-Object -Property FullName, Length
Get-Content -Path "$package\Release-notes.txt"
```

Compare LAB-WEB02's site folder with the package by relative path and hash:

```powershell
function Get-SiteHash {
    param([string]$Path, [string[]]$Exclude = @('appsettings.json'))
    $root = (Get-Item -Path $Path).FullName
    Get-ChildItem -Path $Path -Recurse -File | Where-Object { $Exclude -notcontains $_.Name } | ForEach-Object {
        [pscustomobject]@{ RelativePath = $_.FullName.Substring($root.Length).TrimStart('\'); Hash = (Get-FileHash -Path $_.FullName).Hash }
    }
}
$want = Get-SiteHash -Path 'C:\Lab\Deploy\LabApp-2.5'
$have = Get-SiteHash -Path '\\LAB-WEB02\C$\inetpub\LabApp'
Compare-Object -ReferenceObject $want -DifferenceObject $have -Property RelativePath, Hash | Sort-Object -Property RelativePath
```

`<=` means in the package but not on the server (or different); `=>` means on the server but not in the package. Note `bin\LabApp.Legacy.dll`, left by an old deploy, and `appsettings.json.bak`, a backup someone left where IIS can serve it.

## Example script

```powershell
<#
    IIS Day 9 example: mirror a package to each web server and prove it matches.

    For each server: backs up the site folder, stops the app pool, copies the
    package in, removes files that aren't in the package (except per-server
    files), starts the pool, requests the site, and compares every file by hash.
    Use -WhatIf to see what it would do first.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [string]$Package = 'C:\Lab\Deploy\LabApp-2.5',
    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02'),
    [string[]]$KeepFiles = @('appsettings.json')
)

function Get-SiteHash([string]$Path) {
    $root = (Get-Item -Path $Path).FullName
    Get-ChildItem -Path $Path -Recurse -File | Where-Object { $KeepFiles -notcontains $_.Name } | ForEach-Object {
        [pscustomobject]@{ RelativePath = $_.FullName.Substring($root.Length).TrimStart('\'); Hash = (Get-FileHash -Path $_.FullName).Hash }
    }
}

$want = Get-SiteHash $Package
foreach ($server in $ComputerName) {
    $site = "\\$server\C$\inetpub\LabApp"
    if ($PSCmdlet.ShouldProcess($server, "Deploy $(Split-Path $Package -Leaf)")) {
        New-Item -Path "\\$server\C$\Lab\Backup" -ItemType Directory -Force | Out-Null
        Copy-Item -Path $site -Destination "\\$server\C$\Lab\Backup\LabApp-$(Get-Date -Format yyyyMMdd-HHmm)" -Recurse
        Invoke-Command -ComputerName $server -ScriptBlock { Stop-WebAppPool -Name LabAppPool }
        Copy-Item -Path "$Package\*" -Destination $site -Recurse -Force
        $extra = Compare-Object -ReferenceObject $want.RelativePath -DifferenceObject (Get-SiteHash $site).RelativePath |
            Where-Object SideIndicator -eq '=>'
        foreach ($e in $extra) { Remove-Item -Path (Join-Path -Path $site -ChildPath $e.InputObject) }
        Invoke-Command -ComputerName $server -ScriptBlock { Start-WebAppPool -Name LabAppPool }
    }
    $diff = Compare-Object -ReferenceObject $want -DifferenceObject (Get-SiteHash $site) -Property RelativePath, Hash
    try { $status = (Invoke-WebRequest -Uri "http://$($server):8080/").StatusCode } catch { $status = $_.Exception.Message }
    [pscustomobject]@{
        Server      = $server
        Status      = $status
        Differences = @($diff).Count
        Result      = if (-not $diff) { 'MATCHES PACKAGE' } else { 'DIFFERENT' }
    }
}
```

## Lab

1. List the LabApp 2.5 package. Which file is per-server and not in the package?
2. Compare LAB-WEB02's site folder with the package. List each difference and what it means.
3. Do the same for LAB-WEB01. Why do both show differences before the deploy?
4. Run the example script (`C:\Lab\Scripts\day-09-Deploy-LabApp.ps1`) with `-WhatIf`, and read what it would do.
5. LAB-WEB02's app pool is stopped by the database name typo from Day 1: fix `Database.Name` in its `appsettings.json` first (keep a backup outside the site folder), then run the script for real.
6. Read its output. Both servers should match the package, with LabApp answering 200, and `LabApp.Legacy.dll` gone from LAB-WEB02.
7. Check `appsettings.json` on both servers is unchanged, and that each still names its own certificate thumbprint.
8. Write the ticket note: package, servers, backups, and the hash result per server.

## Check yourself

1. Why must load-balanced servers be identical?

    ??? question "Answer"
        Users are served by whichever server answers. A difference shows up as a problem that seems to come and go.

2. What's wrong with copying a new release over the old one?

    ??? question "Answer"
        Files the new release removed stay behind and can still be loaded or served. Mirror instead.

3. Why keep per-server settings out of the package?

    ??? question "Answer"
        So a deploy can't overwrite them, and every server gets the same package.

4. Why deploy one server at a time?

    ??? question "Answer"
        So a working server is always there for users, and a bad release stops after one server.
