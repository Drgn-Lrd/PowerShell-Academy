# Day 11: Regex for logs and config files

**Goal:** search many log files at once, turn IIS log lines into objects you can group and sort, read multi-line text, and change one value in a config file without touching anything else.

**Time:** about 20 minutes reading, 40 minutes lab.

## Read

### Select-String across many files

`Select-String` is the PowerShell version of searching a folder of files. Three parameters make it much more useful on logs:

| Parameter | Does |
| --- | --- |
| `-Path C:\Logs\*.log` | searches every matching file, and each result says which file and line |
| `-AllMatches` | finds every match on a line, not only the first, in `.Matches` |
| `-Context 2, 1` | includes 2 lines before and 1 after each match, in `.Context` |

Each result is a `MatchInfo` object with `.Filename`, `.LineNumber`, `.Line` and `.Matches`, so you can keep working with it in the pipeline:

```powershell
Select-String -Path C:\Lab\WebLogs\iis\*.log -Pattern ' 500 \d+ \d+ \d+$' |
    Group-Object -Property Filename -NoElement
```

`-Context` is how you see what led up to an error, which matters more than the error line itself:

```powershell
Select-String -Path C:\Lab\WebLogs\app-1218.log -Pattern 'E3007' -Context 2, 0
```

### IIS logs as objects

IIS writes W3C log files. The line starting `#Fields:` names the columns, and every other line that doesn't start with `#` is one request with the values separated by spaces:

```{.powershell .no-try}
#Fields: date time s-ip cs-method cs-uri-stem cs-uri-query s-port cs-username c-ip cs(User-Agent) cs(Referer) sc-status sc-substatus sc-win32-status time-taken
2026-12-17 08:12:59 10.10.20.21 GET /api/orders - 8080 - 10.10.30.102 Mozilla/5.0+(Windows+NT+10.0) - 200 0 0 148
```

A regex with named captures turns each line into an object. Matching the column *shapes* (a date, an IP, a three-digit status) means a malformed line simply doesn't match, instead of quietly giving wrong values:

```powershell
$pattern = '^(?<date>\S+) (?<time>\S+) (?<server>[\d.]+) (?<method>[A-Z]+) (?<url>\S+) \S+ \d+ \S+ (?<client>[\d.]+) \S+ \S+ (?<status>\d{3}) \d+ \d+ (?<ms>\d+)$'
Get-Content -Path C:\Lab\WebLogs\iis\LAB-WEB01_u_ex*.log | ForEach-Object {
    if ($_ -match $pattern) {
        [pscustomobject]@{ Url = $Matches.url; Status = [int]$Matches.status; Ms = [int]$Matches.ms }
    }
} | Where-Object Status -ge 500 | Group-Object -Property Url -NoElement | Sort-Object -Property Count -Descending
```

Once they're objects, everything from Month 1 works: `Where-Object`, `Group-Object`, `Measure-Object`, `Export-Csv`.

### Multi-line text

`Get-Content` normally gives one string per line, so a pattern can't span lines. Two changes let it:

1. Read the file as one string with `Get-Content -Raw`.
2. Tell the regex how to treat line breaks:
    - **`(?s)`** (Singleline): `.` also matches a line break, so `<appSettings>(.*?)</appSettings>` can span lines.
    - **`(?m)`** (Multiline): `^` and `$` match at the start and end of *each line*.

```powershell
$text = Get-Content -Path C:\Lab\Config\web1.config -Raw
if ($text -match '(?s)<appSettings>(?<settings>.*?)</appSettings>') { $Matches.settings }
[regex]::Matches($text, '(?m)^\s*<add key="(?<key>\w+)"') | ForEach-Object { $_.Groups['key'].Value }
```

Event log messages are often several lines too, which is why the Day 6 script used `-split` on a marker rather than reading line by line.

### Changing one value safely

To change `LogLevel` in a config file, `-replace` with capture groups keeps everything around the value exactly as it was: the indentation, the quotes, the other attributes.

```powershell
(Get-Content -Path C:\Lab\Config\web1.config) -replace '(<add key="LogLevel" value=")[^"]*(")', '${1}Info$2'
```

- `(<add key="LogLevel" value=")` captures everything before the value as group 1.
- `[^"]*` is the old value: anything up to the next quote.
- `(")` captures the closing quote as group 2.
- `'${1}Info$2'` puts group 1 back, then the new value, then group 2. Use `${1}` when a digit or letter follows, because `$1Info` would mean a group called `1Info`.

Use **single quotes** around the replacement, or PowerShell will try to expand `$1` as a variable before the regex ever sees it.

For XML files, `[xml]` (Month 2) is often safer still, because it understands the structure. `-replace` wins when you must keep the file byte-for-byte the same apart from the one value, or when the file isn't XML.

!!! warning "Security"
    Before writing a changed config file back, check that exactly one line changed. A pattern that's slightly too loose can change a value in a comment, a second `<add>` element, or a connection string, and the service still starts with the wrong setting. Compare before and after with `Compare-Object` and keep the backup (Month 3, Day 1).

!!! tip "Same command, different spelling"
    You'll see the files given to `Select-String` as `-Path C:\Logs\*.log`, as `Get-ChildItem C:\Logs -Filter *.log | Select-String -Pattern ...`, or with `-LiteralPath` when a file name contains brackets. They search the same files.

## Try it

How many server errors (status 500) are in each IIS log?

```powershell
Select-String -Path C:\Lab\WebLogs\iis\*.log -Pattern ' 500 \d+ \d+ \d+$' |
    Group-Object -Property Filename -NoElement
```

What happened just before the database timeout?

```powershell
Select-String -Path C:\Lab\WebLogs\app-1218.log -Pattern 'E3007' -Context 2, 0
```

Every error code on every line, not just the first:

```powershell
Select-String -Path C:\Lab\WebLogs\*.log -Pattern 'E\d{4}' -AllMatches |
    ForEach-Object { $_.Matches.Value } | Group-Object -NoElement
```

Read a multi-line block out of a config file:

```powershell
$text = Get-Content -Path C:\Lab\Config\web1.config -Raw
if ($text -match '(?s)<appSettings>(?<settings>.*?)</appSettings>') { $Matches.settings }
```

Change one value and check that only one line changed:

```powershell
$before = Get-Content -Path C:\Lab\Config\web1.config
$after = $before -replace '(<add key="LogLevel" value=")[^"]*(")', '${1}Info$2'
Compare-Object -ReferenceObject $before -DifferenceObject $after
```

## Example script

```powershell
<#
.SYNOPSIS
    Reads IIS W3C log files and reports the URLs with the most errors,
    with how many errors, which status codes, and the slowest time.

.DESCRIPTION
    Each request line is matched against a pattern built from the column
    shapes. Lines that don't fit are counted and reported with -Verbose,
    rather than being turned into wrong values.

.EXAMPLE
    .\day-11-Get-IisErrorReport.ps1 -Path C:\Lab\WebLogs\iis -Top 5 -Verbose
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidateScript({ Test-Path -Path $_ -PathType Container })]
    [string]$Path,

    [int]$Top = 10,

    [ValidateRange(400, 599)]
    [int]$MinStatus = 500
)

# date time s-ip cs-method cs-uri-stem cs-uri-query s-port cs-username c-ip cs(User-Agent) cs(Referer) sc-status sc-substatus sc-win32-status time-taken
$pattern = '^(?<date>\S+) (?<time>\S+) (?<server>[\d.]+) (?<method>[A-Z]+) (?<url>\S+) \S+ \d+ \S+ (?<client>[\d.]+) \S+ \S+ (?<status>\d{3}) \d+ \d+ (?<ms>\d+)$'

$bad = 0
$requests = foreach ($file in Get-ChildItem -Path $Path -Filter *.log) {
    foreach ($line in Get-Content -Path $file.FullName) {
        if ($line.StartsWith('#')) { continue }
        if ($line -match $pattern) {
            [pscustomobject]@{
                Log    = $file.Name
                Url    = $Matches.url
                Status = [int]$Matches.status
                Ms     = [int]$Matches.ms
            }
        } else {
            $bad++
        }
    }
}
Write-Verbose "$($requests.Count) requests read, $bad lines didn't match the pattern."

$requests | Where-Object Status -ge $MinStatus | Group-Object -Property Url | ForEach-Object {
    [pscustomobject]@{
        Url      = $_.Name
        Errors   = $_.Count
        Statuses = ($_.Group.Status | Sort-Object -Unique) -join ', '
        Logs     = ($_.Group.Log | Sort-Object -Unique) -join ', '
        SlowMs   = ($_.Group.Ms | Measure-Object -Maximum).Maximum
    }
} | Sort-Object -Property Errors -Descending | Select-Object -First $Top
```

!!! note "More than one way"
    Two genuinely different ways to read IIS logs into objects:

    - **A regex per line**, as here: checks each line's shape, so a broken line is counted, not misread.
    - **Read the `#Fields:` header and use `ConvertFrom-Csv -Delimiter ' ' -Header $fields`** on the other lines: shorter, and adapts if the logged columns change, but a line with an unexpected space shifts every value after it.

    The lab has you write the second one and compare.

!!! info "Automate it"
    Run the report every morning against the logs from each web server, by name, and keep the CSV. A URL that moves up the list over a week is a problem you can fix before anyone calls.

## Lab

1. Run the first **Try it** block. Which log has the most status 500 lines?
2. Run the `-Context` block. What happened two lines before the timeout?
3. Run the example script against `C:\Lab\WebLogs\iis` with `-Verbose`. Which URL has the most errors? How many lines didn't match?
4. Run it again with `-MinStatus 400`. Does anything change?
5. Write the same report using string splitting instead of a regex: read the `#Fields:` line, then `ConvertFrom-Csv -Delimiter ' ' -Header $fields` on the lines that don't start with `#`. Do you get the same top URL? Which version would you rather maintain?
6. Change `LogLevel` to `Info` in `web1.config`, `web2.config` and `web3.config` with `-replace`, checking with `Compare-Object` that exactly one line changes in each before you save it with `Set-Content`. Why do two of the files show no change, and why is that fine?
7. Write a pattern that changes the server name inside the connection string in `web1.config` to `LAB-SQL02`, without touching the `SqlServer` setting.

## Check yourself

1. What does `-AllMatches` change about `Select-String`?

    ??? question "Answer"
        It finds every match on each line, not just the first, and puts them all in `.Matches`.

2. Why match IIS log columns by shape (a three-digit status, an IP) instead of just splitting on spaces?

    ??? question "Answer"
        A line that doesn't fit the shape doesn't match and can be counted. Splitting would silently shift values into the wrong columns.

3. What do `(?s)` and `(?m)` do?

    ??? question "Answer"
        `(?s)` makes `.` match line breaks too. `(?m)` makes `^` and `$` match at the start and end of each line.

4. Why `'${1}Info$2'` and not `"$1Info$2"`?

    ??? question "Answer"
        Single quotes stop PowerShell expanding `$1` and `$2` as variables, and `${1}` stops the regex reading `$1Info` as a group called `1Info`.
