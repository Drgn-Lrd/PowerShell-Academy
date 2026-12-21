# Day 14: Arrays and hashtables

**Goal:** keep a list of exact server names in an array, and look up facts about each one in a hashtable.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### Arrays: lists of things

An **array** holds several values in order.

```powershell
$servers = 'LAB-WEB01', 'LAB-WEB02', 'LAB-SQL01'
$servers.Count      # 3
$servers[0]         # LAB-WEB01  (counting starts at 0)
$servers[-1]        # LAB-SQL01  (-1 is the last one)
```

`@()` makes an array explicitly, even an empty one or one with a single item:

```powershell
$empty = @()
$one   = @('LAB-WEB01')
```

Add to an array with `+=`:

```powershell
$servers += 'LAB-APP01'
```

(`+=` rebuilds the whole array each time. Fine for a few dozen items. Month 3 covers faster options.)

### Reading the list from a file

Typing server names into every script means editing every script when the list changes. Keep them in a file instead:

```powershell
$servers = Get-Content -Path 'C:\Lab\servers.txt'
```

Each line becomes one item. Watch for blank lines and stray spaces at the end of lines; they become bad server names. Clean them up as you read:

```powershell
$servers = Get-Content -Path 'C:\Lab\servers.txt' |
    ForEach-Object { $_.Trim() } |          # remove spaces at each end
    Where-Object { $_ -ne '' }              # drop blank lines
```

!!! info "Automate it"
    One file of names, read by every script, means the list changes in one place. Add a server to the file and every script that reads it picks it up, with nothing to edit inside the scripts.

### Hashtables: look things up by name

A **hashtable** stores pairs: a **key** and a **value**. You look up a value by its key, like a dictionary.

```powershell
$roles = @{
    'LAB-WEB01' = 'Web'
    'LAB-WEB02' = 'Web'
    'LAB-SQL01' = 'Database'
}

$roles['LAB-SQL01']             # Database
$roles.ContainsKey('LAB-APP01') # False
$roles.Keys                     # all the names
$roles['LAB-APP01'] = 'App'     # add or change a pair
```

Keys ignore case by default, so `$roles['lab-sql01']` works too.

Hashtables don't keep their order. If order matters (like report columns), use `[ordered]@{ }`.

### A preview: custom objects

Put `[PSCustomObject]` in front of a hashtable and it becomes an object, just like the ones commands return. You can sort it, filter it and export it:

```powershell
[PSCustomObject]@{ Server = 'LAB-WEB01'; Role = 'Web'; Reachable = $true }
```

You'll use this all the time to build report rows.

## Try it

```powershell
$servers = Get-Content C:\Lab\servers.txt
$servers.Count
$servers[0]
$roles = @{ 'LAB-WEB01' = 'Web'; 'LAB-SQL01' = 'Database' }
$roles['LAB-WEB01']
$roles.Keys
```

## Example script

```powershell
<#
    Day 14 example: match the server list file against a table of roles.

    Shows each server with its role, and flags any server in the list
    that has no role recorded, so gaps stand out.
#>

# --- The server list: exact names, one per line ---------------------
$servers = Get-Content -Path 'C:\Lab\servers.txt' |
    ForEach-Object { $_.Trim() } |
    Where-Object { $_ -ne '' }

# --- What we know about each server --------------------------------------
# In real life this might come from a CSV your team keeps up to date.
$roles = @{
    'LAB-WEB01' = 'Web'
    'LAB-WEB02' = 'Web'
    'LAB-SQL01' = 'Database'
}

# --- Build one row per server -------------------------------------------
# ForEach-Object runs the { } once for each name. You'll learn loops properly
# on Day 16; for now, read it as "for each server, make a row".
$servers | ForEach-Object {
    $name = $_
    [PSCustomObject]@{
        Server = $name
        # If the hashtable has this name, use its role; otherwise flag it.
        Role   = if ($roles.ContainsKey($name)) { $roles[$name] } else { 'NOT RECORDED' }
    }
} | Sort-Object Role, Server
```

## Lab

1. Make sure `C:\Lab\servers.txt` exists (see [lab setup](../labs/setup.md)). Add a blank line and a name with a space after it, like `LAB-WEB02 `.
2. Read it with plain `Get-Content` and check `.Count`. Then read it with the cleaned-up version. What changed?
3. Build a `$roles` hashtable for your lab names, but leave one name out on purpose.
4. Run the example script. Does it flag the missing one?
5. Add `LAB-FAKE99` to the server file (if it isn't there). Run the script again.
6. Export the result to `C:\Lab\Reports\server-roles.csv`.

## Check yourself

1. What does `$servers[-1]` return?

    ??? question "Answer"
        The last item in the array.

2. Why keep server names in a file instead of in the script?

    ??? question "Answer"
        Every script can read the same list, it's easy to review, and it changes in one place.

3. How do you check whether a hashtable has a key?

    ??? question "Answer"
        `$table.ContainsKey('name')`.
