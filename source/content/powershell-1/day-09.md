# Day 9: Filtering

**Goal:** keep only the objects you care about, and do it as early as possible.

**Time:** about 15 minutes reading, 20 minutes lab.

## Read

### Where-Object

`Where-Object` keeps the objects that pass a test and drops the rest.

There are two ways to write it. The **simple** form, for one test:

```powershell
Get-Service | Where-Object Status -eq 'Stopped'
```

The **script block** form, for anything more:

```powershell
Get-Service | Where-Object { $_.Status -eq 'Stopped' -and $_.StartType -eq 'Automatic' }
```

Inside `{ }`, `$_` is the object being tested. `-and` means both tests must pass; `-or` means either can.

Common comparison operators (more on Day 15):

| Operator | Means |
| --- | --- |
| `-eq` / `-ne` | equal / not equal |
| `-gt` / `-lt` | greater than / less than |
| `-ge` / `-le` | greater or equal / less or equal |
| `-like` | matches a wildcard pattern, like `'*sql*'` |

Text comparisons ignore upper and lower case by default.

### Filter left

**Filter left** means: filter as early in the pipeline as you can, ideally inside the first command.

```powershell
# Slower: get every file, then throw most away
Get-ChildItem -Path C:\Windows -Recurse | Where-Object Extension -eq '.log'

# Faster: ask for only .log files in the first place
Get-ChildItem -Path C:\Windows -Recurse -Filter '*.log'
```

The second version asks the file system to do the work. On a big folder, or across a network, the difference can be minutes.

Many commands have their own filter parameters: `Get-ChildItem -Filter`, `Get-Service -Name`, `Get-Process -Name`, and `Get-WinEvent -FilterHashtable` (sysadmin course). Use them first, then `Where-Object` for anything they can't do.

!!! info "Automate it"
    Filtering is how you turn "look through everything" into "show me only what needs attention". A filter like *automatic services that are stopped* is a check you can save and run every morning instead of scrolling through a list by eye.

## Try it

```powershell
Get-Service | Where-Object Status -eq 'Running'
Get-Process | Where-Object { $_.WorkingSet -gt 100MB }
Get-ChildItem C:\Windows -File | Where-Object { $_.LastWriteTime -gt (Get-Date).AddDays(-7) }

# See filter left for yourself:
Measure-Command { Get-ChildItem C:\Windows -Recurse -ErrorAction SilentlyContinue | Where-Object Extension -eq '.log' }
Measure-Command { Get-ChildItem C:\Windows -Recurse -Filter '*.log' -ErrorAction SilentlyContinue }
```

`Measure-Command` times whatever is inside the `{ }`. Compare the `TotalSeconds`.

## Example script

```powershell
<#
    Day 9 example: services that should be running but aren't.

    "Should be running" = StartType Automatic.
    Some automatic services stop on their own after doing their job,
    so we keep a short list of names to ignore.
#>

# Services known to stop by themselves. Add to this list as you learn your servers.
$ignore = 'gupdate', 'sppsvc', 'RemoteRegistry', 'tiledatamodelsvc'

Get-Service |
    Where-Object {
        $_.StartType -eq 'Automatic' -and     # should start with Windows
        $_.Status    -eq 'Stopped'   -and     # but isn't running
        $ignore -notcontains $_.Name          # and isn't on our ignore list
    } |
    Select-Object -Property Name, DisplayName, Status, StartType
```

!!! tip "Same command, different spelling"
    `Where-Object` has more spellings than any other command. These are all the same command, and you'll meet every one of them:

    ```powershell
    Get-Service | Where-Object Status -eq 'Stopped'               # short form
    Get-Service | Where-Object { $_.Status -eq 'Stopped' }        # script block with $_
    Get-Service | Where-Object { $PSItem.Status -eq 'Stopped' }   # $PSItem is another name for $_
    Get-Service | ? Status -eq Stopped                            # ? is an alias for Where-Object
    ```

    Write the first two in your own scripts. Recognize the rest when you read.

!!! note "More than one way"
    Two genuinely different ways to filter the same list:

    - The command's own filter, like `Get-ChildItem -Filter '*.log'` or `Get-Service -Name W*`. Fastest, but only for what that command supports.
    - The `.Where()` method on a list you already have: `$services.Where({ $_.Status -eq 'Stopped' })`. It skips the pipeline, so it's quicker on big lists, but everything has to be collected first.

## Lab

1. Find stopped services set to start automatically (run the example script). Are any of them real problems?
2. Find processes using more than 50 MB of memory.
3. Find files in `C:\Windows` (top level only) changed in the last 30 days.
4. Find services whose display name contains "Windows". Use `-like` with wildcards.
5. Time the two "filter left" commands from **Try it**. How much faster was `-Filter`?

## Check yourself

1. What does "filter left" mean, and why does it matter?

    ??? question "Answer"
        Filter as early as possible, ideally in the first command's own parameters, so less data is collected and passed along. It's much faster, especially across a network.

2. Write a `Where-Object` test for processes using more than 200 MB.

    ??? question "Answer"
        `Where-Object { $_.WorkingSet -gt 200MB }`

3. Are text comparisons with `-eq` case sensitive?

    ??? question "Answer"
        No. `-eq` ignores case by default. Use `-ceq` for a case-sensitive test.
