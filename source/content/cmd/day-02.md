# Day 2: Finding your way around

**Goal:** move between folders and drives, list exactly the files you want with `dir`, and find your way back without retyping long paths.

**Time:** about 20 minutes reading, 20 minutes lab.

## Read

### Where you are

The prompt shows the **current folder**: `C:\Lab>` means you're in `C:\Lab`. Commands that take a file name look there first unless you give a full path. `cd` on its own prints the current folder.

### Moving around with cd

```bat
cd C:\Lab\Logs
cd ..
cd \
cd "C:\Program Files"
```

- `cd C:\Lab\Logs` goes to a full path.
- `cd ..` goes up one folder; `cd ..\..` goes up two.
- `cd \` goes to the top of the current drive.
- Quotes are needed when a path has spaces in it.

### Drives

Each drive has its own current folder. Typing a drive letter and a colon switches drive:

```bat
D:
C:
```

Here's the catch: `cd D:\Data` while you're on `C:` changes D:'s current folder but leaves you on C:. Use `cd /d D:\Data` to switch drive and folder in one go.

### Listing files with dir

`dir` lists the current folder: names, sizes and dates, then a count and the free space. Its switches do most of the work:

```bat
dir C:\Lab\Logs
dir *.log
dir /o:-d
dir /s /b *.config
dir /a:h
```

| Switch | What it does |
| --- | --- |
| `/o:n`, `/o:-d`, `/o:s` | Order by name, newest date first, smallest size first (a `-` reverses) |
| `/s` | Include every subfolder |
| `/b` | Bare: just the names, one per line (full paths with `/s`) |
| `/a:h`, `/a:d`, `/a:-d` | Only hidden files, only folders, no folders |
| `/t:c`, `/t:w` | Show the creation date or the last-written date (the default) |
| `/q` | Show the owner of each file |

Switches combine: `dir /s /b /o:-d *.log` lists every log file under the current folder, newest first, as full paths.

### Wildcards

- `*` matches any number of characters: `*.log`, `web*.config`.
- `?` matches exactly one character: `day-0?.md` matches `day-01.md` to `day-09.md`.

!!! warning "Security"
    Wildcards also work with commands that delete (`del *.log`). Run the same pattern with `dir` first and read the list before you delete anything. Day 3 comes back to this.

### Seeing the shape of a folder: tree

```bat
tree C:\Lab
tree C:\Lab /f
```

`tree` draws the folders as a tree; `/f` adds the files. Pipe it to `more` for a big folder.

### Getting back: pushd and popd

`pushd` goes to a folder and remembers where you were. `popd` takes you back. They stack, so you can go several places and come back in order:

```bat
pushd C:\Windows\System32\drivers\etc
type hosts
popd
```

`pushd` also accepts a network path like `\\LAB-FS01\Share` and maps a temporary drive letter for it, which `cd` can't do. `popd` removes the drive again.

!!! tip "Coming from PowerShell"
    `cd` and `dir` are aliases in PowerShell too, but they run `Set-Location` and `Get-ChildItem`, with PowerShell's parameters. `dir /s` in PowerShell is an error; the PowerShell way is `Get-ChildItem -Recurse`.

!!! note "More than one way"
    To find a file by name across a drive, `dir /s /b C:\*hosts*` works anywhere. `where /r C:\ hosts` does the same search with a different tool and only lists matching files.

### History and Tab completion

Type `cd C:\Pro` and press **Tab**: cmd fills in `"C:\Program Files"` with the quotes. Press Tab again for the next match (`Program Files (x86)`, `ProgramData`). **F7** shows the commands you've typed; pick one with the arrows and press Enter. `doskey /history` prints the same list as text.

## Try it

Nothing here changes any files.

```bat
cd /d C:\Windows
dir /a:d /b
dir *.exe /o:-s
pushd System32\drivers\etc
dir
popd
cd
tree C:\Windows\Web /f | more
```

## Example

Find the five newest log files under a folder tree, as full paths. `dir` can't stop after five on its own, so this sends its list to a file and shows the top of it with `more` (Day 4 shows a neater way with `findstr`).

```bat
rem Newest log files first, full paths, under C:\Lab\Logs and every subfolder.
rem /a:-d leaves out folders, /o:-d puts the newest first, /b gives bare paths.
dir C:\Lab\Logs\*.log /s /b /a:-d /o:-d > %TEMP%\newest-logs.txt
more %TEMP%\newest-logs.txt
```

Look closely at the result: with `/s`, `dir` sorts **within each folder**, not across all of them. That's a real limit of `dir`, and one of the reasons PowerShell exists. Day 10 shows the PowerShell one-liner that sorts across every folder.

## Lab

1. Go to `C:\Lab\Logs` (or any folder with logs on your lab machine) and list the files newest first.
2. List every `.config` file under `C:\Windows\Microsoft.NET` as bare full paths. How many are there? (Hint: the last lines of a normal `dir /s` give the count.)
3. Switch to another drive and back with `cd /d`. What happens if you use `cd` without `/d`?
4. Use `pushd` to go to three folders in a row, then `popd` three times. Where do you end up?
5. List only the hidden files in your profile folder (`%USERPROFILE%`).

## Check yourself

1. You're on drive C:. Why does `cd D:\Data` seem to do nothing?

    ??? question "Answer"
        It changes D:'s current folder but doesn't switch drives. Use `cd /d D:\Data`, or type `D:` afterwards.

2. Which `dir` switches list every `.log` file under a folder, as full paths, one per line?

    ??? question "Answer"
        `dir /s /b *.log`.

3. What does `pushd \\LAB-FS01\Share` do that `cd \\LAB-FS01\Share` can't?

    ??? question "Answer"
        `cd` doesn't accept network paths in Command Prompt. `pushd` maps a temporary drive letter to the share and goes there; `popd` removes it again.

4. Why does `dir /s /o:-d` not give you the newest file across all subfolders at the top?

    ??? question "Answer"
        With `/s`, `dir` sorts within each folder separately, not across the whole tree.
