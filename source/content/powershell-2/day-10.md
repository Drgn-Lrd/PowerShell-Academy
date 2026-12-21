# Day 10: XML, JSON and CSV

**Goal:** read and change settings in XML and JSON files as data, keep the files valid, and prove that only the setting you meant to change was changed.

**Time:** about 20 minutes reading, 25 minutes lab.

## Read

### Text or data?

Day 9 changed config files as text, with `-replace`. That works, but a pattern can match the wrong line, and nothing stops you writing a file the app can't read. When a file has structure, read it as **data** instead: PowerShell turns it into objects, you change one property by name, and it writes valid XML or JSON back.

| File type | Read it | Write it back |
| --- | --- | --- |
| XML (`web.config`) | `[xml](Get-Content -Path $f -Raw)` | `$xml.Save($f)` |
| JSON (`appsettings.json`) | `Get-Content -Path $f -Raw \| ConvertFrom-Json` | `ConvertTo-Json -Depth 10 \| Set-Content` |
| CSV | `Import-Csv -Path $f` | `Export-Csv -Path $f -NoTypeInformation` |

### XML

`[xml]` in front of the text turns it into an XML document. Then each element is a property you can walk down to:

```powershell
$xml = [xml](Get-Content -Path C:\Lab\Config\web1.config -Raw)
$xml.configuration.appSettings.add
```

That shows every `<add>` line in `<appSettings>` as a table of `key` and `value`. To get one by its key, filter it, or ask for it with an **XPath**, a path language for XML:

```powershell
$xml.configuration.appSettings.add | Where-Object key -eq 'LogLevel'
$node = $xml.SelectSingleNode("//add[@key='LogLevel']")
$node.value
```

Read the XPath as: `//add` any `<add>` element, anywhere; `[@key='LogLevel']` whose `key` attribute is `LogLevel`.

Change the attribute, then save. `Save()` needs the full path:

```powershell
$node.value = 'Info'
$xml.Save('C:\Lab\Config\web1.config')
```

`Save()` writes valid XML every time: quotes, `&amp;` and closing tags are handled for you. It also lays the file out with its own indentation, so a file you change this way can look different line by line even where nothing changed. Compare the **settings**, not the lines, to prove what changed (see below).

### JSON

`ConvertFrom-Json` turns JSON text into objects. Read the file with `-Raw` so it gets the whole thing at once:

```powershell
$json = Get-Content -Path C:\Lab\Config\appsettings.json -Raw | ConvertFrom-Json
$json.Logging.LogLevel.Default
$json.Logging.LogLevel.Default = 'Information'
$json | ConvertTo-Json -Depth 10 | Set-Content -Path C:\Lab\Config\appsettings.json
```

!!! warning "Security"
    `ConvertTo-Json` only goes **2 levels deep** unless you say otherwise. Anything deeper is flattened to text, and the app loses those settings. Always give `-Depth 10` (or more) when you write a config file back. Also check the encoding (Day 8): `Set-Content` in 5.1 doesn't write the same bytes as the original file.

### Proving nothing else changed

Read every setting before and after, then compare. `Compare-Object` shows only the differences:

```powershell
$file   = 'C:\Lab\Config\web2.config'
$before = ([xml](Get-Content -Path $file -Raw)).configuration.appSettings.add | Select-Object -Property key, value

$xml  = [xml](Get-Content -Path $file -Raw)
$xml.SelectSingleNode("//add[@key='Timeout']").value = '90'
$xml.Save($file)

$after = ([xml](Get-Content -Path $file -Raw)).configuration.appSettings.add | Select-Object -Property key, value
Compare-Object -ReferenceObject $before -DifferenceObject $after -Property key, value
```

Two rows come back for the one setting that changed: `<=` is the old value, `=>` the new one. Any other row means something else changed.

### CSV

You met `Import-Csv` and `Export-Csv` in Month 1. Two things trip people up:

- Every value comes back as **text**. `'9' -gt '10'` is `True` as text. Cast before you compare: `[int]$row.Days -gt 10`.
- `Export-Csv` without `-NoTypeInformation` adds a `#TYPE` line at the top in 5.1, which confuses Excel and other tools.

!!! tip "Same command, different spelling"
    `[xml]$x = Get-Content -Path $f -Raw` and `$x = [xml](Get-Content -Path $f -Raw)` do the same thing. You'll see both. `ipcsv` and `epcsv` are `Import-Csv` and `Export-Csv`.

## Try it

```powershell
$xml = [xml](Get-Content -Path C:\Lab\Config\web1.config -Raw)
$xml.configuration.appSettings.add
$xml.configuration.connectionStrings.add.connectionString
```

```powershell
$xml = [xml](Get-Content -Path C:\Lab\Config\web1.config -Raw)
$node = $xml.SelectSingleNode("//add[@key='LogLevel']")
$node.value
$node.value = 'Info'
$xml.Save('C:\Lab\Config\web1.config')
Select-String -Path C:\Lab\Config\web1.config -Pattern 'LogLevel'
```

```powershell
$json = Get-Content -Path C:\Lab\Config\appsettings.json -Raw | ConvertFrom-Json
$json.Server
$json.Logging.LogLevel.Default
$json | ConvertTo-Json
```

Look closely at the `Console` section in the last output: with the default depth of 2, its `LogLevel` has turned into the text `@{Default=Information}`. Written back to the file, the app would lose that setting.

```powershell
$json = Get-Content -Path C:\Lab\Config\appsettings.json -Raw | ConvertFrom-Json
$json | ConvertTo-Json -Depth 10
```

```powershell
$before = ([xml](Get-Content -Path C:\Lab\Config\web2.config -Raw)).configuration.appSettings.add | Select-Object -Property key, value
$xml = [xml](Get-Content -Path C:\Lab\Config\web2.config -Raw)
$xml.SelectSingleNode("//add[@key='Timeout']").value = '90'
$xml.Save('C:\Lab\Config\web2.config')
$after = ([xml](Get-Content -Path C:\Lab\Config\web2.config -Raw)).configuration.appSettings.add | Select-Object -Property key, value
Compare-Object -ReferenceObject $before -DifferenceObject $after -Property key, value
```

## Example script

```powershell
<#
    Day 10 example: change one setting in an XML or JSON config file,
    and prove nothing else changed.

    -Path is the file, -Setting the name and -Value the new value.
    For XML it changes <add key="Setting" value="..."/> in appSettings.
    For JSON, -Setting is a dotted path like Logging.LogLevel.Default.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [Parameter(Mandatory)]
    [ValidateScript({ Test-Path -Path $_ -PathType Leaf })]
    [string]$Path,

    [Parameter(Mandatory)]
    [string]$Setting,

    [Parameter(Mandatory)]
    [string]$Value
)

# Turns nested JSON objects into flat Name/Value pairs, like Logging.LogLevel.Default = Warning.
function ConvertTo-FlatSetting {
    param($Object, [string]$Prefix = '')
    foreach ($p in $Object.psobject.Properties) {
        $name = if ($Prefix) { "$Prefix.$($p.Name)" } else { $p.Name }
        if ($p.Value -is [System.Management.Automation.PSCustomObject]) { ConvertTo-FlatSetting -Object $p.Value -Prefix $name }
        else { [pscustomobject]@{ Name = $name; Value = "$($p.Value)" } }
    }
}

# Every setting in the file as Name/Value pairs, so before and after can be compared.
function Get-SettingList {
    param([string]$Path)
    if ($Path -like '*.json') {
        ConvertTo-FlatSetting -Object (Get-Content -Path $Path -Raw | ConvertFrom-Json)
    } else {
        ([xml](Get-Content -Path $Path -Raw)).configuration.appSettings.add |
            ForEach-Object { [pscustomobject]@{ Name = $_.key; Value = $_.value } }
    }
}

$before = Get-SettingList -Path $Path

if ($Path -like '*.json') {
    $data  = Get-Content -Path $Path -Raw | ConvertFrom-Json
    $parts = $Setting.Split('.')
    $parent = $data
    foreach ($p in $parts[0..($parts.Count - 2)]) { if ($parts.Count -gt 1) { $parent = $parent.$p } }
    $leaf = $parts[-1]
    $old  = $parent.$leaf
    if ($null -eq $old) { throw "$Setting wasn't found in $Path. Nothing was changed." }
    if ($PSCmdlet.ShouldProcess($Path, "Set $Setting from '$old' to '$Value'")) {
        $parent.$leaf = $Value
        $data | ConvertTo-Json -Depth 10 | Set-Content -Path $Path
    }
} else {
    $xml  = [xml](Get-Content -Path $Path -Raw)
    $node = $xml.SelectSingleNode("//appSettings/add[@key='$Setting']")
    if (-not $node) { throw "$Setting wasn't found in $Path. Nothing was changed." }
    $old = $node.value
    if ($PSCmdlet.ShouldProcess($Path, "Set $Setting from '$old' to '$Value'")) {
        $node.value = $Value
        $xml.Save((Resolve-Path -Path $Path).Path)
    }
}

if ($WhatIfPreference) { return }     # a preview changes nothing, so there's nothing to compare

$after = Get-SettingList -Path $Path
"$Setting in $(Split-Path -Path $Path -Leaf): '$old' -> '$Value'"
'Differences:'
Compare-Object -ReferenceObject $before -DifferenceObject $after -Property Name, Value
```

!!! note "More than one way"
    Changing a setting in an XML config file:

    - **As text with `-replace`** (Day 9): quick, works on any file, but the pattern can match the wrong line and nothing checks the result is valid XML.
    - **As data with `[xml]` and `Save()`**: you change exactly one attribute by name, and the file stays valid.
    - **With the app's own tool**: for IIS settings, `Set-WebConfigurationProperty` (WebAdministration module) or `appcmd.exe` know the file's rules, and are the safest choice when they cover the setting.

!!! info "Automate it"
    The same `[xml]` code runs on every web server with `Invoke-Command`. Collect the before and after settings from each server, and the report shows exactly what changed where.

## Lab

1. Read `web1.config` as XML and list every `appSettings` key and value. What is `SqlServer` set to?
2. Change `LogLevel` in `web1.config` to `Warning` with `SelectSingleNode` and `Save()`. Read it back with `Select-String`.
3. Read `appsettings.json` and print `Certificate.Thumbprint`. Then convert it back with `ConvertTo-Json` and no `-Depth`. What happened to `Logging.Console.LogLevel`?
4. Run the before-and-after block from **Try it**. How many rows does `Compare-Object` show, and what does each one mean?
5. Run the example script (`C:\Lab\Scripts\day-10-Set-ConfigSetting.ps1`) with `-WhatIf` on `web3.config` to set `Timeout` to `45`, then without `-WhatIf`.
6. Run it on `appsettings.json` with `-Setting Logging.LogLevel.Default -Value Information`. Check the file is still valid by reading it with `ConvertFrom-Json`.

## Check yourself

1. Why is changing a config file as data safer than changing it as text?

    ??? question "Answer"
        You change one setting by name, so a pattern can't hit the wrong line, and PowerShell writes the file back as valid XML or JSON.

2. What does the XPath `//add[@key='LogLevel']` find?

    ??? question "Answer"
        Any `<add>` element, anywhere in the document, whose `key` attribute is `LogLevel`.

3. What goes wrong if you write JSON back with `ConvertTo-Json` and no `-Depth`?

    ??? question "Answer"
        Anything more than 2 levels deep is turned into text, so the app loses those settings.

4. How do you prove only one setting changed?

    ??? question "Answer"
        Read every setting before and after the change, and compare them with `Compare-Object`. Only the setting you changed should show up.
