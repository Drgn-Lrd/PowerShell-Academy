<#
.SYNOPSIS
    Searches script, transcript and log files for things that look like
    passwords, keys or connection strings.

.DESCRIPTION
    Reports the file, line number and the kind of secret found. The matched
    value itself is masked, so the report is safe to attach to a ticket.
    Expect some false alarms: read each hit.

.EXAMPLE
    .\day-09-Find-LeakedSecret.ps1 -Path C:\Lab\Scripts, C:\Lab\Transcripts
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [string[]]$Path
)

$patterns = [ordered]@{
    'Password in code'      = '(password|passwd|pwd)\s*=\s*[''"][^''"]+[''"]'
    'Password in output'    = '\bwith\s+\S*passw\S*|password\s*[:=]\s*\S+'
    'Plain text conversion' = 'ConvertTo-SecureString\s+.*-AsPlainText'
    'Connection string'     = 'Password=[^;]+;'
    'API key'               = '(api[_-]?key|token)\s*[:=]\s*[''"]?[A-Za-z0-9]{16,}'
}

$files = Get-ChildItem -Path $Path -File -Include *.ps1, *.psm1, *.txt, *.log, *.config, *.json -Recurse
foreach ($file in $files) {
    foreach ($kind in $patterns.Keys) {
        Select-String -Path $file.FullName -Pattern $patterns[$kind] -AllMatches | ForEach-Object {
            $masked = $_.Line
            foreach ($m in $_.Matches) {
                $masked = $masked.Replace($m.Value, ($m.Value.Substring(0, [Math]::Min(6, $m.Value.Length)) + '****'))
            }
            [pscustomobject]@{
                File = $file.FullName
                Line = $_.LineNumber
                Kind = $kind
                Text = $masked.Trim()
            }
        }
    }
}
