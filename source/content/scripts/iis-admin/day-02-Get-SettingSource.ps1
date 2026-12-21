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
