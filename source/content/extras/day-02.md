# Session 2: Sharing with GitHub and pull requests

**Goal:** share a repository through a server like GitHub, work on a branch, and get every change reviewed through a pull request before it reaches the main version.

**Time:** about 45 minutes, including the exercise.

## Read

### From your machine to the team

Session 1's repository lived on your machine. To share it, you put a copy on a **Git server** that the team can reach. GitHub is the best known; others include GitHub Enterprise Server, Azure DevOps and GitLab, which many organizations run on their own network. They all work the same way underneath, because they're all Git.

This course site is an example: its pages live in a GitHub repository, and GitHub Pages turns that repository into the website you're reading.

Work code goes only where your organization allows. A public GitHub repository is visible to the whole internet; most teams use a private repository or an internal server.

### Remote, push, pull, clone

| Command | What it does |
| --- | --- |
| `git remote add origin <url>` | Tell your repository where the shared copy is. `origin` is the usual name for it. |
| `git push -u origin main` | Send your commits to the shared copy. |
| `git pull` | Bring down commits other people pushed. |
| `git clone <url>` | Make your own copy of a shared repository, history and all. |

```{.powershell .no-try}
git clone https://git.lab.local/team/scripts.git C:\Lab\TeamScripts
Set-Location -Path C:\Lab\TeamScripts
git pull            # start every session with the latest
```

### Branches

Nobody commits straight to `main` on a team. You make a **branch**, do the work there, and ask for it to be merged:

```{.powershell .no-try}
git switch -c fix-disk-report         # make a branch and move onto it
# ...edit, add, commit as usual...
git push -u origin fix-disk-report    # share the branch
```

`main` stays exactly as it was until the change is reviewed and merged. Two people can work on two branches at once without getting in each other's way.

### Pull requests

A **pull request** (GitHub's name; GitLab calls it a merge request) asks "please merge my branch into main". It shows:

- **The diff:** every line added and removed.
- **A description:** what the change does, why, and how it was tested.
- **Conversation:** reviewers comment on specific lines, and you push more commits to answer.
- **Checks:** automated tests and analysis (Sessions 3 to 5) that run on every push.

When a reviewer approves and the checks pass, the branch is merged and `main` moves forward. The pull request stays as a record of who changed what, who reviewed it and why.

### Protecting main

On the server, mark `main` as a **protected branch**: no direct pushes, every change through a pull request, at least one approval from someone other than the author, and passing checks. That turns "please get your scripts reviewed" from a request into how the system works.

### What reviewers look for

Reviewing PowerShell is a skill of its own. A short checklist:

- Does it do what the description says, and only that?
- Is anything that changes a system behind `-WhatIf` and `-Confirm`?
- Are server names, paths and thresholds parameters or data, not typed into the code?
- Does it handle a server that doesn't answer?
- Is anything sensitive in it, or written to a log?
- Is there help, and does the example in the help work?

!!! info "Automate it"
    Anything a reviewer checks the same way every time belongs in an automated check that runs on the pull request: PSScriptAnalyzer (Session 5) and Pester tests (Sessions 3 and 4). Reviewers then spend their time on what only a person can judge: is this the right change?

!!! warning "Security"
    Check what a repository can be seen by before you push to it. Never push work scripts to a public repository, or to any service your organization hasn't approved. Treat server URLs, internal names and network details in scripts as sensitive too. Turn on two-factor sign-in for your account on the Git server.

## Try it

The lab console can't reach a Git server, but the core of a pull request, the diff, is something PowerShell can show. Compare two versions of the same script:

```powershell
$old = Get-Content -Path C:\Lab\Scripts\Clear-OldLogs.ps1
$new = $old -replace 'AddDays\(-30\)', 'AddDays(-45)'
Compare-Object -ReferenceObject $old -DifferenceObject $new
```

`<=` is the line as it was, `=>` is the line as it is now. A pull request shows the same thing, with the surrounding lines for context, for every file in the change.

## Exercise

On your lab VM, with a Git server your organization allows (or a private test repository):

1. Push the repository from Session 1 to the server.
2. Clone it into a second folder, as if you were a teammate.
3. In the clone, make a branch, change a script, commit and push the branch.
4. Open a pull request. Write a description: what, why, and how you tested it.
5. Review your own pull request with the checklist above, as if someone else wrote it. Leave a comment on one line.
6. Merge it, then `git pull` in the first folder and check the change arrived.
7. Turn on branch protection for `main` and try to push to it directly. What happens?

## Check yourself

1. What's the difference between `git push` and `git pull`?

    ??? question "Answer"
        Push sends your commits to the shared copy; pull brings down commits others pushed.

2. Why work on a branch instead of main?

    ??? question "Answer"
        Main stays unchanged until the work is reviewed and merged, and several people can work at once.

3. What does a pull request show a reviewer?

    ??? question "Answer"
        The diff, a description, a conversation on the changes, and the results of automated checks.

4. What does a protected branch enforce?

    ??? question "Answer"
        No direct pushes: every change goes through a pull request with approval and passing checks.

5. Where should work scripts not be pushed?

    ??? question "Answer"
        Any public repository, or any service your organization hasn't approved.
