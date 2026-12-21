<#
    Day 3 example: a safe "change something" function.

    Set-LogRetention moves logs older than -Days into an archive folder.
    It supports -WhatIf and -Confirm, says what it's doing with -Verbose,
    and refuses risky values before it starts.
#>

function Set-LogRetention {
    [CmdletBinding(SupportsShouldProcess)]
    param(
        # Where the logs are now. Must exist.
        [ValidateScript({ Test-Path -Path $_ -PathType Container })]
        [string]$Path = 'C:\Lab\Logs',

        # Where old logs go. Made if it doesn't exist.
        [string]$ArchivePath = 'C:\Lab\Archive',

        # Never less than a week: a slip like 0 would move everything.
        [ValidateRange(7, 365)]
        [int]$Days = 30
    )

    $cutoff = (Get-Date).AddDays(-$Days)
    Write-Verbose "Cutoff is $cutoff"

    # Make the archive folder, but only if we're really going to use it.
    if (-not (Test-Path -Path $ArchivePath)) {
        if ($PSCmdlet.ShouldProcess($ArchivePath, 'Create archive folder')) {
            New-Item -Path $ArchivePath -ItemType Directory | Out-Null
        }
    }

    $old = Get-ChildItem -Path $Path -Filter *.log |
        Where-Object { $_.LastWriteTime -lt $cutoff }
    Write-Verbose "Found $(@($old).Count) logs older than $Days days"

    foreach ($file in $old) {
        if ($PSCmdlet.ShouldProcess($file.FullName, "Move to $ArchivePath")) {
            Move-Item -Path $file.FullName -Destination $ArchivePath
            Write-Verbose "Moved $($file.Name)"
        }
    }
}

# Always preview first.
Set-LogRetention -Verbose -WhatIf
