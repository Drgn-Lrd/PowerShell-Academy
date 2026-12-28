# Day 10: Errors and exceptions

**Goal:** read a traceback, catch the errors you expect with `try` and `except`, let the ones you don't expect stop the script, and leave an exit code that says whether the run worked.

**Time:** about 20 minutes reading, 30 minutes lab.

## Read

### Reading a traceback

When something goes wrong, Python stops and prints a **traceback**:

```text
Traceback (most recent call last):
  File "C:\Lab\Python\archive_old.py", line 24, in <module>
    shutil.move(p, target)
  File "C:\...\shutil.py", line 872, in move
    os.rename(src, real_dst)
PermissionError: [WinError 32] The process cannot access the file because it is being used by another process: 'C:\\Lab\\Logs\\app.log'
```

Read it **from the bottom up**:

1. The last line is the error: its **type** (`PermissionError`) and the message.
2. Above it, the lines of code it passed through, newest last. The last one in **your** file (here, line 24, `shutil.move`) is usually where to look.

### try and except

```python
try:
    shutil.move(p, target)
except PermissionError as e:
    print(f"Skipped {p}: {e}")
```

If anything in the `try` block raises a `PermissionError`, Python jumps to the `except` block instead of stopping, and the script carries on after it. `as e` gives you the error to print or log.

### Catch what you expect, and only that

```python
try:
    size = int(text)
except ValueError:
    print(f"Not a number: {text!r}")
```

Name the exception you expect. A bare `except:` (or `except Exception:` around everything) also swallows typos, bugs and Ctrl+C, so the script "works" while doing the wrong thing. If you can't say what you're catching and why, don't catch it.

Common ones:

| Exception | Usually means |
| --- | --- |
| `FileNotFoundError` | the path doesn't exist |
| `PermissionError` | access denied, or the file is open somewhere else |
| `ValueError` | the right type but a bad value: `int("12a")` |
| `KeyError`, `IndexError` | a missing dictionary key, a list position past the end |
| `TypeError` | the wrong type: `"5" + 3` |
| `OSError` | any file or system error, like a full disk or a network path that's gone (`FileNotFoundError` and `PermissionError` are kinds of `OSError`) |

### else and finally

```python
try:
    f = open(path, encoding="utf-8")
except FileNotFoundError:
    print("No log yet.")
else:
    with f:
        print(f.readline())    # runs only if the try block worked
finally:
    print("Checked", path)     # runs whatever happened
```

`else` keeps the "it worked" code out of the `try`, so you don't accidentally catch errors from it. `finally` is for clean-up that must always happen.

### Raising your own

```python
def percent_free(size_gb, free_gb):
    if size_gb <= 0:
        raise ValueError(f"size_gb must be more than 0, not {size_gb}")
    return free_gb / size_gb * 100
```

`raise` stops with a clear message instead of a confusing one later.

### Exit codes

```python
import sys

sys.exit(0)                 # success
sys.exit(1)                 # failure (any number from 1 to 255)
sys.exit("Can't find the config file.")   # prints the message and exits with code 1
```

An unhandled exception exits with code 1 too. Task Scheduler shows the exit code as the Last Run Result, and PowerShell has it in `$LASTEXITCODE`, so "0 means everything worked" lets other tools trust your script.

!!! tip "Coming from PowerShell"
    Python's `try`/`except`/`finally` is PowerShell's `try`/`catch`/`finally`. One difference helps a lot: in Python every error is "terminating", so there's no `-ErrorAction Stop` to forget.

!!! note "More than one way"
    To avoid a missing-file error you can check first (`if path.exists():`) or try it and catch `FileNotFoundError`. Checking first reads naturally for a simple case; catching is more reliable when another process might delete the file between your check and your open.

!!! warning "Security"
    Don't hide failures. A script that catches every error and exits with 0 tells Task Scheduler and your monitoring that all is well when it isn't. Log what failed, carry on only when it's safe to, and exit non-zero when anything did.

## Try it

```pycon
>>> int("42")
42
>>> int("4x2")
Traceback (most recent call last):
  ...
ValueError: invalid literal for int() with base 10: '4x2'
>>> try:
...     int("4x2")
... except ValueError as e:
...     print("Bad number:", e)
...
Bad number: invalid literal for int() with base 10: '4x2'
```

## Example

Day 9's archive script, made robust: it carries on past a file it can't move, logs what failed, and exits with code 1 if anything did.

```python
# archive_old.py (Day 10) - move old files to Archive, skipping and logging any that fail.
# Preview:  py archive_old.py          Do it:  py archive_old.py --apply
import shutil
import sys
import time
from pathlib import Path

FOLDER = Path(r"C:\Lab\Logs")
DAYS = 30


def old_files(folder, days, archive):
    """Return the files under folder older than days, leaving out the archive itself."""
    cutoff = time.time() - days * 86400
    return [p for p in folder.rglob("*")
            if p.is_file() and archive not in p.parents and p.stat().st_mtime < cutoff]


def main():
    if not FOLDER.is_dir():
        sys.exit(f"Folder not found: {FOLDER}")
    archive = FOLDER / "Archive"
    apply = "--apply" in sys.argv
    failed = []

    files = old_files(FOLDER, DAYS, archive)
    print(f"{len(files)} file(s) older than {DAYS} days under {FOLDER}")
    for p in files:
        target = archive / p.relative_to(FOLDER)
        if not apply:
            print(f"Would move {p}")
            continue
        try:
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(p, target)
        except OSError as e:            # PermissionError is a kind of OSError
            failed.append(p)
            print(f"FAILED     {p}: {e}")
        else:
            print(f"Moved      {p}")

    if failed:
        with open(archive / "failed.log", "a", encoding="utf-8") as log:
            for p in failed:
                log.write(f"{time.strftime('%Y-%m-%d %H:%M:%S')} {p}\n")
        print(f"{len(failed)} file(s) couldn't be moved. See {archive / 'failed.log'}")
        sys.exit(1)


if __name__ == "__main__":
    main()
```

## Lab

1. Run `int("4x2")` in the REPL and read the traceback from the bottom up. What's the type and the message?
2. In the REPL, open a file that doesn't exist, and catch the error with the right exception type.
3. Save the Example over your Day 9 script, and make two old files (Day 9, step 1). Lock one of them so nothing else can use it: in PowerShell, run `$f = [System.IO.File]::Open('C:\Lab\Logs\old1.log', 'Open', 'Read', 'None')` and leave that window open. Run the script with `--apply`. What happens to that file, and to the other one? Run `$f.Close()` afterwards.
4. Check the exit code after each run: `$LASTEXITCODE` in PowerShell, or `echo %ERRORLEVEL%` in Command Prompt.
5. Change `except OSError` to a bare `except:` and make a typo in the `mkdir` line. What happens now, and why is that worse?
6. Make `old_files` raise a `ValueError` when `days` is less than 1, and test it.

## Check yourself

1. Which line of a traceback do you read first?

    ??? question "Answer"
        The last one: the exception type and message. Then the lines above it, looking for the last one in your own file.

2. Why is a bare `except:` a bad idea?

    ??? question "Answer"
        It catches everything, including bugs, typos and Ctrl+C, so the script hides problems instead of stopping on them.

3. When does an `else` block after `try` run?

    ??? question "Answer"
        Only when the `try` block finished without an exception.

4. What exit code should a script leave when something failed, and why?

    ??? question "Answer"
        A non-zero one, like 1, so Task Scheduler, PowerShell and monitoring can tell it failed.
