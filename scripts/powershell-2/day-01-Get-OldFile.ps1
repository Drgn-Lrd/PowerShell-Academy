<#
.SYNOPSIS
    Lists files older than a number of days in one folder.

.DESCRIPTION
    Read-only. Shows the name, size and age of every file older than -Days
    in -Path, oldest first. Use it to see what a clean-up would remove
    before you remove anything.

.PARAMETER Path
    The folder to look in. It must already exist. Default: C:\Lab\Logs.

.PARAMETER Days
    How old a file must be to count, from 1 to 365. Default 30.

.PARAMETER Filter
    Which files to look at, like *.log. Default: every file.

.EXAMPLE
    .\day-01-Get-OldFile.ps1 -Path C:\Lab\Logs -Days 30 -Filter *.log
#>
param(
    # The folder must exist: the check runs before anything else.
    [ValidateScript({ Test-Path -Path $_ -PathType Container })]
    [string]$Path = 'C:\Lab\Logs',

    # A range stops a slip like -Days 0, which would match everything.
    [ValidateRange(1, 365)]
    [int]$Days = 30,

    [ValidateNotNullOrEmpty()]
    [string]$Filter = '*'
)

# Work out the cutoff once, not once per file.
$cutoff = (Get-Date).AddDays(-$Days)

Get-ChildItem -Path $Path -Filter $Filter -File |
    Where-Object { $_.LastWriteTime -lt $cutoff } |
    Sort-Object -Property LastWriteTime |
    Select-Object -Property Name,
        @{ Name = 'SizeKB';  Expression = { [math]::Round($_.Length / 1KB, 1) } },
        @{ Name = 'AgeDays'; Expression = { ((Get-Date) - $_.LastWriteTime).Days } }
