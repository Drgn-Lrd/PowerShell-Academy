# Day 12: Files and folders

**Goal:** create, copy, move, rename and delete files and folders with PowerShell, check that things exist first, and prove a copy is identical.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### The item commands

Files and folders are **items**. The same handful of commands work on them:

| Command | Does | Example |
| --- | --- | --- |
| `Test-Path` | Is it there? (True or False) | `Test-Path C:\Lab\Reports` |
| `New-Item` | Make a file or folder | `New-Item C:\Lab\Archive -ItemType Directory` |
| `Copy-Item` | Copy | `Copy-Item C:\Lab\a.txt C:\Lab\Archive` |
| `Move-Item` | Move | `Move-Item C:\Lab\a.txt C:\Lab\Archive` |
| `Rename-Item` | Rename in place | `Rename-Item C:\Lab\a.txt b.txt` |
| `Remove-Item` | Delete | `Remove-Item C:\Lab\b.txt` |

Useful parameters:

- `-Recurse`: include everything inside a folder (for `Copy-Item`, `Remove-Item`, `Get-ChildItem`).
- `-Force`: overwrite, or include hidden and read-only items.
- `-WhatIf`: preview. Use it on every `Move-Item` and `Remove-Item` until you're sure.

!!! warning "Security"
    `Remove-Item -Recurse -Force` deletes a folder and everything in it, with no Recycle Bin. Check the path with `Test-Path` and run with `-WhatIf` first. A variable that's accidentally empty can turn `"$folder\*"` into `"\*"`, the top of the drive.

### Building paths safely

Gluing paths together with `+` or quotes is how you end up with `C:\Lab\\Reports` or `C:\LabReports`. `Join-Path` puts exactly one backslash in the right place:

```powershell
Join-Path -Path 'C:\Lab' -ChildPath 'Reports'      # C:\Lab\Reports
Split-Path -Path 'C:\Lab\Reports\a.csv' -Leaf      # a.csv
Split-Path -Path 'C:\Lab\Reports\a.csv' -Parent    # C:\Lab\Reports
```

### Check, then act

Good scripts check before they change anything:

```powershell
if (-not (Test-Path -Path 'C:\Lab\Archive')) {
    New-Item -Path 'C:\Lab\Archive' -ItemType Directory | Out-Null
}
```

`| Out-Null` hides the output of `New-Item` when you don't need to see it.

### Proving a copy is identical

A **hash** is a short code calculated from a file's contents. Change one byte and the hash changes completely. If two files have the same hash, they're identical.

```powershell
Get-FileHash -Path 'C:\Lab\Source\a.txt'
Get-FileHash -Path 'C:\Lab\Archive\a.txt'
```

The default algorithm is SHA256. Compare the `Hash` values.

!!! info "Automate it"
    Checking two hashes by eye is fine for one file. For a whole folder, let PowerShell compare every file and list only the ones that don't match. That's what the example script does.

### Moving files: four ways

Moving files is a good example of more than one way. All four of these work from a PowerShell prompt:

| Way | Example | Best for |
| --- | --- | --- |
| `Move-Item` | `Move-Item C:\Lab\a.txt C:\Lab\Archive` | One item or a wildcard; supports `-WhatIf` |
| `Get-ChildItem` piped to `Move-Item` | `Get-ChildItem C:\Lab\Logs -Filter *.log \| Where-Object LastWriteTime -lt (Get-Date).AddDays(-30) \| Move-Item -Destination C:\Lab\Archive` | Many items picked by a rule |
| The Command Prompt's `move` | `cmd /c move C:\Lab\a.txt C:\Lab\Archive` | Reading older batch files and instructions |
| robocopy | `robocopy C:\Lab\Logs C:\Lab\Archive *.log /MOV /MINAGE:30` | Big jobs that need retries, a log, or restarting |

A few things to know:

- In PowerShell, typing `move` on its own runs `Move-Item`, because `move` is an alias. To get the Command Prompt's own `move`, run it through `cmd /c`.
- robocopy's `/MOV` copies the files and then deletes them from the source; `/MINAGE:30` skips files newer than 30 days. Add `/L` to list what it would do without doing it. It isn't a cmdlet, so it doesn't understand `-WhatIf`.
- robocopy reports success through `$LASTEXITCODE`: 0 to 7 mean success, 8 or more mean at least one file failed.

!!! note "More than one way"
    .NET can do file work directly, and some scripts use it for speed: `[IO.File]::Exists('C:\Lab\a.txt')` in place of `Test-Path`, `[IO.File]::Move()` in place of `Move-Item`, `[IO.Path]::Combine()` in place of `Join-Path`.

!!! tip "Same command, different spelling"
    The item commands have aliases you'll see in other people's scripts. They run the exact same command: `cp` and `copy` for `Copy-Item`, `mv` and `move` for `Move-Item`, `del`, `rm` and `erase` for `Remove-Item`, `ren` for `Rename-Item`, `ls`, `dir` and `gci` for `Get-ChildItem`. `mkdir` and `md` make a folder.

## Try it

```powershell
New-Item -Path C:\Lab\Source -ItemType Directory -Force
'hello' | Out-File C:\Lab\Source\a.txt
Test-Path C:\Lab\Source\a.txt
Copy-Item C:\Lab\Source\a.txt C:\Lab\Source\b.txt
Rename-Item C:\Lab\Source\b.txt c.txt
Get-ChildItem C:\Lab\Source
Remove-Item C:\Lab\Source\c.txt -WhatIf
Get-FileHash C:\Lab\Source\a.txt
```

## Example script

```powershell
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
```

## Lab

1. Make some test files:
    ```powershell
    New-Item -Path C:\Lab\Source\sub -ItemType Directory -Force
    1..20 | ForEach-Object { "file $_" | Out-File "C:\Lab\Source\sub\small$_.txt" }
    ```
2. Using only the item commands, make a folder `C:\Lab\Temp`, copy `small1.txt` into it, rename the copy to `renamed.txt`, then move it to `C:\Lab\Source`. Check each step with `Get-ChildItem`.
3. Delete `C:\Lab\Temp` with `Remove-Item -Recurse`, using `-WhatIf` first.
4. Run the example script. It should report that all files match.
5. Open `C:\Lab\Archive\sub\small1.txt`, change one letter, save, and run only Steps 3 and 4 (select those lines in the ISE and press **F8**). What does the script report?
6. Move files four ways, using the test files in `C:\Lab\Source\sub`:
    ```powershell
    Move-Item -Path C:\Lab\Source\sub\small3.txt -Destination C:\Lab\Archive
    cmd /c move C:\Lab\Source\sub\small4.txt C:\Lab\Archive
    robocopy C:\Lab\Source\sub C:\Lab\Archive small2.txt /MOV
    Get-ChildItem -Path C:\Lab\Source\sub -Filter 'small1*' | Move-Item -Destination C:\Lab\Archive -WhatIf
    ```
    Which would you pick for 10,000 files over the network, and why?
7. Rewrite step 2 of this lab using only aliases (`md`, `cp`, `ren`, `mv`). It's the same commands, just spelled differently. Which version would be easier for someone else to read?

## Check yourself

1. Why use `Join-Path` instead of gluing strings together?

    ??? question "Answer"
        It always puts exactly one backslash between the parts, so you can't end up with a doubled or missing backslash.

2. What should you always do before `Remove-Item -Recurse -Force`?

    ??? question "Answer"
        Check the path is what you expect (and not empty) with `Test-Path`, and run it with `-WhatIf` first.

3. Is `mv` a different way to move a file than `Move-Item`?

    ??? question "Answer"
        No. `mv` is an alias, so it's the same command spelled differently. `robocopy /MOV` or `cmd /c move` would be different ways.

4. Two files have the same SHA256 hash. What does that tell you?

    ??? question "Answer"
        Their contents are identical, so the copy arrived in one piece.
