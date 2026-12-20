<#
.SYNOPSIS
    Runs the automatic part of the review checklist against a module folder
    and reports each check as Pass, Fail or Check by hand.

.DESCRIPTION
    Looks for: a manifest with a version and description; secrets; code
    that runs strings or downloads; aliases; changing functions without
    SupportsShouldProcess; calls that fail under Constrained Language Mode;
    blanket SilentlyContinue; missing help; and a valid signature.
    It doesn't replace reading the code: it makes sure the reading starts
    from a list of known problems.

.PARAMETER Path
    The module folder to review.

.EXAMPLE
    .\day-19-Invoke-ToolReview.ps1 -Path 'C:\Program Files\WindowsPowerShell\Modules\LabTools'
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidateScript({ Test-Path -Path $_ -PathType Container })]
    [string]$Path
)

$name = Split-Path -Path $Path -Leaf
$code = Get-ChildItem -Path $Path -Recurse -Include *.ps1, *.psm1
$text = ($code | ForEach-Object { Get-Content -Path $_.FullName -Raw }) -join "`n"

function New-Finding([string]$Check, [string]$Result, [string]$Detail) {
    [pscustomobject]@{ Check = $Check; Result = $Result; Detail = $Detail }
}
function Find-Lines([string]$Pattern) {
    @(Select-String -Path $code.FullName -Pattern $Pattern | ForEach-Object { "$($_.Filename):$($_.LineNumber)" })
}

# Manifest
$manifest = Join-Path -Path $Path -ChildPath "$name.psd1"
if (Test-Path -Path $manifest) {
    $m = Test-ModuleManifest -Path $manifest -ErrorAction SilentlyContinue
    $desc = Select-String -Path $manifest -Pattern "Description\s*=\s*'[^']+'" -Quiet
    New-Finding 'Manifest' $(if ($m -and $desc) { 'Pass' } else { 'Fail' }) "Version $($m.Version)$(if (-not $desc) { ', no description' })"
} else {
    New-Finding 'Manifest' 'Fail' "No $name.psd1"
}

# Security
$hits = Find-Lines '(password|passwd|pwd|apikey|api_key|token)\s*=\s*[''"]'
New-Finding 'No secrets in code' $(if ($hits) { 'Fail' } else { 'Pass' }) ($hits -join ', ')
$hits = Find-Lines '\bInvoke-Expression\b|\biex\b|DownloadString|-EncodedCommand|FromBase64String'
New-Finding 'No running strings or downloads' $(if ($hits) { 'Fail' } else { 'Pass' }) ($hits -join ', ')
$hits = Find-Lines '\[System\.IO\.File\]::|New-Object\s+(System\.)?Net\.WebClient|Add-Type'
New-Finding 'Works in Constrained Language Mode' $(if ($hits) { 'Check by hand' } else { 'Pass' }) ($hits -join ', ')

# Safety: functions with changing verbs must support -WhatIf
$changing = [regex]::Matches($text, '(?ms)^function\s+(?<n>(Set|Remove|Restart|Stop|Start|New|Clear|Reset|Send|Install|Update)-[\w]+)\s*\{(?<b>.*?)^\}')
$noWhatIf = foreach ($f in $changing) { if ($f.Groups['b'].Value -notmatch 'SupportsShouldProcess') { $f.Groups['n'].Value } }
New-Finding 'Changing functions support -WhatIf' $(if ($noWhatIf) { 'Fail' } else { 'Pass' }) ($noWhatIf -join ', ')
$hits = Find-Lines '-ErrorAction\s+SilentlyContinue|-ea\s+0\b'
New-Finding 'No hidden errors' $(if ($hits) { 'Check by hand' } else { 'Pass' }) ($hits -join ', ')

# Maintainability
$hits = Find-Lines '(\|\s*(%|\?|foreach|where)\s*\{)|(^|\s)(gci|ls|dir|cat|gc|sls)\s'
New-Finding 'No aliases' $(if ($hits) { 'Fail' } else { 'Pass' }) ($hits -join ', ')
$all = [regex]::Matches($text, '(?ms)^function\s+(?<n>[\w-]+)\s*\{(?<b>.*?)^\}')
$noHelp = foreach ($f in $all) { if ($f.Groups['b'].Value -notmatch '\.SYNOPSIS') { $f.Groups['n'].Value } }
New-Finding 'Every function has help' $(if ($noHelp) { 'Fail' } else { 'Pass' }) ($noHelp -join ', ')

# Signature
$unsigned = foreach ($f in $code) { if ((Get-AuthenticodeSignature -FilePath $f.FullName).Status -ne 'Valid') { $f.Name } }
New-Finding 'Signed and unchanged' $(if ($unsigned) { 'Fail' } else { 'Pass' }) ($unsigned -join ', ')
