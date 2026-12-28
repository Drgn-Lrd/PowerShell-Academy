# Day 9: Folders and file housekeeping

**Goal:** find files by name, size and age across folders, copy and move them with `shutil`, and build a clean-up script that only previews until you tell it to act.

**Time:** about 20 minutes reading, 30 minutes lab.

## Read

### Finding files: glob and rglob

```python
from pathlib import Path

logs = Path(r"C:\Lab\Logs")
for p in logs.glob("*.log"):          # this folder only
    print(p.name)
for p in logs.rglob("*.log"):         # this folder and every folder below it
    print(p)
for p in logs.iterdir():              # everything directly inside, files and folders
    print(p.name, "folder" if p.is_dir() else "file")
```

`glob` patterns: `*` is any characters, `?` one character, `[0-9]` one digit. `rglob` walks down through subfolders.

### Sizes and ages

```python
import time

info = p.stat()
size_mb = info.st_size / 1024 / 1024
age_days = (time.time() - info.st_mtime) / 86400
```

`st_size` is in bytes, and `st_mtime` is the last modified time, in seconds since 1970 (the same Unix time ACAS uses). `time.time()` is now in the same units, so the difference divided by 86,400 (the seconds in a day) is the age in days. Day 18 shows `datetime` for readable dates.

### os.walk

The older way to walk a folder tree, still everywhere in other people's scripts:

```python
import os

for folder, subfolders, files in os.walk(r"C:\Lab\Logs"):
    for name in files:
        print(os.path.join(folder, name))
```

It gives each folder with the names in it, which is handy when you also want to skip folders (remove them from `subfolders` and `os.walk` won't go in).

### shutil: copy, move, delete

```python
import shutil

shutil.copy2(src, dest)          # copy a file, keeping its dates
shutil.move(src, dest)           # move (or rename) a file or folder
shutil.copytree(src_dir, dest_dir)
shutil.rmtree(folder)            # delete a folder and EVERYTHING in it
p.unlink()                       # delete one file
shutil.disk_usage(r"C:\\")       # total, used and free bytes
```

`shutil.rmtree` and `unlink` don't use the Recycle Bin. Gone is gone.

### Preview first: a dry run

Anything that moves or deletes files should **preview by default**, and act only when asked:

```python
import sys

apply = "--apply" in sys.argv    # True only if you ran:  py cleanup.py --apply
for p in old_files:
    if apply:
        shutil.move(p, archive / p.name)
        print(f"Moved   {p}")
    else:
        print(f"Would move {p}")
```

Run it once, read the list, and only then run it with `--apply`. Day 12 turns `sys.argv` into proper options with `argparse`.

!!! tip "Coming from PowerShell"
    `Get-ChildItem -Recurse -Filter *.log` is `rglob("*.log")`, `LastWriteTime` is `stat().st_mtime`, `Move-Item` is `shutil.move`, and the dry run is PowerShell's `-WhatIf`, built by hand.

!!! note "More than one way"
    To walk a folder tree you can use `Path.rglob` (shortest, gives `Path` objects), `os.walk` (lets you skip folders as you go), or `os.scandir` (fastest on huge trees, because it reads each entry's details as it lists them). Start with `rglob`.

!!! warning "Security"
    A clean-up script is one wrong path away from deleting the wrong folder. Preview by default, refuse obviously wrong input (a root folder, an age of 0 days), move to an archive instead of deleting when you can, and log every file you touched.

## Try it

```pycon
>>> from pathlib import Path
>>> import time
>>> p = Path(".").resolve()
>>> files = [f for f in p.iterdir() if f.is_file()]
>>> len(files) >= 0
True
>>> round((time.time() - p.stat().st_mtime) / 86400) >= 0
True
>>> import shutil; shutil.disk_usage(".").free > 0
True
```

## Example

Save as `archive_old.py`. It finds files older than 30 days under a folder and previews moving them to an `Archive` folder; with `--apply`, it moves them.

```python
# archive_old.py - move files older than DAYS from a folder to its Archive subfolder.
# Preview:  py archive_old.py          Do it:  py archive_old.py --apply
import shutil
import sys
import time
from pathlib import Path

FOLDER = Path(r"C:\Lab\Logs")
DAYS = 30

if DAYS < 1:
    sys.exit("DAYS must be at least 1.")

archive = FOLDER / "Archive"
apply = "--apply" in sys.argv
cutoff = time.time() - DAYS * 86400

old = [p for p in FOLDER.rglob("*")
       if p.is_file() and archive not in p.parents and p.stat().st_mtime < cutoff]

total_mb = sum(p.stat().st_size for p in old) / 1024 / 1024
print(f"{len(old)} file(s) older than {DAYS} days, {total_mb:.1f} MB, under {FOLDER}")

if apply:
    archive.mkdir(exist_ok=True)
for p in old:
    target = archive / p.relative_to(FOLDER)
    if apply:
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(p, target)
        print(f"Moved      {p}")
    else:
        print(f"Would move {p}")

if not apply and old:
    print("Nothing was moved. Run again with --apply to move them.")
```

- `archive not in p.parents` skips files already in the archive, so a second run doesn't move them again.
- `p.relative_to(FOLDER)` keeps each file's subfolder inside the archive, so two `app.log` files from different folders don't collide.

## Lab

1. Make `C:\Lab\Logs` with a few files and a subfolder. To make old files, run this once in PowerShell: `(Get-Item C:\Lab\Logs\old1.log).LastWriteTime = (Get-Date).AddDays(-45)`.
2. Print every file under `C:\Lab\Logs` with its size in KB and its age in days.
3. Run `archive_old.py` without `--apply`. Is the list what you expected?
4. Run it with `--apply`, check the Archive folder, and run it again. Why does the second run find nothing?
5. Change `DAYS` to 0 and run it. What stops it, and why is that check there?
6. Add a log: append each moved file's path and the time to `archive.log` in `C:\Lab\Logs\Archive` (Day 8).

## Check yourself

1. What's the difference between `glob("*.log")` and `rglob("*.log")`?

    ??? question "Answer"
        `glob` looks in that folder only; `rglob` also looks in every folder below it.

2. How do you work out a file's age in days?

    ??? question "Answer"
        `(time.time() - path.stat().st_mtime) / 86400`.

3. What's a dry run, and why should a clean-up script default to one?

    ??? question "Answer"
        A run that only prints what it would do. Defaulting to it means a mistake shows up as a wrong list, not as missing files.

4. Does `shutil.rmtree` use the Recycle Bin?

    ??? question "Answer"
        No. What it deletes is gone.
