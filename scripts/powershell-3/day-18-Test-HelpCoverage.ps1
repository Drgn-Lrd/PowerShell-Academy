<#
.SYNOPSIS
    Checks every function in a module file for complete comment-based help:
    synopsis, description, at least one example, and a .PARAMETER entry
    for every parameter.

.DESCRIPTION
    Reads the .psm1 as text, so it works before the module is imported and
    on a module that won't import. It's a quick check, not a full parser:
    help placed before the function keyword isn't seen.

.PARAMETER Path
    The .psm1 file to check.

.EXAMPLE
    .\day-18-Test-HelpCoverage.ps1 -Path 'C:\Program Files\WindowsPowerShell\Modules\LabTools\LabTools.psm1'
    One row per function, with what's missing.

.OUTPUTS
    PSCustomObject with Function, Synopsis, Description, Examples, MissingParameters and Complete.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidateScript({ Test-Path -Path $_ -PathType Leaf })]
    [string]$Path
)

$text = Get-Content -Path $Path -Raw

# A function runs from "function Name {" to a closing brace at the start of a line.
$functions = [regex]::Matches($text, '(?ms)^function\s+(?<name>[\w-]+)\s*\{(?<body>.*?)^\}')

foreach ($f in $functions) {
    $name = $f.Groups['name'].Value
    $body = $f.Groups['body'].Value
    $help = if ($body -match '(?s)<#(?<help>.*?)#>') { $Matches.help } else { '' }

    # Parameter names: every $name inside param( ... ), skipping automatic variables.
    $params = @()
    if ($body -match '(?s)param\s*\((?<p>.*?)\)\s*\r?\n') {
        $params = [regex]::Matches($Matches.p, '\$(?!_\b|true\b|false\b|null\b|env:)(?<n>\w+)') |
            ForEach-Object { $_.Groups['n'].Value } | Sort-Object -Unique
    }
    $missing = foreach ($p in $params) {
        if ($help -notmatch "(?m)^\s*\.PARAMETER\s+$p\b") { $p }
    }
    $examples = [regex]::Matches($help, '(?m)^\s*\.EXAMPLE').Count

    [pscustomobject]@{
        Function          = $name
        Synopsis          = $help -match '(?m)^\s*\.SYNOPSIS'
        Description       = $help -match '(?m)^\s*\.DESCRIPTION'
        Examples          = $examples
        MissingParameters = $missing -join ', '
        Complete          = ($help -match '\.SYNOPSIS') -and ($help -match '\.DESCRIPTION') -and $examples -gt 0 -and -not $missing
    }
}
