# Day 3: Working with text

**Goal:** clean up, split, search and rebuild text with string methods and slicing, and write Windows paths without backslash trouble.

**Time:** about 20 minutes reading, 25 minutes lab.

## Read

Admin work is full of text: log lines, server names, config values, command output. Python's `str` type has methods for almost everything you'll need.

### Methods return a new string

Strings can't be changed in place. Every method returns a **new** string, so keep the result:

```python
name = "  lab-web01  "
clean = name.strip().upper()     # "LAB-WEB01"
```

The ones you'll use most:

| Method | Example | Result |
| --- | --- | --- |
| `strip()`, `lstrip()`, `rstrip()` | `"  a  ".strip()` | `"a"` (also removes newlines) |
| `upper()`, `lower()` | `"Lab-Web01".lower()` | `"lab-web01"` |
| `startswith()`, `endswith()` | `"web.config".endswith(".config")` | `True` |
| `replace(old, new)` | `"LAB-WEB01".replace("WEB", "SQL")` | `"LAB-SQL01"` |
| `split(sep)` | `"a,b,c".split(",")` | `["a", "b", "c"]` |
| `split()` | `"a  b\tc".split()` | `["a", "b", "c"]` (any run of spaces or tabs) |
| `sep.join(list)` | `", ".join(["a", "b"])` | `"a, b"` |
| `find(text)` | `"LAB-WEB01".find("WEB")` | `4` (or `-1` if missing) |
| `count(text)` | `"a-b-c".count("-")` | `2` |
| `in` (an operator) | `"WEB" in "LAB-WEB01"` | `True` |

Methods chain left to right: `line.strip().lower().split()`.

### Indexing and slicing

A string is a sequence of characters, counted from **0**:

```python
name = "LAB-WEB01"
name[0]      # "L"
name[-1]     # "1", the last character
name[0:3]    # "LAB": from 0 up to, not including, 3
name[4:]     # "WEB01": from 4 to the end
name[-2:]    # "01": the last two
len(name)    # 9
```

Slices never fail for being too long: `name[0:100]` is just the whole string.

!!! tip "Coming from PowerShell"
    PowerShell's `.Substring(4)`, `.ToUpper()` and `-split` become slices, `.upper()` and `.split()`. Python's comparisons are case-sensitive: `"web" in "LAB-WEB01"` is `False`. Lower both sides first when case shouldn't matter.

### Backslashes and Windows paths

A backslash starts an **escape sequence** in a normal string: `\n` is a new line, `\t` a tab. That breaks Windows paths:

```python
bad = "C:\new\test.txt"     # \n and \t become a new line and a tab!
good1 = "C:\\new\\test.txt"  # doubled backslashes
good2 = r"C:\new\test.txt"   # a raw string: backslashes are just backslashes
good3 = "C:/new/test.txt"    # Windows also accepts forward slashes
```

Use **raw strings** (`r"..."`) for Windows paths and for regular expressions (Day 14). Day 8 shows `pathlib`, which avoids the problem altogether.

### Multi-line strings

Three quotes make a string that spans lines, useful for report templates and messages:

```python
note = """Patching complete on LAB-WEB01.
Services verified.
No issues."""
```

!!! note "More than one way"
    To check that a name looks like a lab web server: `name.startswith("LAB-WEB")` reads clearly for a fixed prefix; `name[:7] == "LAB-WEB"` does the same with a slice; and a regular expression (Day 14) handles patterns like "LAB-, then WEB or SQL, then two digits". Use the simplest one that's correct.

!!! warning "Security"
    Text that comes from outside, a file, a log, a user, is just data. Don't build commands or file paths from it without checking it first (Days 9 and 13 show how).

## Try it

In the REPL:

```pycon
>>> line = "2026-12-24 08:15:02 LAB-SQL01 WARN Disk D: 9% free"
>>> parts = line.split()
>>> parts
['2026-12-24', '08:15:02', 'LAB-SQL01', 'WARN', 'Disk', 'D:', '9%', 'free']
>>> parts[2]
'LAB-SQL01'
>>> line[:10]
'2026-12-24'
>>> " ".join(parts[4:])
'Disk D: 9% free'
>>> "warn" in line.lower()
True
>>> print(r"C:\new\test.txt")
C:\new\test.txt
```

## Example

Save as `logline.py`. It pulls the parts out of one log line and builds a cleaner report line.

```python
# logline.py - take one log line apart and rebuild it as a report line.
line = "2026-12-24 08:15:02  lab-sql01   WARN  Disk D: 9% free \n"

parts = line.split()            # split() with no argument also drops extra spaces and the newline
date, time = parts[0], parts[1]
server = parts[2].upper()       # make server names consistent
level = parts[3]
message = " ".join(parts[4:])   # the rest of the line, rejoined with single spaces

print(f"{server} | {date} {time[:5]} | {level:<5} | {message}")
# LAB-SQL01 | 2026-12-24 08:15 | WARN  | Disk D: 9% free
```

`date, time = parts[0], parts[1]` assigns two variables at once. You'll see that pattern a lot.

## Lab

1. Change `logline.py` so it also prints the percentage as a number: find the part that ends in `%` and slice the `%` off.
2. Make it print `ERROR` lines in upper case and every other level in lower case.
3. Write a line that turns `"lab-web01, lab-web02 ,LAB-SQL01"` into a list of clean, upper-case names.
4. Print the path `C:\Lab\new\temp.txt` correctly three different ways.
5. Join your list of names back into one line separated by semicolons.

## Check yourself

1. Why doesn't `name.upper()` on its own change `name`?

    ??? question "Answer"
        Strings can't be changed in place. `upper()` returns a new string; assign it: `name = name.upper()`.

2. What do `name[-2:]` and `name[:3]` give for `"LAB-WEB01"`?

    ??? question "Answer"
        `"01"` (the last two characters) and `"LAB"` (the first three).

3. Why is `"C:\new\test.txt"` a bug?

    ??? question "Answer"
        `\n` and `\t` are escape sequences for a new line and a tab. Use a raw string `r"C:\new\test.txt"`, doubled backslashes, or forward slashes.

4. What's the difference between `split(" ")` and `split()`?

    ??? question "Answer"
        `split(" ")` splits on every single space, so runs of spaces give empty strings. `split()` splits on any run of whitespace and drops empty parts, including the trailing newline.
