# Day 10: Regular expressions, deeper

**Goal:** use named captures, lookarounds, lazy matching and `switch -Regex`, read someone else's regex piece by piece, and decide when a string method is clearer.

**Time:** about 25 minutes reading, 30 minutes lab.

## Read

### Where Month 1 left off

You already know `-match`, `-replace`, `\d`, `\w`, `+`, `*`, `^`, `$` and numbered groups like `(\d+)` with `$Matches[1]`. Today adds the pieces that make a regex readable and precise.

### Named captures

`(?<name>...)` gives a group a name. Instead of remembering that the status code is group 3, you write:

```powershell
$line = '2026-12-18 08:12:44 ERROR Request from 192.0.2.34 /api/orders 500 Error code E1043'
if ($line -match '(?<level>ERROR|WARN) Request from (?<ip>[\d.]+) (?<url>\S+) (?<status>\d{3})') {
    $Matches.level
    $Matches.ip
    $Matches.status
}
```

Names turn a regex into something close to documentation, and make the code after it easy to read: `$Matches.status` explains itself, `$Matches[4]` doesn't.

### Greedy and lazy

`+` and `*` are **greedy**: they match as much as they can, then give back only what they must. Add `?` to make them **lazy**: as little as possible.

```powershell
'<add key="Port" value="443" />' -match 'key="(.+)"'
$Matches[1]
'<add key="Port" value="443" />' -match 'key="(.+?)"'
$Matches[1]
```

The greedy version runs to the *last* quote on the line. The lazy one stops at the first. A more precise pattern is often better still: `key="([^"]+)"` means "anything but a quote", so it can't run past the closing quote at all.

### Lookarounds

A **lookaround** checks what's next to the match without including it:

| Syntax | Means | Example |
| --- | --- | --- |
| `(?=...)` | followed by | `\d+(?= ms)` matches `250` in `250 ms` |
| `(?!...)` | not followed by | `LAB-WEB\d+(?!\.lab)` matches names without the domain |
| `(?<=...)` | preceded by | `(?<=code )E\d+` matches `E1043` in `Error code E1043` |
| `(?<!...)` | not preceded by | `(?<!#)\bpassword\b` skips commented-out lines that start the word with `#` |

They're useful with `-replace`, because only the matched part changes:

```powershell
'Server=LAB-SQL01;Port=1433' -replace '(?<=Server=)[^;]+', 'LAB-SQL02'
```

### switch -Regex

When one line could match several patterns, `switch -Regex` reads better than a chain of `if`/`elseif`, and `$Matches` is set inside each branch:

```powershell
$lines = 'ERROR Disk full on D:', 'WARN Slow response 3400 ms', 'INFO Started'
switch -Regex ($lines) {
    '^ERROR (?<msg>.+)'          { "Error: $($Matches.msg)" }
    '^WARN .+ (?<ms>\d+) ms'     { "Slow: $($Matches.ms) ms" }
    default                      { "Skipped: $_" }
}
```

### The [regex] class

`-match` finds the first match. The `[regex]` class does more:

- `[regex]::Matches($text, $pattern)` returns **every** match, each with `.Value` and `.Groups`.
- `[regex]::new($pattern, 'IgnoreCase, Multiline')` builds a reusable pattern with options. `Multiline` makes `^` and `$` match at each line, not just the start and end of the text.
- `[regex]::Escape($text)` puts `\` before special characters, so a server name or path with dots can be matched literally.

```powershell
$text = Get-Content -Path C:\Lab\WebLogs\app-1218.log -Raw
[regex]::Matches($text, 'E\d{4}') | Group-Object -Property Value -NoElement | Sort-Object -Property Count -Descending
```

### Reading a regex someone else wrote

Take it apart left to right, and write each piece on its own line. This pattern from a monitoring script:

```{.powershell .no-try}
'^(?<host>LAB-[A-Z]+\d{2})\s+(?<svc>\w+)\s+(?!Running)(?<state>\w+)$'
```

| Piece | Means |
| --- | --- |
| `^` | start of the line |
| `(?<host>LAB-[A-Z]+\d{2})` | `LAB-`, letters, two digits, saved as **host** |
| `\s+` | one or more spaces |
| `(?<svc>\w+)` | a word, saved as **svc** |
| `\s+` | spaces |
| `(?!Running)` | as long as the next word isn't `Running` |
| `(?<state>\w+)$` | the last word, saved as **state**, at the end of the line |

So: "lines for a lab server whose service isn't running". Writing it out like that is also the best comment to leave above the regex.

### When not to use a regex

A string method is often clearer for simple jobs: `.StartsWith('ERROR')`, `.Contains('/api/')`, `.Split(' ')`, `.Replace('LabAp', 'LabApp')`. String methods are literal, so dots and brackets mean themselves. Reach for a regex when the text has a pattern, not just a fixed piece.

!!! warning "Security"
    A regex used to validate input (a server name, a path) must be anchored with `^` and `$`. `'LAB-WEB01; Remove-Item C:\' -match 'LAB-WEB\d+'` is `True`, because the pattern only has to match *somewhere*. `'^LAB-WEB\d{2}$'` only accepts the whole value. The same goes for `[ValidatePattern()]`.

!!! tip "Same command, different spelling"
    You'll see regex matching written as `-match`, `[regex]::IsMatch($text, $pattern)`, `Select-String -Pattern`, or `$text -cmatch` for case-sensitive matching. And `-replace` is the same engine as `[regex]::Replace()`.

## Try it

Pull the pieces out of a log line with named captures:

```powershell
$line = Get-Content -Path C:\Lab\WebLogs\app-1218.log | Select-String -Pattern 'ERROR' | Select-Object -First 1
$line.Line -match '^(?<date>\S+) (?<time>\S+) (?<level>\w+) .+ from (?<ip>[\d.]+) (?<url>\S+) (?<status>\d{3}).+code (?<code>E\d+)'
$Matches
```

Greedy versus lazy versus "anything but":

```powershell
$xml = '<add key="Port" value="443" />'
if ($xml -match 'key="(.+)"')     { "greedy:     $($Matches[1])" }
if ($xml -match 'key="(.+?)"')    { "lazy:       $($Matches[1])" }
if ($xml -match 'key="([^"]+)"')  { "not-quote:  $($Matches[1])" }
```

Lookarounds:

```powershell
[regex]::Matches('took 250 ms, then 3400 ms', '\d+(?= ms)') | ForEach-Object Value
'Error code E1043' -match '(?<=code )E\d+'
$Matches[0]
'Server=LAB-SQL01;Port=1433' -replace '(?<=Server=)[^;]+', 'LAB-SQL02'
```

Why anchors matter for validation:

```powershell
'LAB-WEB01; Remove-Item C:\' -match 'LAB-WEB\d+'
'LAB-WEB01; Remove-Item C:\' -match '^LAB-WEB\d{2}$'
'LAB-WEB01' -match '^LAB-WEB\d{2}$'
```

## Example script

```powershell
<#
.SYNOPSIS
    Sorts application log lines into request errors, other errors and
    warnings with switch -Regex, and returns one object for each.

.EXAMPLE
    .\day-10-Read-AppLog.ps1 -Path C:\Lab\WebLogs\app-1218.log -Verbose
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidateScript({ Test-Path -Path $_ -PathType Leaf })]
    [string]$Path
)

$skipped = 0
switch -Regex (Get-Content -Path $Path) {
    # date, time, ERROR Request from <ip> <url> <status> ... code <code>
    '^(?<date>\S+) (?<time>\S+) ERROR Request from (?<ip>[\d.]+) (?<url>\S+) (?<status>\d{3}).*code (?<code>E\d+)' {
        [pscustomobject]@{
            Time   = [datetime]"$($Matches.date) $($Matches.time)"
            Kind   = 'Request error'
            Detail = "$($Matches.url) returned $($Matches.status) ($($Matches.code)) for $($Matches.ip)"
        }
        continue
    }
    # date, time, ERROR <message> Error code <code>
    '^(?<date>\S+) (?<time>\S+) ERROR (?<msg>.+?)\s+Error code (?<code>E\d+)' {
        [pscustomobject]@{
            Time   = [datetime]"$($Matches.date) $($Matches.time)"
            Kind   = 'Error'
            Detail = "$($Matches.msg) ($($Matches.code))"
        }
        continue
    }
    # date, time, WARN <message>
    '^(?<date>\S+) (?<time>\S+) WARN\s+(?<msg>.+)' {
        [pscustomobject]@{
            Time   = [datetime]"$($Matches.date) $($Matches.time)"
            Kind   = 'Warning'
            Detail = $Matches.msg
        }
        continue
    }
    default { $skipped++ }
}
Write-Verbose "$skipped lines matched none of the patterns."
```

!!! note "More than one way"
    Two genuinely different ways to take a log line apart:

    - **A regex with named captures**, as here: one pattern describes the whole line and checks its shape at the same time.
    - **`.Split()` by spaces** and picking fields by position: easy to read when every line has the same columns, but it silently gives wrong answers when a line has an extra space or a missing field.

!!! info "Automate it"
    Once a regex is written and tested, keep it in one function in your module with a comment that breaks it down. Every script that reads that log then uses the same, tested pattern instead of its own slightly different one.

## Lab

1. Run the first **Try it** block. Which named groups came back, and what's in `code`?
2. Run the greedy and lazy block. Explain in one sentence why the greedy result is so long.
3. Write a regex that pulls just the value out of `<add key="Port" value="443" />`, using a lookbehind for `value="`.
4. Run the example script against `C:\Lab\WebLogs\app-1218.log` with `-Verbose`. How many request errors, other errors and warnings, and how many lines were skipped?
5. Rewrite these three with a regex instead of string methods, then decide which version of each is clearer:
    - `$line.StartsWith('ERROR')`
    - `$line.Split(' ')[3]`
    - `$name.Replace('.lab.local', '')`
6. Rewrite these three with string methods instead of a regex, and decide again:
    - `$line -match '^WARN'`
    - `$path -replace '\\$', ''`
    - `$text -match 'LAB-SQL01'`
7. Break down this regex piece by piece in a table, as in **Read**: `'^(?<ip>\d{1,3}(\.\d{1,3}){3})\s+-\s+(?!-)(?<user>\S+)'`.

## Check yourself

1. What's the advantage of `(?<status>\d{3})` over `(\d{3})`?

    ??? question "Answer"
        You read it as `$Matches.status` instead of a number, so the regex and the code that uses it explain themselves, and adding a group earlier doesn't change the numbering.

2. What's the difference between `.+` and `.+?`?

    ??? question "Answer"
        `.+` is greedy and matches as much as it can; `.+?` is lazy and matches as little as it can.

3. What does `(?<=Server=)[^;]+` match in `Server=LAB-SQL01;Port=1433`, and why is it handy with `-replace`?

    ??? question "Answer"
        `LAB-SQL01`. The lookbehind checks for `Server=` without including it, so `-replace` changes only the server name.

4. Why must a validation pattern start with `^` and end with `$`?

    ??? question "Answer"
        Without them the pattern only has to match part of the value, so extra text, including commands, would be accepted.
