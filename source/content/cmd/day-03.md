# Day 3: Files and folders

**Goal:** create, copy, move, rename and delete files and folders safely, and use `robocopy` for real copy jobs, previewing first and reading its log and exit code.

**Time:** about 20 minutes reading, 25 minutes lab.

## Read

### The everyday commands

```bat
mkdir C:\Lab\Backup\Configs
copy C:\Lab\Source\web.config C:\Lab\Backup\Configs\
copy C:\Lab\Source\*.config C:\Lab\Backup\Configs\
move C:\Lab\Reports\old-report.csv C:\Lab\Archive\
ren C:\Lab\Archive\old-report.csv report-2026-11.csv
del C:\Lab\Temp\*.tmp
rd /s C:\Lab\Temp\Old
```

| Command | What it does | Watch out for |
| --- | --- | --- |
| `mkdir` (or `md`) | Makes a folder, and any missing parent folders | Nothing much |
| `copy` | Copies files (not folders) | Asks before overwriting when you type it, but not inside a batch file; `/y` stops asking |
| `move` | Moves files or renames a folder | Also asks before overwriting |
| `ren` | Renames in place; the new name has no path | `ren a.txt C:\b.txt` fails |
| `del` | Deletes files | No Recycle Bin. Gone is gone |
| `rd` (or `rmdir`) | Removes a folder; `/s` removes everything in it | `/s /q` deletes a whole tree without asking |
| `attrib` | Shows or changes read-only, hidden and system flags | `attrib -r file` clears read-only |

!!! warning "Security"
    `del` and `rd /s` don't use the Recycle Bin. Run the same path with `dir` first, read what it lists, and only then delete. Never combine `rd /s /q` with a variable or a path you haven't checked: one empty variable can turn `rd /s /q %FOLDER%\Old` into `rd /s /q \Old`.

### Why copy isn't enough: robocopy

`copy` and the older `xcopy` are fine for a few files. For real jobs, a folder tree, a backup, moving data between servers, use **robocopy** ("robust file copy"). It's been part of Windows for a long time, and it:

- copies whole trees, only the files that changed, and keeps going after errors;
- retries files that are in use, and can write a log of everything it did;
- can copy NTFS permissions, owners and timestamps;
- tells you with an **exit code** what happened.

The shape is always source, destination, then which files (optional) and switches:

```bat
robocopy C:\Lab\Source C:\Lab\Backup\Source /E
robocopy C:\Lab\Source \\LAB-FS01\Backup\Source *.config /E /R:2 /W:5 /LOG:C:\Lab\Logs\robocopy.log
```

| Switch | What it does |
| --- | --- |
| `/E` | Include subfolders, even empty ones |
| `/MIR` | Mirror: like `/E`, **and delete** files in the destination that aren't in the source |
| `/L` | List only: show what would happen, change nothing |
| `/R:n /W:n` | Retry n times, waiting n seconds (the defaults are a million retries, 30 seconds apart) |
| `/LOG:file`, `/LOG+:file` | Write a log (replace or append) |
| `/TEE` | Show on screen as well as in the log |
| `/COPY:DAT`, `/COPYALL` | What to copy: data, attributes, timestamps; or everything including permissions and owner |
| `/XF`, `/XD` | Leave out files or folders by name or wildcard |
| `/NP` | No percentage progress (keeps logs readable) |

!!! warning "Security"
    `/MIR` deletes. If you swap the source and destination by mistake, it mirrors an empty folder over your data. Always run a mirror with `/L` first, read the "Extras" it would delete, then run it for real.

### Reading robocopy's exit code

Most programs use 0 for success. Robocopy uses a set of flags, so anything **below 8** means it worked:

| Code | Meaning |
| --- | --- |
| 0 | Nothing to copy: everything was already the same |
| 1 | Files were copied |
| 2 | Extra files are in the destination (nothing failed) |
| 3 | Copied, and extras exist (1 + 2) |
| 8 or more | Some files or folders couldn't be copied: read the log |

Right after robocopy runs, `echo %ERRORLEVEL%` shows the code. Batch files and scheduled tasks need to know this, or they report every successful copy as a failure (Day 8).

!!! note "More than one way"
    `xcopy C:\Lab\Source C:\Lab\Backup\Source /E /I` also copies a tree, and you'll see it in old batch files. It doesn't retry, log, mirror or copy permissions, so new jobs should use robocopy.

!!! tip "Coming from PowerShell"
    `Copy-Item -Recurse` is PowerShell's copy; robocopy is still the usual choice for large or remote copies, even in PowerShell scripts, because of its retries, logs and restartable mode (`/Z`).

## Try it

These work in a scratch folder and only touch files they create. `/L` means the robocopy line changes nothing.

```bat
mkdir %TEMP%\cmdlab\src\sub
echo one > %TEMP%\cmdlab\src\a.txt
echo two > %TEMP%\cmdlab\src\sub\b.txt
robocopy %TEMP%\cmdlab\src %TEMP%\cmdlab\dst /E /L
robocopy %TEMP%\cmdlab\src %TEMP%\cmdlab\dst /E
echo %ERRORLEVEL%
robocopy %TEMP%\cmdlab\src %TEMP%\cmdlab\dst /E
echo %ERRORLEVEL%
```

The first real run copies two files and returns 1. The second finds nothing new and returns 0.

## Example

A backup of a configuration folder to a file share, with a dated log and a clear result. The `%DATE%` format depends on the machine's regional settings, so this builds a sortable date from the parts (Day 8 explains `%VAR:~start,length%`; this version assumes the US format `Thu 12/24/2026`).

```bat
rem Back up C:\Lab\Source to the lab file share, with a log per day.
rem Builds yyyy-mm-dd from %DATE% (US format: Thu 12/24/2026).
set STAMP=%DATE:~10,4%-%DATE:~4,2%-%DATE:~7,2%
robocopy C:\Lab\Source \\LAB-FS01\Backup\Source /E /R:2 /W:5 /NP /LOG:C:\Lab\Logs\backup-%STAMP%.log
if %ERRORLEVEL% GEQ 8 (echo Backup FAILED, see C:\Lab\Logs\backup-%STAMP%.log) else (echo Backup OK)
```

## Lab

Use a lab machine and lab folders only.

1. Make `C:\Lab\Practice` with two subfolders and a few small text files (`echo text > file.txt` makes one).
2. Copy one file with `copy`, rename the copy with `ren`, and move it to the other subfolder.
3. Back up `C:\Lab\Practice` to `C:\Lab\PracticeBackup` with robocopy, writing a log. Check the exit code.
4. Delete one file from `C:\Lab\Practice`. Now preview a mirror with `/MIR /L`. What does the log say it would delete, and where?
5. Run the mirror for real and confirm the backup matches the source. Then explain in one sentence why `/L` came first.
6. Clean up with `rd /s C:\Lab\PracticeBackup`, after checking the path with `dir`.

## Check yourself

1. What's the difference between `/E` and `/MIR` in robocopy?

    ??? question "Answer"
        Both copy subfolders. `/MIR` also deletes files and folders in the destination that aren't in the source.

2. Robocopy returned 3. Did it work?

    ??? question "Answer"
        Yes. Anything below 8 is success; 3 means files were copied and extra files exist in the destination.

3. Why should `/R` and `/W` almost always be set?

    ??? question "Answer"
        The defaults retry a locked file a million times, 30 seconds apart, so one file in use can stall a job for days.

4. Where does a file go when you `del` it in Command Prompt?

    ??? question "Answer"
        Nowhere: it's deleted, not moved to the Recycle Bin. That's why you check with `dir` first.
