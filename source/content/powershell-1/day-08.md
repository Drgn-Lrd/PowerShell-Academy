# Day 8: Select, sort and measure

**Goal:** choose which properties to keep, put results in order, and total them up.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### Select-Object

`Select-Object` keeps some properties or some objects:

```powershell
Get-Service | Select-Object -Property Name, Status       # just two properties
Get-Process | Select-Object -First 3                      # just the first three objects
Get-Process | Select-Object -Last 3                       # the last three
Get-Service -Name Spooler | Select-Object -ExpandProperty Status   # just the value itself
```

`-ExpandProperty` matters when you want the value, not an object holding it. Compare the output of `Select-Object -Property Status` with `-ExpandProperty Status`.

### Calculated properties

You can make a new property on the fly with a hashtable: a `Name` and an `Expression`.

```powershell
Get-ChildItem -Path C:\Windows -File |
    Select-Object Name, @{ Name = 'SizeKB'; Expression = { [math]::Round($_.Length / 1KB, 1) } }
```

PowerShell understands `KB`, `MB`, `GB` and `TB` as numbers, so `$_.Length / 1MB` gives megabytes.

### Sort-Object

```powershell
Get-Service | Sort-Object -Property Status, Name      # by status, then name
Get-Process | Sort-Object -Property CPU -Descending   # biggest first
Get-ChildItem C:\Lab | Sort-Object LastWriteTime      # oldest first
```

### Measure-Object

```powershell
Get-Service | Measure-Object                          # count
Get-ChildItem -Path C:\Windows -File |
    Measure-Object -Property Length -Sum -Average -Maximum
```

## Try it

```powershell
Get-Process | Sort-Object WorkingSet -Descending | Select-Object -First 5 Name, WorkingSet
Get-ChildItem C:\Windows\System32 -Filter *.dll | Measure-Object -Property Length -Sum
Get-Service | Sort-Object StartType | Select-Object Name, StartType, Status
```

## Example script

```powershell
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
```

!!! note "More than one way"
    Counting can be written several ways. All of these give the number of services:

    ```powershell
    (Get-Service | Measure-Object).Count
    (Get-Service).Count
    @(Get-Service).Count
    ```

    The `@( )` version is the safest in scripts: it always makes a list, so `.Count` works even when only one item comes back. You'll see all three.

## Lab

1. List the five largest files under `C:\Windows\Logs` with sizes in MB (run the example script).
2. Change it to show the ten **oldest** files instead. What did you change?
3. Count how many services are Running and how many are Stopped. Hint: run `Get-Service | Where-Object Status -eq 'Running' | Measure-Object`, then the same for Stopped.
4. Show the total size of `C:\Windows\System32\*.dll` files in GB, rounded to two decimals.
5. Compare `Get-Service Spooler | Select-Object Status` with `Get-Service Spooler | Select-Object -ExpandProperty Status`. What's different?

## Check yourself

1. What does `-ExpandProperty` give you that `-Property` doesn't?

    ??? question "Answer"
        The bare value itself, instead of an object that holds the value.

2. What two keys does a calculated property need?

    ??? question "Answer"
        `Name` and `Expression`.

3. How do you sort biggest first?

    ??? question "Answer"
        Add `-Descending` to `Sort-Object`.
