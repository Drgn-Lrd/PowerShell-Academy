# PowerShell Academy

**Free, lunch-sized lessons on PowerShell, Windows server administration and AI in your workflow, by Drgn_Lrd.**

**Visit the site:** https://drgn-lrd.github.io/PowerShell-Academy/

PowerShell Academy is a free website for anyone who wants to learn PowerShell and the day-to-day work of looking after Windows servers. Each lesson is meant to fit in a lunch break: about 20 minutes of reading and 20 minutes of hands-on practice. You can practice right in your web browser, so you don't need a server to start. When you're ready to try it for real, every example uses made-up servers and addresses, so you can follow along on a lab machine without touching anything that matters.

There's nothing to sign up for. The site has no accounts and no ads, and it doesn't track you. Your progress is kept only in your own browser.

## Contents

- [The courses](#the-courses)
- [How a lesson works](#how-a-lesson-works)
- [The practice console](#the-practice-console)
- [Guided labs](#guided-labs)
- [Cheat sheets and final quizzes](#cheat-sheets-and-final-quizzes)
- [Search, commands and terms](#search-commands-and-terms)
- [Tracking your progress](#tracking-your-progress)
- [Note editor for Redmine](#note-editor-for-redmine)
- [Using the site offline and printing](#using-the-site-offline-and-printing)
- [Light and dark themes](#light-and-dark-themes)
- [What "Ready for testing" means](#what-ready-for-testing-means)
- [Reporting a mistake](#reporting-a-mistake)
- [Maintaining the site](#maintaining-the-site)
- [License](#license)

## The courses

The **Courses** menu at the top of every page lists them all. Start with Month 1 if PowerShell is new to you.

| Course | Lessons | What you'll learn |
| --- | --- | --- |
| **PowerShell, Month 1: Beginner** | 20 days | The console, the ISE and the terminal; finding commands and reading their help; the pipeline and objects; filtering, sorting and formatting; files, variables, decisions and loops; your first script, reading other people's scripts and working with remote computers. Ends with a server inventory project. |
| **PowerShell, Month 2: Intermediate** | 20 days | Scripts that take input; functions and advanced functions; handling errors and logging what you changed; text, regular expressions, XML, JSON and CSV; certificates, credentials, remoting at scale, unattended scripts, modules and REST APIs. Ends with a scheduled certificate expiry report. |
| **PowerShell, Month 3: Expert** | 20 days | Designing automation that's safe to run twice; debugging and proving that a change worked; script signing, what defenders see, Constrained Language Mode, JEA and secrets; deeper regular expressions, CIM and WMI; performance and parallel work; GUIs, .NET classes, and documenting and sharing your tools. |
| **SysAdmin for Full Stack** | 20 sessions | Looking after the whole stack as one system: good tickets with exact server names and evidence; Windows Server 2022, services, event logs, patching and security baselines; IIS 10, certificates and HTTPS; SQL Server 2022 health checks and backups; monitoring alerts and one health check for every server. |
| **ACAS: scanning and compliance** | 15 sessions | Using ACAS through the Tenable.sc web console, with a practice scan console for the labs: asset lists, scan policies and credentialed scans; reading results like an assessor; deciding what to fix first; STIG compliance scans; fixing, re-scanning and verifying; false positives, accepted risk and reports. Optional Advanced boxes show the command line, RHEL first, then Windows. |
| **IIS administration** | 15 sessions | How IIS 10 handles a request; its configuration files, app pools, bindings and HTTPS; authentication, hardening, URL Rewrite and ARR; deploying to many servers; logs, Failed Request Tracing and performance; backup, rebuild and configuration as code. |
| **SQL Server troubleshooting** | 15 sessions | Finding out why SQL Server is failing or slow, as an admin rather than a developer: logs, connections, logins and permissions; backups and practiced restores; disk space, Agent jobs, blocking, index maintenance and corruption checks; patching, hardening and health checks at scale. |
| **AI in your workflow** | 7 sessions | Using an AI assistant well and safely for scripts, troubleshooting and writing, including what never to paste into one. |
| **PowerShell 7 and what's next** | 10 days | What changes when you move from Windows PowerShell 5.1 to PowerShell 7: new language features, Windows Terminal and VS Code, remoting over SSH, secrets and the PowerShell Gallery, automation beyond scripts, AI and the shell, and planning the move. |
| **Command Prompt: the Windows command line** | 10 days (being written) | Finding your way around any Windows machine from cmd.exe: files and robocopy, searching logs with findstr, network checks, services and permissions, and reading and writing batch files. |
| **Python for Windows admins** | 20 days (being written) | Python from the start for admins: text, lists and decisions, files and folders, CSV and JSON, running other programs, web APIs, and when Python beats PowerShell. |
| **Rust: fast, safe command-line tools** | 20 days (being written) | Compiled tools that ship as one .exe: Cargo, types, ownership and borrowing, error handling, crates and tests, ending with a fast log summary tool. |
| **After the course: optional extras** | 7 sessions | Extra skills for when you've finished: Git and GitHub for your scripts, tests with Pester, automatic script review with PSScriptAnalyzer, Desired State Configuration, and putting them together into a checked change. |

Each course has its own home page with the full list of lessons. Courses still being written show the lessons that are ready and a tour of the ones to come.

## How a lesson works

Every lesson follows the same pattern, so you always know where you are:

- **Goal and time:** what you'll be able to do by the end, and roughly how long it takes.
- **Read:** the idea, explained in plain language with real examples. Screenshots show what you should see on your own screen.
- **Try it yourself:** buttons on the examples open them in the practice console, where you can run them and change them.
- **Lab:** a task to do on your own, in the practice console or on a lab machine.
- **Check yourself:** a few quick questions, with the answers hidden until you open them.
- **Example scripts:** longer scripts, heavily commented, that you can read through or download.

The PowerShell lessons show more than one way to do a job when there genuinely is more than one way, using different commands or tools, so you learn to choose the right one. The SysAdmin course also shows how to write up a change ticket and note for each job.

## The practice console

The **Practice console** is a copy of the PowerShell ISE layout that runs in your browser. Type in the script pane and press **Run Script** (F5), or **Run Selection** (F8) for just the line your cursor is on, or type straight into the console pane. The side pane explains in plain English what each command does and what it changed.

It's a simulation written in JavaScript, not real PowerShell. It pretends to be a lab server called LAB-WEB01, with folders, log files, services, certificates and a few other lab servers that answer on the network. It runs the commands the courses use, including your own functions, `try` and `catch`, and script signing. Anything it can't do gets a note telling you to try it on a real lab machine. Nothing you do there can harm anything, and **Reset lab** puts the pretend server back the way it started. Tab completion works too.

## Guided labs

Most lessons have a guided lab page: the practice console with the lab's steps beside it. Each step tells you what to do and checks your work as you go. The **Lab setup** page explains how to build a real practice lab of your own when you want one.

## Cheat sheets and final quizzes

Every course has a **Cheat sheet**: one page with every command the course uses, what each one does, the goal of each lesson and the functions you build along the way. It's made to print.

Every course also ends with a **Final quiz** of 10 questions. Each answer explains why it's right or wrong, and each question links back to the lesson that covers it. Pass it and you get a certificate you can print.

## Search, commands and terms

**Search** looks through every lesson, cheat sheet and command on the site as you type. **Commands and terms** is a reference to every command and term the courses use, with a plain-English description and the lesson where it first comes up.

## Tracking your progress

Mark a lesson done at the bottom of the page, and the course page, the menu and the home page show how far through each course you are. Your quiz results are kept too. All of this stays in your own browser: nothing is sent anywhere, and clearing your browser's data clears it.

## Note editor for Redmine

The **Note editor** helps you write a good ticket note, whether or not you know Redmine's markup. It shows two views of one note side by side, and typing in either one updates the other as you go:

- **Code:** the note as Textile (Redmine's default) or Markdown. Type markup here and watch it take shape on the right.
- **Visual:** the note formatted, like a word processor. Write here, or paste from Word, Outlook or a web page, and the code on the left writes itself, without the fonts and colors.

The toolbar works in whichever side you're typing in. It has headings, lists, checklists (click a box, or use **Tick**, to tick it, and **Count** to add a line saying how many are done and which aren't), code blocks, links, and a **Table** button that opens a grid where you pick the size; in a table, Tab moves to the next cell. **Copy the code** puts the markup on your clipboard, ready to paste into Redmine or anywhere else.

The **Templates** menu starts a note for you. Hover over each one to see what it's for. The templates hold only ticket content, with short [fields] to fill in, so a note can go straight into Redmine:

- **Change note:** a summary, the steps, the result on each server, the command output and the follow-up.
- **Troubleshooting: working note:** an update while you're still on a problem: what was reported, what you've checked, what you found and what's next.
- **Troubleshooting: closing note:** the problem, root cause, fix, how you proved it worked, and how to stop it happening again.
- **ASI: main ticket:** the main ticket for an authorized service interruption: the window, impact and approval, the full checklist for each server, the overall steps and the rollback plan.
- **ASI: working note:** an update partway through: which updates each server has finished, any issues so far, the services and products verified running, and what's left.
- **ASI: closing note:** scheduled and actual times, results per server with completed and not completed totals, post-maintenance checks and any deviations from the plan.

**+ Server checklist** adds the full patch checklist for one more server each time you click it: every line reads "Server1: ..." the first time, then "Server2: ...", and so on. The ASI main ticket starts with Server1 already in it. **Fill in** then changes every Server1, Server2 and so on to the real host names, and every "Patch" to the KB article, in one step. What you type there is used once and not kept.

The page is static: it doesn't save, store or send anything, and the note is gone when you close the tab. Even so, best practice is not to put sensitive data into it.

## Using the site offline and printing

On the home page, **Save the site for offline use** keeps a copy of every page in your browser, so the site works without a connection, for example on a flight. Pages you've opened are kept automatically as well.

Lessons, cheat sheets and certificates print cleanly, with the menus and buttons left off the page. Cheat sheets and certificates have a **Print** button; on any other page, use your browser's print command.

## Light and dark themes

The theme button at the top switches between a parchment-colored light theme and a dark theme. The site follows your device's setting until you choose.

## What "Ready for testing" means

Lessons and tools marked **Ready for testing** in yellow are finished but haven't been reviewed yet. Try them and report anything wrong or unclear. Once they've been checked, the mark comes off.

## Reporting a mistake

Found a typo, a broken example or something that doesn't make sense? Open an issue on this repository, saying which page and what's wrong. If you're comfortable with GitHub, you're welcome to fix it yourself and open a pull request; see below.

---

## Maintaining the site

Everything below is for whoever looks after the site. You don't need any of it to use the lessons.

### How it's built

The site is plain HTML, CSS and JavaScript, served by GitHub Pages from the top folder of the `main` branch. There's no server and no database. A Python script, `source/build.py`, turns the lessons (written in Markdown) into the finished pages.

You don't have to run that script yourself. A GitHub Actions workflow runs it whenever something in `source/` changes, and commits the rebuilt pages.

### What's in this repository

| Where | What it is |
| --- | --- |
| The top folder | The finished website that GitHub Pages serves. Don't edit these pages by hand: they're rebuilt from `source/` and your changes would be overwritten. |
| `source/content/<course>/day-NN.md` | The lessons, in Markdown. This is what you edit. |
| `source/content/<course>/index.md` | Each course's home page text. |
| `source/content/<course>/quiz.json` | Each course's final quiz: the question, the options, the right answer and why. |
| `source/content/<course>/labs.json` | The steps and checks for each guided lab. |
| `source/content/scripts/` | The example scripts that lessons link to for download. |
| `source/content/appendix/reference.json` | The descriptions behind **Commands and terms**, the cheat sheets and the practice console's side pane. |
| `source/content/images/` | Screenshots. A lesson shows "Screenshot coming" until its picture is added here under the name the lesson gives. |
| `source/content/labs/setup.md` | The **Lab setup** page. |
| `source/curriculum/` | The course plans, including the lessons still to be written. |
| `source/assets/` | Styles and JavaScript: `site.css` (theme), `site.js` (menus and theme switch), `learn.js` (progress, quizzes, search, offline), `pssim.js` (the pretend lab server), `explain.js` (the side pane and tab completion), `tryit.js` (the practice console layout), `noteeditor.js` (the note editor), `notetemplates.js` (the note editor's templates, written in Textile, the steps in the server checklist, and the words Fill in offers to replace, so you can change them or add your own). |
| `source/build.py` | The script that builds the site. |
| `source/requirements.txt` | The Python packages `build.py` needs, at fixed versions. |
| `.github/workflows/build-site.yml` | The GitHub Actions workflow that runs `build.py` and commits the result. |
| `LICENSE`, `README.md`, `.nojekyll` | The license, this file, and a marker that tells GitHub Pages to serve the files as they are. The build leaves all three alone. |

### Fixing a lesson on github.com

1. Open the lesson in `source/content/<course>/day-NN.md` and click the pencil icon.
2. Make the change and click **Commit changes**.
3. Open the **Actions** tab. A run called "Build the site" starts. When it shows a green tick, it has committed the rebuilt pages, and GitHub Pages updates the site a minute or so later.

If a run fails, click it to see which step failed and why. A lesson's example scripts and guided lab steps are separate files, so a change to a lesson's example code may need the matching script or `labs.json` updated too.

To mark lessons as reviewed, so the yellow "Ready for testing" mark comes off, add their numbers to the course's `reviewed` list near the top of `build.py`.

### Building on your own machine

You need Python 3.

```
cd source
python -m pip install -r requirements.txt
python build.py
```

The pages land in `source/docs/`. Open `source/docs/index.html` in a browser to look at them. Two settings help when testing:

- `OUT_DIR=<folder>` builds into another folder.
- `CLEAN_URLS=0` keeps links like `powershell-1/index.html` instead of `powershell-1/`, for viewing the pages straight from a folder without a web server.

To publish by hand instead of through the workflow, copy what's in `source/docs/` to the top folder (leaving `LICENSE`, `README.md` and `.nojekyll` alone) and push.

### The workflow

`.github/workflows/build-site.yml` runs on every push that changes `source/`, and you can also start it by hand from the Actions tab with **Run workflow**. It installs the packages in `requirements.txt`, runs `build.py`, copies the result to the top folder and commits it as github-actions[bot], but only when something actually changed. The build gives the same result every time, so a rebuild with no changes commits nothing.

## License

Everything in this repository, the lessons and the code, is released under the MIT License. See `LICENSE`.
