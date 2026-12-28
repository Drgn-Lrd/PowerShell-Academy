# Day 12: Scripts with arguments

**Goal:** give a script proper command-line arguments with `argparse`: switches, required and optional values, defaults, checks and help text, and exit codes another program can read.

**Time:** about 20 minutes reading, 25 minutes lab.

## Read

### Why arguments

Day 10's `archive_old.py` has its folder and its 30 days written into the script. To use it on another folder you'd have to edit it, which means a different copy on every server. Arguments let one script do the job everywhere:

```text
py archive_old.py --path D:\Logs\IIS --days 14 --apply
```

### sys.argv: the raw list

Everything typed after the script's name arrives in `sys.argv`, a list of strings:

```python
import sys
print(sys.argv)     # ['archive_old.py', '--path', 'D:\\Logs\\IIS', '--days', '14', '--apply']
```

Day 10 checked `"--apply" in sys.argv`, which is fine for one switch. For anything more, you'd be writing your own parser, checking types and writing help. `argparse` does all of that.

### argparse

```python
import argparse

parser = argparse.ArgumentParser(description="Move old log files into an Archive folder.")
parser.add_argument("--path", required=True, help="the folder to clean up")
parser.add_argument("--days", type=int, default=30, help="move files older than this (default: 30)")
parser.add_argument("--apply", action="store_true", help="really move the files (without it, only preview)")
args = parser.parse_args()

print(args.path, args.days, args.apply)
```

- `--path` is **required**: leave it out and the script stops with a usage message.
- `type=int` converts the text to a number, and refuses `--days ten` with a clear error.
- `default=30` is used when the argument isn't given.
- `action="store_true"` makes a **switch**: `args.apply` is `True` if it was typed, `False` if not.
- A dash in a name becomes an underscore: `--dry-run` is `args.dry_run`.

### Help for free

```text
> py archive_old.py --help
usage: archive_old.py [-h] --path PATH [--days DAYS] [--apply]

Move old log files into an Archive folder.

options:
  -h, --help   show this help message and exit
  --path PATH  the folder to clean up
  --days DAYS  move files older than this (default: 30)
  --apply      really move the files (without it, only preview)
```

The `help=` text you write is what the next person reads, so say what each argument does and what its default is.

### Positional arguments, short names and choices

```python
parser.add_argument("servers_file", help="a text file with one server per line")   # no dashes: positional
parser.add_argument("-v", "--verbose", action="store_true")                          # -v or --verbose
parser.add_argument("--level", choices=["OK", "Warning", "Critical"], default="Warning")
```

Positional arguments are given in order without a name; use them for the one or two things every run needs. `choices` refuses anything not in the list.

### Checking values

`argparse` checks types, but not whether a value makes sense. Check the rest yourself and stop with `parser.error()`, which prints the usage and exits with code 2:

```python
if args.days < 1:
    parser.error("--days must be 1 or more")
```

### Exit codes

Task Scheduler, batch files and PowerShell's `$LASTEXITCODE` all read a script's **exit code**: 0 means success, anything else means something went wrong.

- `sys.exit()` or reaching the end of the script: 0.
- `sys.exit(1)`: 1. `sys.exit("message")`: prints the message to the error stream and gives 1.
- `argparse` errors: 2.
- An unhandled exception: 1, with a traceback.

!!! tip "Coming from PowerShell"
    `argparse` is a script's `param()` block: `required=True` is `[Parameter(Mandatory)]`, `type=int` is `[int]`, `action="store_true"` is a `[switch]`, `choices=` is `[ValidateSet()]`, and `--help` is `Get-Help`. PowerShell lets you shorten parameter names (`-Pa` for `-Path`); `argparse` does too, as long as the short form isn't ambiguous.

!!! note "More than one way"
    A tool that changes things can be safe by default (preview unless `--apply`, as here) or act by default (change things unless `--dry-run`). Safe by default costs one extra switch on the real run and means a typo never deletes anything, so it's the better choice for anything that moves or removes files. For bigger tools, the `click` and `typer` packages build arguments from decorators and type hints.

!!! warning "Security"
    Arguments show up in Task Scheduler's history and in the process list that any user on the machine can see. Never take a password or key as an argument: read it from an environment variable (Day 16) or a protected file instead.

## Try it

Save this as `args_demo.py` and run it with no arguments, with `--help`, with `--days ten`, and with `--path C:\Lab --days 7 --apply`:

```python
import argparse

parser = argparse.ArgumentParser(description="Show how argparse reads arguments.")
parser.add_argument("--path", required=True, help="a folder")
parser.add_argument("--days", type=int, default=30, help="a number of days (default: 30)")
parser.add_argument("--apply", action="store_true", help="a switch")
args = parser.parse_args()
print(args)
```

## Example

Day 10's script with real arguments, checks, and exit codes for each outcome:

```python
# archive_old.py (Day 12) - move old files to Archive, with arguments.
#   py archive_old.py --path C:\Lab\Logs              preview
#   py archive_old.py --path C:\Lab\Logs --days 14 --apply
import argparse
import shutil
import sys
import time
from pathlib import Path


def parse_args(argv=None):
    parser = argparse.ArgumentParser(
        description="Move files older than a number of days into an Archive folder inside the same folder.")
    parser.add_argument("--path", required=True, type=Path, help="the folder to clean up")
    parser.add_argument("--days", type=int, default=30, help="move files older than this many days (default: 30)")
    parser.add_argument("--archive-name", default="Archive", help="the archive folder's name (default: Archive)")
    parser.add_argument("--apply", action="store_true", help="really move the files; without it, only list them")
    args = parser.parse_args(argv)
    if args.days < 1:
        parser.error("--days must be 1 or more")
    if not args.path.is_dir():
        parser.error(f"--path {args.path} is not a folder")
    return args


def old_files(folder, days, archive):
    """Return the files under folder older than days, leaving out the archive itself."""
    cutoff = time.time() - days * 86400
    return [p for p in folder.rglob("*")
            if p.is_file() and archive not in p.parents and p.stat().st_mtime < cutoff]


def main(argv=None):
    args = parse_args(argv)
    archive = args.path / args.archive_name
    failed = []

    files = old_files(args.path, args.days, archive)
    mode = "Moving" if args.apply else "Preview:"
    print(f"{mode} {len(files)} file(s) older than {args.days} days under {args.path}")
    for p in files:
        target = archive / p.relative_to(args.path)
        if not args.apply:
            print(f"  would move {p}")
            continue
        try:
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(p, target)
            print(f"  moved      {p}")
        except OSError as e:
            failed.append(p)
            print(f"  FAILED     {p}: {e}", file=sys.stderr)

    if failed:
        print(f"{len(failed)} file(s) couldn't be moved", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
```

- `type=Path` turns the text straight into a `Path`.
- `main()` returns the exit code and `sys.exit(main())` hands it to Windows. Passing `argv` lets a test (Day 19) call `main(["--path", ...])` without a command line.
- Errors go to `sys.stderr`, so a scheduled task's log can keep them apart from normal output.

## Lab

1. Run the example with `--help`, with no arguments, with `--days 0`, and with a `--path` that doesn't exist. Read each message and check `$LASTEXITCODE` (PowerShell) or `%ERRORLEVEL%` (Command Prompt) after each.
2. Make a test folder with a few old files (Day 9's lab showed how to age them) and run a preview, then `--apply`.
3. Add a `--pattern` argument (default `*`) so the script only moves matching files, like `*.log`. Change `rglob("*")` to use it.
4. Add `-q` / `--quiet` so the script prints only the summary line.
5. Think like Task Scheduler: it runs `py.exe` with your arguments, from `C:\Windows\System32`, with no one watching. Which of this script's paths and outputs would still work? Write down the exact Action you'd set.

## Check yourself

1. What does `action="store_true"` do?

    ??? question "Answer"
        Makes a switch: the value is `True` if it was typed, `False` if not.

2. How do you refuse a value that has the right type but makes no sense?

    ??? question "Answer"
        Check it after `parse_args()` and call `parser.error("message")`, which prints the usage and exits with code 2.

3. What exit code does `sys.exit("Folder not found")` give?

    ??? question "Answer"
        1, after printing the message to the error stream.

4. Why shouldn't a password be passed as an argument?

    ??? question "Answer"
        Arguments appear in the process list and Task Scheduler history, where other people can read them.
