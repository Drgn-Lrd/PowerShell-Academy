<#
    Day 8 example: the largest files in a folder tree, in MB.

    Useful when a disk fills up and you need to know what's taking the space.
    It only READS. It deletes nothing.
#>

# The folder to look in. Change as needed.
$folder = 'C:\Windows\Logs'

# How many of the biggest files to show.
$top = 5

Get-ChildItem -Path $folder -File -Recurse -ErrorAction SilentlyContinue |
    # -Recurse looks in every subfolder too.
    # -ErrorAction SilentlyContinue skips folders we're not allowed to read,
    # instead of filling the screen with red "Access denied" errors.

    Sort-Object -Property Length -Descending |
    # Biggest first. Length is the file size in bytes.

    Select-Object -First $top -Property FullName,
        @{ Name = 'SizeMB'; Expression = { [math]::Round($_.Length / 1MB, 2) } },
        LastWriteTime
    # FullName is the whole path, so you know exactly where the file is.
    # SizeMB is calculated, because bytes are hard to read.

# Then the total size of everything in the folder, for context.
$total = Get-ChildItem -Path $folder -File -Recurse -ErrorAction SilentlyContinue |
    Measure-Object -Property Length -Sum

Write-Output ("Total: {0:N0} files, {1:N2} MB" -f $total.Count, ($total.Sum / 1MB))
# The -f operator fills {0} and {1} with the values after it.
# :N0 and :N2 mean "number with thousands separators, 0 or 2 decimal places".
