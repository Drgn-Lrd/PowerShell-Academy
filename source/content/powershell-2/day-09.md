# Day 9: Regular expressions for admins

**Goal:** pull pieces out of text, first with simple string methods and `-like`, then with regular expressions when the simple tools run out.

**Time:** about 20 minutes reading, 25 minutes lab.

## Read

### Start simple

Most text jobs don't need a regular expression. Try these first, because anyone can read them:

| Job | Simple way |
| --- | --- |
| does it contain this? | `$line.Contains('ERROR')` |
| does it start with this? | `$name.StartsWith('LAB-')` |
| split it into parts | `$line.Split(' ')` |
| swap some text | `$text.Replace('LAB-SQL01', 'LAB-SQL02')` |
| does it fit a simple shape? | `$name -like 'LAB-WEB*'` |

`-like` uses wildcards: `*` for any run of characters, `?` for exactly one. It ignores case. The string methods (`.Contains()` and the rest) **don't** ignore case: `'ERROR'.Contains('error')` is `False`.

### When you need more: -match

A **regular expression** (regex) describes the shape of text. `-match` tests a string against one and, if it fits, fills in the automatic variable `$Matches`:

```powershell
$line = '2026-12-18 08:12:44 ERROR Request from 192.0.2.34 /api/orders 500 Error code E1043'
$line -match 'E\d{4}'        # True
$Matches[0]                   # E1043
```

The few pieces you'll use most:

| Piece | Means | Example match |
| --- | --- | --- |
| `\d` | one digit | `5` |
| `\w` | one letter, digit or underscore | `a` |
| `\s` | one space or tab | ` ` |
| `.` | any one character | `x` |
| `+` | one or more of the thing before | `\d+` matches `500` |
| `*` | zero or more | |
| `{4}` / `{1,3}` | exactly 4 / between 1 and 3 | `\d{4}` matches `1043` |
| `^` / `$` | start / end of the text | `^LAB-` |
| `[ ]` | any one of these characters | `[A-F0-9]` |
| `\.` | a real dot (a plain `.` means any character) | |
| `( )` | a group you can pull out | |

### Capture groups

Brackets around part of a pattern **capture** that part. `$Matches[1]` is the first group, `$Matches[2]` the second:

```powershell
$line -match 'from (\d{1,3}(\.\d{1,3}){3})'
$Matches[1]                   # 192.0.2.34
```

Give groups names and the script reads itself. `(?<name>...)` makes a named group:

```powershell
$line -match 'from (?<ip>\S+) .* code (?<code>E\d{4})'
$Matches.ip                   # 192.0.2.34
$Matches.code                 # E1043
```

### -replace with groups

`-replace` takes a regex too, and `$1` (or `${name}`) in the replacement puts a captured group back. Use **single quotes** round the replacement, or PowerShell treats `$1` as a variable:

```powershell
'LAB-WEB01' -replace '^LAB-(\w+)$', 'TEST-$1'          # TEST-WEB01
'2026-12-18' -replace '(\d{4})-(\d\d)-(\d\d)', '$2/$3/$1'   # 12/18/2026
```

### Every match, not just the first

`-match` stops at the first match. For all of them, use `Select-String -AllMatches` or `[regex]::Matches()`:

```powershell
$text = Get-Content -Path C:\Lab\WebLogs\app-1218.log -Raw
[regex]::Matches($text, '\d{1,3}(\.\d{1,3}){3}') | ForEach-Object Value | Sort-Object -Unique
```

### Reading a regex you didn't write

Read it left to right, one piece at a time, and say each piece out loud:

`^LAB-(WEB|SQL)\d{2}$` is "start of the text, `LAB-`, then `WEB` or `SQL` (captured), then exactly two digits, then the end". So it matches `LAB-WEB01` but not `LAB-WEB1` or `XLAB-SQL01`.

!!! warning "Security"
    A pattern that's too loose matches things you didn't mean. `'LAB-SQL01' -replace 'SQL0', 'SQL1'` is fine, but `-replace '\d', '2'` changes every digit in the file. Before a `-replace` changes real files, run the `-match` or `Select-String` on its own and look at every line it hits.

!!! tip "Same command, different spelling"
    `-match` and `-replace` ignore case, like `-imatch`. `-cmatch` and `-creplace` are the case-sensitive versions. `-notmatch` is "doesn't fit". `sls` is `Select-String`.

## Try it

```powershell
$line = '2026-12-18 08:12:44 ERROR Request from 192.0.2.34 /api/orders 500 Error code E1043'
$line.Contains('ERROR')
$line.Contains('error')
$line -like '*ERROR*'
$line.Split(' ')[2]
```

```powershell
$line = '2026-12-18 08:12:44 ERROR Request from 192.0.2.34 /api/orders 500 Error code E1043'
$line -match 'E\d{4}'
$Matches[0]
$line -match 'from (?<ip>\S+) .* code (?<code>E\d{4})'
$Matches.ip
$Matches.code
```

```powershell
'LAB-WEB01' -replace '^LAB-(\w+)$', 'TEST-$1'
'2026-12-18' -replace '(\d{4})-(\d\d)-(\d\d)', '$2/$3/$1'
```

```powershell
Select-String -Path C:\Lab\WebLogs\*.log -Pattern 'E\d{4}' -AllMatches |
    ForEach-Object { $_.Matches.Value } | Group-Object | Select-Object -Property Name, Count
```

```powershell
'LAB-WEB01', 'LAB-WEB1', 'LAB-SQL01', 'XLAB-SQL01' | Where-Object { $_ -match '^LAB-(WEB|SQL)\d{2}$' }
```

## Example script

```powershell
<#
    Day 9 example: pull every IP address and error code out of a folder of logs.

    Reports one row per error line with the file, time, IP address (if any)
    and error code, then a count of each error code.
#>
param(
    [string]$Folder = 'C:\Lab\WebLogs'
)

# One pattern per piece, with names, so each one is easy to read and test.
$timePattern = '^(?<time>\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)'
$ipPattern   = '(?<ip>\b\d{1,3}(\.\d{1,3}){3}\b)'
$codePattern = 'code (?<code>E\d{4})'

$rows = foreach ($hit in Select-String -Path "$Folder\*.log" -Pattern 'ERROR') {
    $line = $hit.Line
    $time = if ($line -match $timePattern) { $Matches.time } else { '' }
    $ip   = if ($line -match $ipPattern)   { $Matches.ip }   else { '' }
    $code = if ($line -match $codePattern) { $Matches.code } else { '(none)' }

    [pscustomobject]@{
        File = $hit.Filename
        Time = $time
        IP   = $ip
        Code = $code
    }
}

$rows | Format-Table -AutoSize

'Errors by code:'
$rows | Group-Object -Property Code | Sort-Object -Property Count -Descending |
    Select-Object -Property Count, Name
```

!!! note "More than one way"
    Pulling the error code out of a line, three ways:

    - **`.Split()`**: `$line.Split(' ')[-1]` works while the code is always the last word. Simple, but it breaks the day someone adds a word at the end.
    - **`-match` with a named group**: `$line -match 'code (?<code>E\d{4})'` finds it wherever it is.
    - **`ConvertFrom-String` or a CSV**: if the log has fixed columns, reading it as data can beat a pattern (and if you write the log yourself, Day 7, make it easy to read back).

!!! info "Automate it"
    A pattern you've tested belongs in a variable with a clear name, like `$ipPattern`, defined once at the top. Then the next person can test it on its own, and fixing it fixes it everywhere.

## Lab

1. Run the first **Try it** block. Why is `$line.Contains('error')` False when `-like '*error*'` would be True?
2. Use `-match` with a named group to pull the time (`08:12:44`) out of the sample line.
3. Use `-replace` to turn `LAB-SQL01` into `LAB-SQL02`, then turn every `LAB-xxx01` in `'LAB-WEB01 LAB-SQL01'` into `LAB-xxx02` with one pattern.
4. Run the example script (`C:\Lab\Scripts\day-09-Get-LogFinding.ps1`). Which error code shows up most, and from which IP addresses?
5. List every unique IP address in both logs with `[regex]::Matches()`. How many are there?
6. Write a pattern that matches a 40-character certificate thumbprint (only 0 to 9 and A to F) and test it on `web1.config`.

## Check yourself

1. What's the difference between `-like` and `-match`?

    ??? question "Answer"
        `-like` uses simple wildcards (`*` and `?`). `-match` uses a regular expression and fills `$Matches` with what it found.

2. Why must the replacement in `-replace '(\w+)', 'TEST-$1'` be in single quotes?

    ??? question "Answer"
        In double quotes PowerShell treats `$1` as a variable and replaces it (usually with nothing) before `-replace` sees it.

3. What does `\.` mean in a pattern, and why not just `.`?

    ??? question "Answer"
        `\.` is a real dot. A plain `.` means any single character, so it would also match letters and digits.

4. How do you get every match in a string, not just the first?

    ??? question "Answer"
        Use `[regex]::Matches()` or `Select-String -AllMatches`. `-match` stops at the first one.
