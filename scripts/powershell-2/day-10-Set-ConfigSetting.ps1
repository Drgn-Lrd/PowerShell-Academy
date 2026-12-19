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
