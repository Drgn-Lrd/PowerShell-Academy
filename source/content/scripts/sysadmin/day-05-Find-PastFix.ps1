<#
    Sysadmin Day 5 example: search exported ticket notes and logs
    for an error code or server name, newest first.

    Useful when you have a folder of exported tickets, transcripts and logs
    and want to know: has this happened before, and what fixed it?
#>
param(
    # What to look for: an error code, a server name, a phrase.
    [ValidateNotNullOrEmpty()]
    [string]$Pattern = 'LAB-WEB01',

    [string]$Path = 'C:\Lab\Notes'
)

Get-ChildItem -Path $Path -Recurse -File -Include *.txt, *.log, *.csv |
    Sort-Object -Property LastWriteTime -Descending |
    Select-String -Pattern $Pattern -SimpleMatch |
    Select-Object -Property @{ Name = 'File'; Expression = { Split-Path -Path $_.Path -Leaf } },
                            LineNumber,
                            @{ Name = 'Text'; Expression = { $_.Line.Trim() } }
