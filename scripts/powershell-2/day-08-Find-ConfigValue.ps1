<#
    Day 8 example: find which config files mention a value, and where.

    Searches every file in a folder for some text and reports the file name,
    line number and the line itself. Uses -SimpleMatch so dots and brackets
    in the text are taken literally.

    Example:
        .\day-08-Find-ConfigValue.ps1 -Text '9988776655443322110099887766554433221100'
#>
param(
    [Parameter(Mandatory)]
    [string]$Text,

    [ValidateScript({ Test-Path -Path $_ -PathType Container })]
    [string]$Folder = 'C:\Lab\Config'
)

$files = Get-ChildItem -Path $Folder -File
"Searching $($files.Count) files in $Folder for: $Text"

$hits = Select-String -Path $files.FullName -Pattern $Text -SimpleMatch

if (-not $hits) {
    "Not found in any file."
    return
}

$hits | Select-Object -Property Filename, LineNumber, @{ Name = 'Line'; Expression = { $_.Line.Trim() } }

# Which files did NOT mention it? Often that's the more useful answer.
$found   = $hits.Filename | Sort-Object -Unique
$missing = $files.Name | Where-Object { $_ -notin $found }
''
"Found in $(@($found).Count) of $($files.Count) files."
if ($missing) { "Not in: $($missing -join ', ')" }
