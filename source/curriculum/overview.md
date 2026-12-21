# Course plan overview

A free training site by Drgn_Lrd, hosted on GitHub, for anyone who wants to learn. Four "month of lunches" courses and one short AI course.

| Course | Format | Length | Who it's for |
|---|---|---|---|
| PowerShell, Month 1: Beginner | Month of lunches | 20 lessons | Has never written PowerShell, or only copies and pastes it |
| PowerShell, Month 2: Intermediate | Month of lunches | 20 lessons | Can read and run scripts, wants to write real ones |
| PowerShell, Month 3: Expert | Month of lunches | 20 lessons | Writes scripts already, wants them safe, tested and shareable |
| SysAdmin for Full Stack | Month of lunches | 20 lessons | Anyone who runs Windows Server 2022, SQL Server 2022, IIS 10, Redmine and SolarWinds monitoring |
| AI in your workflow | Short self-paced course | 7 sessions | Everyone, best taken after PowerShell Month 1 |
| After the course | Optional extras | Self-paced | Git and GitHub, Pester, PSScriptAnalyzer, DSC and PowerShell 7, for anyone who wants more |

## How a "month of lunches" works here

- One lesson per workday, about 20 workdays in a month, so each course is 20 lessons.
- Each lesson fits a lunch hour: about 15 minutes of reading, 20 to 30 minutes of lab, and a few minutes to check yourself.
- Labs run on a lab machine, never on production.
- In the sysadmin course, every lab ends with the ticket note you'd leave if it had been a real change.

## What each course is about

The PowerShell courses and the sysadmin course have different jobs.

### PowerShell courses: using and reading PowerShell

- **More than one way.** Most jobs have genuinely different ways to get them done, even inside PowerShell. Moving a file: `Move-Item`, the Command Prompt's `move`, robocopy, or `Get-ChildItem` piped to `Move-Item` for many files. Finishing a command: Tab or Ctrl+Space. Building a command: typing it, or letting Show-Command (built into the ISE) build it. Later: string methods or regular expressions; a setting through its own cmdlet, `secedit` or the registry.
- **Same command, different spelling.** Aliases and short forms (`?` for `Where-Object`, `$PSItem` for `$_`, positional parameters) aren't a different way, just the same command written differently. The courses teach people to recognize and read them, even where they'd need help writing them.
- **Automate it.** Nods throughout to where a script replaces repeated manual work, with checks that prove the work was done (like hashing copied files).
- **Security.** Least privilege, no passwords in scripts, `-WhatIf` first, and reading a script before running it.

### Sysadmin course: Windows administration and trouble ticketing

- **Three ways to do a job.** The click way (GUI), the command way, and the at-scale way, for example copying files by drag and drop, with `Copy-Item`, or with robocopy for big jobs that may need restarting, then hashing to prove the files arrived whole.
- **Ticketing best practices.** A ticket before you start and a note at every change; screenshots of errors and PowerShell scripts attached; titles and notes written so the next person can search for the symptom and find the fix; and a cause-and-effect analysis where it applies. Good documentation is a little tedious now, but over time it lowers everyone's workload. These practices work in any ticketing system, with Redmine specifics since that's the tool in use.
- **Exact server names.** Document exact names, never groups or locations. Checking off every name is the only way to know everything is done.
- **Automate it.** Repetitive or error-prone work gets scripted; a typical example is an app that keeps a certificate thumbprint in several config files, so every renewal means pasting a 40-character value into each one by hand.

## Course order

1. PowerShell Month 1
2. Sysadmin course (can run alongside PowerShell Month 2)
3. PowerShell Month 2
4. PowerShell Month 3
5. AI in your workflow at any point after PowerShell Month 1

## Files in this folder

- `overview.md`: this page
- `powershell-1-beginner.md`
- `powershell-2-intermediate.md`
- `powershell-3-expert.md`
- `sysadmin.md`
- `ai-workflow.md`
- `lesson-format.md`: the shape every lesson page follows, and the site layout
- `decisions.md`: open choices, with the default used in this plan
