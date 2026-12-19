<#
    Day 12 example: copy a folder, then verify every file by hash.

    1. Checks the source exists and makes the destination if needed.
    2. Copies everything with Copy-Item.
    3. Hashes every file on both sides and lists any that don't match
       or are missing.
#>

$source      = 'C:\Lab\Source'
$destination = 'C:\Lab\Archive'

# --- Step 1: check before acting ----------------------------------------
if (-not (Test-Path -Path $source)) {
    Write-Warning "Source folder $source doesn't exist. Nothing to copy."
    return
}
if (-not (Test-Path -Path $destination)) {
    New-Item -Path $destination -ItemType Directory | Out-Null
}

# --- Step 2: copy -------------------------------------------------------
# Join-Path builds "C:\Lab\Source\*", meaning everything inside the folder.
# -Recurse includes subfolders; -Force overwrites files already there.
Copy-Item -Path (Join-Path $source '*') -Destination $destination -Recurse -Force

# --- Step 3: hash both sides --------------------------------------------
# For each file, record its path RELATIVE to the top folder plus its hash,
# so 'C:\Lab\Source\sub\a.txt' and 'C:\Lab\Archive\sub\a.txt' both become 'sub\a.txt'.
$sourceHashes = Get-ChildItem -Path $source -File -Recurse | Get-FileHash |
    Select-Object @{ Name = 'RelPath'; Expression = { $_.Path.Substring($source.Length) } }, Hash

$destHashes = Get-ChildItem -Path $destination -File -Recurse | Get-FileHash |
    Select-Object @{ Name = 'RelPath'; Expression = { $_.Path.Substring($destination.Length) } }, Hash

# --- Step 4: compare ----------------------------------------------------
# Compare-Object lists anything that differs. <= means only in source,
# => means only in destination. Identical pairs don't appear at all.
$differences = Compare-Object -ReferenceObject $sourceHashes -DifferenceObject $destHashes -Property RelPath, Hash

if ($differences) {
    Write-Warning 'These files are missing or different:'
    $differences
} else {
    Write-Output "Verified: all $(@($sourceHashes).Count) files match by SHA256 hash."
}
