<#
.SYNOPSIS
    Scans PowerShell files for calls that fail under Constrained Language
    Mode, and suggests the cmdlet to use instead.

.DESCRIPTION
    Reads each .ps1 and .psm1 file under -Path and reports every line that
    calls a .NET method on a non-core type, uses New-Object for a .NET or COM
    type, or uses Add-Type. It's a quick check, not a full parser, so read
    each hit before changing anything.

.EXAMPLE
    .\day-07-Find-ClmProblem.ps1 -Path 'C:\Program Files\WindowsPowerShell\Modules\LabTools'
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidateScript({ Test-Path -Path $_ })]
    [string]$Path
)

$checks = @(
    @{ Pattern = '\[System\.IO\.File\]::ReadAll'; Fix = 'Get-Content -Raw' }
    @{ Pattern = '\[System\.IO\.File\]::Write';   Fix = 'Set-Content' }
    @{ Pattern = 'Net\.WebClient';                Fix = 'Invoke-RestMethod or Invoke-WebRequest' }
    @{ Pattern = 'New-Object\s+-ComObject';       Fix = 'a cmdlet, or a signed module' }
    @{ Pattern = 'Add-Type';                      Fix = 'a cmdlet, or a signed module' }
)

$files = Get-ChildItem -Path $Path -Recurse -Include *.ps1, *.psm1
foreach ($file in $files) {
    foreach ($check in $checks) {
        Select-String -Path $file.FullName -Pattern $check.Pattern | ForEach-Object {
            [pscustomobject]@{
                File = $file.Name
                Line = $_.LineNumber
                Code = $_.Line.Trim()
                Fix  = $check.Fix
            }
        }
    }
}
