# Session 1: Git: a history for your scripts

**Goal:** put a folder of scripts under version control with Git, record changes as commits with good messages, see what changed and when, and undo a mistake.

**Time:** about 45 minutes, including the exercise.

## Read

### The problem Git solves

Without version control, a script folder ends up looking like this: `report.ps1`, `report-old.ps1`, `report-v2-FINAL.ps1`, `report-v2-FINAL-fixed.ps1`. Nobody knows which one the scheduled task runs, who changed what, or what last Tuesday's version looked like when the report went wrong.

**Git** keeps one copy of each file and a **history** of every change: what changed, who changed it, when, and why. You can see any earlier version, compare two versions line by line, and go back. It's free, runs on your own machine, and is what nearly every software team uses, including the people who build PowerShell.

### Words you'll need

| Word | What it means |
| --- | --- |
| **Repository** (repo) | A folder Git is tracking, plus its history, kept in a hidden `.git` folder inside it |
| **Commit** | A saved snapshot of the files, with a message, an author and a date |
| **Staging** | Choosing which changes go into the next commit (`git add`) |
| **Branch** | A separate line of changes, so you can work on something without disturbing the main version |
| **main** | The usual name of the main branch: the version that's in use |

### First steps

Install Git for Windows through your approved software process. Then, once per machine, tell Git who you are, so every commit is labeled:

```{.powershell .no-try}
git config --global user.name  'Test User'
git config --global user.email 'test.user@lab.local'
```

Start tracking a folder and make the first commit:

```{.powershell .no-try}
Set-Location -Path C:\Lab\TeamScripts
git init                      # make this folder a repository
git status                    # what's changed and not yet committed
git add .                     # stage everything in the folder
git commit -m 'Add the team scripts as they are today'
```

### The everyday loop

Every change follows the same four steps:

1. **Edit** the script as usual, in the ISE or VS Code.
2. **Look** at what you changed: `git status` lists the files, `git diff` shows the lines.
3. **Stage** the changes that belong together: `git add Get-DiskReport.ps1`.
4. **Commit** with a message that says what and why: `git commit -m 'Use Get-CimInstance so the disk report runs in PowerShell 7'`.

A good commit message is a line someone can read in a year and understand. "Fixed it" isn't one. "Skip servers that don't answer, so one offline server doesn't stop the report" is.

### Looking back and undoing

```{.powershell .no-try}
git log --oneline                     # one line per commit, newest first
git log --oneline -- Get-DiskReport.ps1   # only commits that touched one file
git show 3f2a9c1                      # what one commit changed
git diff HEAD~1                       # what changed since the commit before last
git restore Get-DiskReport.ps1        # throw away uncommitted edits to a file
git revert 3f2a9c1                    # a new commit that undoes an old one
```

`git revert` is the safe undo for something already committed: it adds a new commit that reverses the old one, so the history still shows both.

### What stays out

Some files never belong in a repository: logs, reports, exported data, and anything with a secret in it. List them in a file named `.gitignore` in the repository's top folder:

```text
*.log
Reports/
*.pfx
secrets.*
```

**A secret committed once stays in the history,** even if you delete the file in the next commit. Anyone with a copy of the repository can find it. If it happens, treat the secret as known and change it; removing it from history is possible but fiddly, and copies may already exist.

!!! info "Automate it"
    Once scripts live in a repository, "which version is running?" has an answer: deploy from a commit, and record its short ID in the ticket or the log. The commit is the exact text that ran.

!!! warning "Security"
    Never commit passwords, keys, certificates with private keys, or connection strings with credentials. Use `.gitignore` and the secret approaches from the PowerShell 7 course. Check what you're about to commit with `git diff --staged` before every commit, the same way you'd read a change before running it.

## Try it

The lab console doesn't have Git, so the commands above are for your lab machine. One idea underneath Git you can see here: Git identifies every version of every file by a **hash** of its contents. Change one character and the hash changes completely:

```powershell
Get-FileHash -Path C:\Lab\Extras\Get-DiskFree.ps1 -Algorithm SHA256 | Select-Object -Property Hash
Add-Content -Path C:\Lab\Extras\Get-DiskFree.ps1 -Value '# one new comment'
Get-FileHash -Path C:\Lab\Extras\Get-DiskFree.ps1 -Algorithm SHA256 | Select-Object -Property Hash
```

That's how `git status` knows a file changed without you telling it, and why a commit's history can't be quietly edited: change anything and the hashes no longer match.

## Exercise

On your lab VM:

1. Install Git for Windows and set your name and email.
2. Copy a few course scripts into a new folder, `git init` it, and make the first commit.
3. Make three separate changes to one script, each as its own commit with a clear message. Run `git log --oneline` and read the history back.
4. Use `git diff` between the first and last commits. Then `git show` one commit.
5. Make a bad edit and throw it away with `git restore`. Then commit a bad change on purpose and undo it with `git revert`.
6. Add a `.gitignore` that keeps out `*.log`, a `Reports` folder and `*.pfx`. Create a log file and check `git status` ignores it.

## Check yourself

1. What does a commit record?

    ??? question "Answer"
        A snapshot of the staged files, with a message, the author and the date.

2. What do `git status` and `git diff` show?

    ??? question "Answer"
        git status lists which files changed and what's staged; git diff shows the changed lines.

3. Why is "Fixed it" a poor commit message?

    ??? question "Answer"
        It doesn't say what changed or why, so it's no help to anyone reading the history later.

4. You committed a password last week and deleted it in the next commit. Is it gone?

    ??? question "Answer"
        No. It's still in the history. Treat it as known and change the password.

5. What's the safe way to undo a change that's already committed?

    ??? question "Answer"
        git revert, which adds a new commit reversing it, so the history shows both.
