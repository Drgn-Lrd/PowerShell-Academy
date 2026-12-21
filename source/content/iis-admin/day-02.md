# Day 2: applicationHost.config and web.config, in depth

**Goal:** find where a setting really comes from for a folder, read and compare IIS configuration safely, and restore a configuration from IIS's own history.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### Where IIS settings live

IIS settings are XML, in layers:

1. **machine.config** and the root **web.config** in the .NET folder: defaults for .NET.
2. **applicationHost.config** in `C:\Windows\System32\inetsrv\config`: the server's IIS settings. App pools, sites, bindings, and defaults for everything under `system.webServer`.
3. **web.config** files in the site's folders: settings for that site, or that folder and everything under it.

A request for `/reports/` on LabApp gets the server's defaults, then anything in a `<location path="LabApp">` or `<location path="LabApp/reports">` tag in applicationHost.config, then the site's root web.config, then `reports\web.config`. The closest one wins.

### Sections and locking

Each part of the configuration is a **section** (`system.webServer/directoryBrowse`, `system.webServer/security/authentication/windowsAuthentication` and so on). Some sections are **locked** at the server level (`overrideModeDefault="Deny"`), so a web.config that sets them causes a 500.19. That's on purpose: it stops a site's web.config from weakening a server-wide security setting.

### Finding where a setting comes from

The setting you see in IIS Manager for a folder is the result of all the layers. When it isn't what you expect, find which layer set it:

- IIS Manager's **Configuration Editor** shows the section for any level, and where each value is inherited from.
- `Get-WebConfigurationProperty` reads the effective value for a path, and `-PSPath` with `-Location` reads one layer.
- Or read the XML: applicationHost.config's `<location>` tags, then each web.config down the path.

### History

IIS keeps copies of applicationHost.config in `C:\inetpub\history\CFGHISTORY_<number>` every time it changes (up to 10 by default, checked every 2 minutes). That's your undo: compare the current file with the copies to see what changed and when, and copy a good one back to restore it. Make your own backup before any change you make by hand, too:

```{.powershell .no-try}
Backup-WebConfiguration -Name 'before-ticket-123'      # WebAdministration module
appcmd add backup before-ticket-123                     # or the appcmd way
```

### Edit safely

- Prefer the tools (IIS Manager, `Set-WebConfigurationProperty`, `appcmd set config`) over editing the XML by hand: they keep the file valid.
- If you do edit by hand, back up first, and check the XML loads (`[xml](Get-Content ...)`) before saving it over the original.
- A broken applicationHost.config stops every site on the server, not just one.

!!! example "Three ways"
    Finding why directory browsing is on for one folder:

    - **Click:** IIS Manager > the folder > **Configuration Editor**, section `system.webServer/directoryBrowse`. It shows the value and where it's set.
    - **Command:** read applicationHost.config as XML and look for a `<location>` that covers the folder, then the folder's web.config.
    - **At scale:** the same check on every web server, so you know the setting is the same everywhere (and set in the same place).

!!! abstract "Ticket it"
    For a configuration change: the backup's name, the section and attribute, the level (server, site, folder) and file, the value before and after, and the history folder IIS made after your change.

!!! success "Name it"
    Configuration drifts between servers that are meant to be the same. Compare each server's applicationHost.config by name, not "the web farm".

!!! info "Automate it"
    Comparing two config files by eye misses things. `Compare-Object` on the lines, or on the XML nodes, shows every difference in seconds.

!!! warning "Security"
    applicationHost.config can hold app pool passwords and other secrets (encrypted, but still sensitive). Don't attach it whole to tickets or email it; attach only the section you changed. Directory browsing on a folder can show files nobody meant to publish.

## Try it

Read the server's configuration as XML, and list the sites and app pools:

```powershell
[xml]$config = Get-Content -Path C:\Windows\System32\inetsrv\config\applicationHost.config
$config.configuration.'system.applicationHost'.sites.site | Select-Object -Property name, id
$config.configuration.'system.applicationHost'.applicationPools.add | Select-Object -Property name, managedRuntimeVersion, startMode
```

The server-wide default for directory browsing:

```powershell
$config.configuration.'system.webServer'.directoryBrowse
```

And any `<location>` tags that change settings for one site or folder:

```powershell
$config.configuration.location | ForEach-Object {
    [pscustomobject]@{ Path = $_.path; DirectoryBrowse = $_.'system.webServer'.directoryBrowse.enabled }
}
```

So `/reports/` on LabApp has directory browsing on, set in applicationHost.config, not in the site's folder. Check the folder's own web.config too:

```powershell
Get-Content -Path C:\inetpub\LabApp\web.config
```

What changed recently? Compare the newest history copy with the one before:

```powershell
Get-ChildItem -Path C:\inetpub\history | Sort-Object -Property Name | Select-Object -Property Name, LastWriteTime
Compare-Object -ReferenceObject (Get-Content -Path C:\inetpub\history\CFGHISTORY_0000000007\applicationHost.config) `
               -DifferenceObject (Get-Content -Path C:\inetpub\history\CFGHISTORY_0000000008\applicationHost.config)
```

Is LAB-WEB02's configuration the same as LAB-WEB01's?

```powershell
Compare-Object -ReferenceObject (Get-Content -Path C:\Windows\System32\inetsrv\config\applicationHost.config) `
               -DifferenceObject (Get-Content -Path '\\LAB-WEB02\C$\Windows\System32\inetsrv\config\applicationHost.config')
```

## Example script

```powershell
<#
    IIS Day 2 example: where is a setting coming from?

    For one site path, shows a system.webServer setting at each layer: the
    server default in applicationHost.config, any <location> tag that covers
    the path, and each web.config from the site root down to the folder.
    The last layer that sets it wins.
#>
param(
    # Site name and folder, like 'LabApp/reports'
    [string]$Path = 'LabApp/reports',

    # The element under system.webServer, and its attribute
    [string]$Element = 'directoryBrowse',
    [string]$Attribute = 'enabled',

    # The site's folder on disk
    [string]$SiteRoot = 'C:\inetpub\LabApp'
)

[xml]$app = Get-Content -Path C:\Windows\System32\inetsrv\config\applicationHost.config

# The value under system.webServer in one <configuration> or <location> node, or nothing
function Get-SettingValue {
    param($Node)
    if (-not $Node) { return $null }
    $found = $Node.SelectSingleNode("system.webServer/$Element")
    if ($found) { $found.GetAttribute($Attribute) }
}

# 1. The server default
[pscustomobject]@{ Layer = 'applicationHost.config (server)'; Value = Get-SettingValue -Node $app.configuration }

# 2. <location> tags that cover this path, shortest first
$app.configuration.location | Where-Object { $Path -eq $_.path -or $Path -like "$($_.path)/*" } | Sort-Object -Property { $_.path.Length } | ForEach-Object {
    [pscustomobject]@{ Layer = "applicationHost.config <location path=""$($_.path)"">"; Value = Get-SettingValue -Node $_ }
}

# 3. Each web.config from the site root down
$folders = @('') + @($Path.Split('/') | Select-Object -Skip 1)
$current = $SiteRoot
foreach ($folder in $folders) {
    if ($folder) { $current = Join-Path -Path $current -ChildPath $folder }
    $file = Join-Path -Path $current -ChildPath 'web.config'
    if (Test-Path -Path $file) {
        try { [xml]$web = Get-Content -Path $file; $value = Get-SettingValue -Node $web.configuration }
        catch { $value = '(not valid XML: this file causes a 500.19)' }
        [pscustomobject]@{ Layer = $file; Value = $value }
    }
}
```

## Lab

1. List the sites and app pools from applicationHost.config. Does it match `Get-IISSite` and `Get-IISAppPool`?
2. What's the server default for directory browsing? Which path overrides it, and where?
3. Run the example script (`C:\Lab\Scripts\day-02-Get-SettingSource.ps1`) for `LabApp/reports`. Which layer wins? What does it say about `reports\web.config`, and which status code from Day 1 does that explain?
4. List the configuration history folders. What changed between the two copies, and when?
5. Compare LAB-WEB01's applicationHost.config with LAB-WEB02's.
6. Make a backup before a change, the way you would on your lab VM (`Backup-WebConfiguration` or `appcmd add backup`), and write down where it went.
7. On your lab VM: turn directory browsing off for the folder in IIS Manager, then look at which file IIS Manager changed.

## Check yourself

1. In what order are IIS configuration layers applied, and which wins?

    ??? question "Answer"
        Server defaults in applicationHost.config, then location tags for the site or folder, then web.config files from the site root down. The closest layer to the folder wins.

2. Why are some sections locked at the server level?

    ??? question "Answer"
        So a site's web.config can't weaken a server-wide security setting. Setting a locked section in web.config causes a 500.19.

3. Where does IIS keep its own history of applicationHost.config?

    ??? question "Answer"
        In C:\inetpub\history, one CFGHISTORY folder per saved copy.

4. Why is a broken applicationHost.config worse than a broken web.config?

    ??? question "Answer"
        It stops every site on the server, not just one site or folder.
