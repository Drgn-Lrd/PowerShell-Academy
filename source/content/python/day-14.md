# Day 14: Logs and regular expressions

**Goal:** find and pull apart text with the `re` module: patterns for dates, IP addresses and status codes, named groups, and parsing IIS log lines into counts.

**Time:** about 25 minutes reading, 30 minutes lab.

## Read

### What a regular expression is

A **regular expression** (regex) is a pattern that describes text. `\d{3}` means "three digits"; `\d+\.\d+\.\d+\.\d+` means "four groups of digits with dots between". The `re` module searches text for a pattern and tells you what matched.

### The pieces you'll use most

| Pattern | Matches |
| --- | --- |
| `\d` | one digit |
| `\w` | one letter, digit or underscore |
| `\s` | one space or tab |
| `.` | any one character |
| `[A-Z]` | one character from the set |
| `+`, `*`, `?` | one or more, zero or more, zero or one of the thing before |
| `{4}`, `{1,3}` | exactly 4, or 1 to 3, of the thing before |
| `^`, `$` | the start and end of the text |
| `\.` | a real dot (a `\` takes away a character's special meaning) |
| `( )` | a group: capture this part |

Always write patterns as **raw strings**, `r"\d+"`, so Python doesn't treat the backslashes itself.

### search, match, fullmatch, findall

```python
import re

line = "2026-12-28 09:14:02 10.10.20.21 GET /orders 500"

m = re.search(r"\d{4}-\d{2}-\d{2}", line)   # first match anywhere
print(m.group())                             # 2026-12-28

re.match(r"\d{4}", line)                     # only at the start of the text
re.fullmatch(r"\d{3}", "500")                # the whole text must match
re.findall(r"\d+\.\d+\.\d+\.\d+", line)      # every match, as a list: ['10.10.20.21']
```

A search that finds nothing returns `None`, so check before you call `.group()`:

```python
m = re.search(r" (\d{3})$", line)
if m:
    print(m.group(1))       # 500: group 1 is the part in brackets
```

### Named groups

Numbered groups get confusing fast. Name them with `(?P<name>...)`:

```python
pattern = re.compile(r"^(?P<date>\S+) (?P<time>\S+) (?P<ip>\S+) (?P<method>[A-Z]+) (?P<page>\S+) (?P<status>\d{3})$")
m = pattern.match(line)
print(m["page"], m["status"])      # /orders 500
print(m.groupdict())               # every named group as a dictionary
```

`re.compile` builds the pattern once, which is faster when you use it on every line of a large file, and gives it a name. `\S+` means "one or more characters that aren't spaces", which is how you take one space-separated field.

### IIS logs

IIS writes W3C log files, one line per request, with spaces between fields. Lines starting with `#` describe the file; the `#Fields:` line names the columns:

```text
#Software: Microsoft Internet Information Services 10.0
#Fields: date time s-ip cs-method cs-uri-stem cs-uri-query s-port cs-username c-ip cs(User-Agent) cs(Referer) sc-status sc-substatus sc-win32-status time-taken
2026-12-28 09:14:02 10.10.20.21 GET /orders - 443 - 198.51.100.7 Mozilla/5.0 - 500 0 0 412
```

A missing value is written as `-`, and spaces inside a value (like a browser's name) become `+`, so splitting on spaces is safe. Sites can be set to log different fields, so a robust script reads the `#Fields:` line instead of assuming column positions.

### When not to use a regex

`line.split()` and `str.startswith()` are clearer and faster when the text is already split into fields. Use a regex when you need to recognize the shape of something: a date, an address, an error code inside a sentence.

!!! tip "Coming from PowerShell"
    `re.search` is `-match`, the match object is `$Matches`, `re.findall` is `Select-String -AllMatches`, and `re.sub` is `-replace`. PowerShell's `-match` ignores case by default; Python's patterns don't, unless you pass `re.IGNORECASE`.

!!! note "More than one way"
    For IIS logs you can split each line on spaces and use the `#Fields:` header (simple and fast, as in the example), match each line with one regex (good when the format is fixed and you want to check every field's shape), or use Microsoft's Log Parser or PowerShell's `Import-Csv -Delimiter ' '` with the header. Pick the simplest that copes with the logs you really have.

!!! warning "Security"
    Logs contain client addresses, user names and sometimes values from the query string, which can include tokens someone pasted into a link. Keep report files somewhere with the same permissions as the logs, and don't paste raw log lines into a ticket or a chat without reading them first.

## Try it

```pycon
>>> import re
>>> re.findall(r"\b\d{1,3}(?:\.\d{1,3}){3}\b", "from 10.10.20.21 to 192.0.2.10, port 443")
['10.10.20.21', '192.0.2.10']
>>> m = re.search(r"(?P<code>[45]\d\d)", "GET /orders returned 503 after 2 s")
>>> m["code"]
'503'
>>> re.sub(r"\d", "#", "LAB-WEB01")
'LAB-WEB##'
```

`(?:...)` groups without capturing, so `findall` returns the whole address.

## Example

Count server errors (status 500 and up) per page and per hour from an IIS log, reading the column names from the `#Fields:` line:

```python
# iiserrors.py - count IIS server errors per page and per hour.
#   py iiserrors.py u_ex261228.log
import re
import sys
from collections import Counter
from pathlib import Path

HOUR = re.compile(r"^(\d{2}):")      # the hour at the start of a time like 09:14:02


def parse(lines):
    """Yield one dictionary per request line, using the #Fields: header for the column names."""
    fields = []
    for line in lines:
        line = line.rstrip("\n")
        if line.startswith("#Fields:"):
            fields = line.split()[1:]
        elif line and not line.startswith("#") and fields:
            values = line.split(" ")
            if len(values) == len(fields):
                yield dict(zip(fields, values))


def main():
    if len(sys.argv) != 2:
        sys.exit("usage: py iiserrors.py <log file>")
    path = Path(sys.argv[1])
    with open(path, encoding="utf-8", errors="replace") as f:
        requests = list(parse(f))

    errors = [r for r in requests if r.get("sc-status", "").isdigit() and int(r["sc-status"]) >= 500]
    by_page = Counter(r["cs-uri-stem"] for r in errors)
    by_hour = Counter(HOUR.match(r["time"]).group(1) for r in errors if HOUR.match(r["time"]))

    print(f"{path.name}: {len(requests)} requests, {len(errors)} server errors")
    print("\nErrors per page:")
    for page, n in by_page.most_common():
        print(f"  {n:>4}  {page}")
    print("\nErrors per hour:")
    for hour in sorted(by_hour):
        print(f"  {hour}:00  {by_hour[hour]:>4}  {'#' * by_hour[hour]}")


if __name__ == "__main__":
    main()
```

- `Counter` (from `collections`) counts things: give it a list and it returns `{item: count}`, with `most_common()` to sort by count.
- `yield` makes `parse` a **generator**: it hands back one request at a time instead of building a whole list, so it copes with large files.
- `errors="replace"` stops a stray byte in a log from crashing the script.

Save this sample as `u_ex261228.log` to try it:

```text
#Software: Microsoft Internet Information Services 10.0
#Fields: date time s-ip cs-method cs-uri-stem cs-uri-query s-port cs-username c-ip cs(User-Agent) cs(Referer) sc-status sc-substatus sc-win32-status time-taken
2026-12-28 08:58:11 10.10.20.21 GET / - 443 - 198.51.100.7 Mozilla/5.0 - 200 0 0 31
2026-12-28 09:02:40 10.10.20.21 GET /orders - 443 - 198.51.100.7 Mozilla/5.0 - 500 0 0 412
2026-12-28 09:14:02 10.10.20.21 POST /orders/new - 443 - 198.51.100.9 Mozilla/5.0 - 500 0 0 380
2026-12-28 09:15:30 10.10.20.21 GET /reports - 443 - 198.51.100.9 Mozilla/5.0 - 200 0 0 95
2026-12-28 09:31:12 10.10.20.21 GET /orders - 443 - 198.51.100.12 Mozilla/5.0 - 503 0 0 15
2026-12-28 10:05:44 10.10.20.21 GET /favicon.ico - 443 - 198.51.100.12 Mozilla/5.0 - 404 0 2 4
2026-12-28 10:22:09 10.10.20.21 GET /orders - 443 - 198.51.100.7 Mozilla/5.0 - 500 0 0 401
2026-12-28 10:40:17 10.10.20.21 GET /reports/daily - 443 - 198.51.100.9 Mozilla/5.0 - 500 19 13 22
```

## Lab

1. Save the sample log and run the example against it. Which page has the most errors, and which hour?
2. Add a count of 404s per page, printed after the server errors.
3. Write a regex that checks a whole value is an IPv4 address with `fullmatch`, and use it to skip lines whose `c-ip` isn't one. Try it on `10.10.20.21`, `999.1.1.1` and `LAB-WEB01`. Does your pattern accept `999.1.1.1`? What would it take to refuse it?
4. Add the average `time-taken` for each page that had errors.
5. If you have a lab IIS server, run the script against a real log from `C:\inetpub\logs\LogFiles\W3SVC1`. Did the `#Fields:` line match the sample's?

## Check yourself

1. Why write patterns as raw strings, `r"..."`?

    ??? question "Answer"
        So Python leaves the backslashes alone and passes them to the regex engine as written.

2. What's the difference between `re.search` and `re.match`?

    ??? question "Answer"
        `search` finds the pattern anywhere in the text; `match` only at the start.

3. What does `(?P<status>\d{3})` do?

    ??? question "Answer"
        Captures three digits in a group named `status`, read with `m["status"]`.

4. Why read the `#Fields:` line instead of fixed column positions?

    ??? question "Answer"
        Sites can be set to log different fields, so the positions can differ from one server to another; the header says which column is which.
