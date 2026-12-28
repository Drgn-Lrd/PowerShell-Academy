# Day 8: Reading and writing files

**Goal:** read and write text files safely with `with` and an explicit encoding, build paths with `pathlib`, and make a script find its files from any folder.

**Time:** about 20 minutes reading, 25 minutes lab.

## Read

### open() and with

```python
with open(r"C:\Lab\Logs\app.log", encoding="utf-8") as f:
    text = f.read()
```

`with` opens the file and **closes it for you** when the block ends, even if something goes wrong inside. Always use it; a file left open can stay locked on Windows.

The second argument is the **mode**:

| Mode | Means |
| --- | --- |
| `"r"` (the default) | read |
| `"w"` | write, **emptying the file first** (or creating it) |
| `"a"` | append to the end (or create it) |
| `"x"` | create, and fail if it already exists |

### Reading lines

```python
with open(path, encoding="utf-8") as f:
    for line in f:              # one line at a time: fine for huge files
        line = line.rstrip("\n")
        ...

with open(path, encoding="utf-8") as f:
    lines = f.read().splitlines()   # all the lines in a list, without their newlines
```

Looping over the file reads one line at a time, so even a multi-gigabyte log doesn't fill memory.

### Writing

```python
with open(r"C:\Lab\Reports\errors.txt", "w", encoding="utf-8") as out:
    out.write("Error report\n")
    print("LAB-SQL01 disk D: 9% free", file=out)
```

`write()` adds exactly what you give it, so add `"\n"` yourself; `print(..., file=out)` adds the newline for you.

### Encodings

A text file is bytes on disk; the **encoding** says how bytes become letters. Most files today are **UTF-8**. If you leave `encoding=` out, Python on Windows may use the old Windows code page instead, and a file with accents or symbols comes back garbled or fails with a `UnicodeDecodeError`. So always say `encoding="utf-8"`.

- Files written by Windows PowerShell 5.1's `Out-File` are often **UTF-16**: open them with `encoding="utf-16"`.
- A UTF-8 file with a byte order mark at the start reads cleanly with `encoding="utf-8-sig"`.
- For a messy log you only need to search, `errors="replace"` swaps unreadable bytes for `�` instead of stopping.

### pathlib: paths as objects

```python
from pathlib import Path

logs = Path(r"C:\Lab\Logs")
app_log = logs / "app.log"          # / joins path parts, with the right separator
app_log.name                        # 'app.log'
app_log.stem, app_log.suffix        # ('app', '.log')
app_log.parent                      # C:\Lab\Logs
app_log.exists(), app_log.is_file()
app_log.read_text(encoding="utf-8")
(logs / "out.txt").write_text("done\n", encoding="utf-8")
logs.mkdir(parents=True, exist_ok=True)
```

`Path` objects work anywhere a file name does, including `open()`.

### Find files next to the script

A script that opens `"servers.txt"` looks in the **current folder**, which is wherever the terminal was, not where the script is. Build the path from the script's own location instead:

```python
here = Path(__file__).resolve().parent
servers_file = here / "servers.txt"
```

Now it works from Task Scheduler, from another folder, or by double-click.

!!! tip "Coming from PowerShell"
    `Get-Content` is `open()` and a loop, `Set-Content` is mode `"w"`, `Add-Content` is mode `"a"`, `Join-Path` is `/`, and `$PSScriptRoot` is `Path(__file__).resolve().parent`.

!!! note "More than one way"
    For a short file, `Path(...).read_text()` is one line. For a long file, loop over `open()` so it's read a line at a time. For a file you search with patterns, Day 14's regular expressions work on either.

!!! warning "Security"
    Mode `"w"` empties the file the moment it opens, before you write anything. Double-check the path when writing, and never build an output path from text a user or a log gave you without checking it stays inside the folder you meant.

## Try it

```pycon
>>> from pathlib import Path
>>> p = Path(r"C:\Lab\Logs") / "app.log"
>>> p.name, p.stem, p.suffix, p.parent.name
('app.log', 'app', '.log', 'Logs')
>>> "  WARN  disk low\n".rstrip("\n").split()
['WARN', 'disk', 'low']
```

(On Linux or a Mac, `Path` uses `/`; use `PureWindowsPath` there to play with Windows paths.)

## Example

Save as `errorlines.py` next to a log file `app.log`. It writes only the error lines to `app-errors.txt`, next to the script, and works from any folder.

```python
# errorlines.py - copy the ERROR lines from app.log into app-errors.txt, both next to this script.
from pathlib import Path

here = Path(__file__).resolve().parent
source = here / "app.log"
target = here / "app-errors.txt"

kept = 0
total = 0
with open(source, encoding="utf-8", errors="replace") as log, \
     open(target, "w", encoding="utf-8") as out:
    for line in log:
        total += 1
        if " ERROR " in line:
            out.write(line)
            kept += 1

print(f"{kept} error line(s) of {total} written to {target.name}")
```

A sample `app.log` to test with:

```text
2026-12-24 08:00:01 INFO  LAB-WEB01 Service started
2026-12-24 08:05:12 ERROR LAB-WEB01 Database connection timed out
2026-12-24 08:05:40 WARN  LAB-WEB02 Slow response 2400 ms
2026-12-24 08:06:03 ERROR LAB-WEB02 Database connection timed out
2026-12-24 08:10:00 INFO  LAB-WEB01 Health check OK
```

The `\` at the end of the `with` line continues it onto the next, so both files are open in one `with`.

## Lab

1. Save `errorlines.py` and the sample `app.log` in `C:\Lab\Python`, and run it. How many lines were kept?
2. Run it from another folder (`cd C:\` then `py C:\Lab\Python\errorlines.py`). Does it still find the log? Change `here` to `Path(".")` and try again. What breaks?
3. Change the output to **append** instead of overwrite, run it twice, and look at the file.
4. Also count the WARN lines, and print both counts.
5. Save a file from Windows PowerShell 5.1 with `"test" | Out-File C:\Lab\Python\ps.txt` and read it in Python with `encoding="utf-8"`, then `"utf-16"`. What's the difference?
6. Write each error line's server name (the fourth word) into a set, and print the servers that had errors.

## Check yourself

1. Why open files with `with`?

    ??? question "Answer"
        It closes the file automatically when the block ends, even after an error, so files aren't left open or locked.

2. What does mode `"w"` do to a file that already exists?

    ??? question "Answer"
        It empties it as soon as it opens, before anything is written.

3. Why always give `encoding="utf-8"`?

    ??? question "Answer"
        Without it, Python on Windows may use the old Windows code page and misread or fail on characters outside plain English.

4. How does a script find a file that sits next to it, whatever folder it's run from?

    ??? question "Answer"
        `Path(__file__).resolve().parent / "name.txt"`.
