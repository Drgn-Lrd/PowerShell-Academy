# Day 1: Command Prompt, and why you'll still meet it

**Goal:** open Command Prompt the right way, read what the prompt tells you, get help for any command before you run it, and know where cmd still turns up on Windows servers.

**Time:** about 20 minutes reading, 20 minutes lab.

## Read

### What Command Prompt is

**Command Prompt** is `cmd.exe`, the command-line shell that has shipped with every version of Windows since Windows NT. It reads what you type, runs it, and prints the result as text. It's older and simpler than PowerShell: there are no objects, just lines of text in and lines of text out.

Three words get mixed up, so here's what each one means:

- The **terminal** is the window. The classic console window and **Windows Terminal** (tabs, profiles) are both terminals.
- The **shell** is the program inside the window that reads your commands: `cmd.exe` or PowerShell.
- **Command Prompt** is the shell `cmd.exe`, usually in the classic black console window.

The prompt tells you which shell you're in:

```text
C:\Users\Test>          Command Prompt
PS C:\Users\Test>       PowerShell
```

### Why learn it when PowerShell exists?

PowerShell is the better tool for almost every new job, and the other courses on this site use it. But you will still meet Command Prompt:

- **Recovery and setup screens.** Windows Setup, the Windows Recovery Environment and WinPE give you a command prompt, not PowerShell, when a server won't boot.
- **Old batch files.** Logon scripts, vendor installers and scheduled tasks written years ago are `.bat` and `.cmd` files. You'll need to read them before you change or replace them.
- **Vendor instructions.** Install guides often say "open an administrator command prompt and run...".
- **Classic tools.** `ipconfig`, `ping`, `robocopy`, `netstat`, `icacls` and `schtasks` are programs, not cmd features. They work the same in Command Prompt and PowerShell, so learning them here pays off everywhere.

### Opening it

- **Start menu:** type `cmd` and press Enter.
- **Run box:** press Windows+R, type `cmd`, press Enter.
- **From PowerShell or Windows Terminal:** type `cmd` and press Enter. Type `exit` to go back.
- **As administrator:** right-click **Command Prompt** in the Start menu and pick **Run as administrator**, or press Ctrl+Shift+Enter after typing `cmd` in the Start menu. The title bar then starts with **Administrator:** and the prompt usually opens in `C:\Windows\System32`.

!!! warning "Security"
    Only use an administrator prompt when a command needs it, and close it when you're done. Most of what you'll do in this course, reading files, checking the network, listing services, works fine without admin rights. A typo in an admin prompt can delete or change far more.

### Getting help before you run anything

Almost every command answers `/?` with its own help:

```bat
dir /?
ipconfig /?
robocopy /?
```

`help` on its own lists the commands built into cmd, and `help dir` is the same as `dir /?`. The help for long commands scrolls past; add `| more` to read it a page at a time (Space for the next page, Q to quit):

```bat
robocopy /? | more
```

!!! tip "Coming from PowerShell"
    `/?` is Command Prompt's `Get-Help`. There's no `-Examples`, so the examples, when there are any, are at the end of the help text.

### Built-in commands and programs

Some commands are part of `cmd.exe` itself: `dir`, `cd`, `copy`, `del`, `echo`, `set`, `type`. Others are separate programs in `C:\Windows\System32`, like `ipconfig.exe`, `robocopy.exe` and `findstr.exe`. You type both the same way. The difference shows up later: the programs also run in PowerShell, while the built-in commands only exist inside cmd.

To see where a program lives, use `where`:

```bat
where robocopy
where notepad
```

### A few keys that save time

- **Tab** completes file and folder names. Press it again to cycle through matches.
- **Up and Down arrows** bring back earlier commands. **F7** shows the history as a list.
- **Ctrl+C** stops a command that's running.
- **cls** clears the screen.

!!! note "More than one way"
    You can run a single cmd command from PowerShell without switching shells: `cmd /c dir /o:-d`. And `start cmd` opens a new Command Prompt window from either shell.

## Try it

Open Command Prompt (not as administrator) and run these one at a time. They change nothing.

```bat
ver
hostname
whoami
echo %USERNAME% is logged on to %COMPUTERNAME%
help
dir /?
```

`ver` shows the Windows version, `hostname` the computer name, and `whoami` the account you're running as. `%USERNAME%` and `%COMPUTERNAME%` are environment variables: cmd swaps them for their values before it runs the line. Day 8 covers variables properly.

## Example

A short note you might keep at the top of a troubleshooting session: who you are, where you are, and what Windows this is, saved to a file you can attach to a ticket.

```bat
rem Collect who, where and which Windows, and save it to a text file.
rem > creates the file (or replaces it); >> adds to the end of it.
echo Collected %DATE% %TIME% > %USERPROFILE%\Desktop\session-info.txt
whoami >> %USERPROFILE%\Desktop\session-info.txt
hostname >> %USERPROFILE%\Desktop\session-info.txt
ver >> %USERPROFILE%\Desktop\session-info.txt
type %USERPROFILE%\Desktop\session-info.txt
```

Day 4 explains `>` and `>>` in full. For now, notice that each command's output went into the file instead of the screen, and `type` showed the file.

## Lab

Use a lab machine, never production.

1. Open Command Prompt three ways: from the Start menu, the Run box and from PowerShell. In PowerShell, how can you tell you've switched to cmd? How do you get back?
2. Open an administrator Command Prompt. What changed in the title bar and the starting folder?
3. Use `/?` to find out what `dir /o:-d` does **before** you run it. Then run it in `C:\Windows` and check you were right.
4. Use `where` to find where `ipconfig.exe` and `findstr.exe` live.
5. Run the example and attach (or open) the file it made. Close the administrator prompt when you're done.

## Check yourself

1. How can you tell from the prompt whether you're in Command Prompt or PowerShell?

    ??? question "Answer"
        PowerShell's prompt starts with `PS`, like `PS C:\Users\Test>`. Command Prompt's doesn't: `C:\Users\Test>`.

2. How do you get help for `robocopy` without leaving the prompt, a page at a time?

    ??? question "Answer"
        `robocopy /? | more`. Space shows the next page, Q quits.

3. Name two places where you'll still meet Command Prompt instead of PowerShell.

    ??? question "Answer"
        Any two: Windows Setup and the Recovery Environment, WinPE, old batch files and logon scripts, scheduled tasks that run `.bat` files, vendor install instructions.

4. Why does `ipconfig` work in PowerShell but `dir /s` doesn't work the same way?

    ??? question "Answer"
        `ipconfig` is a separate program (`ipconfig.exe`), so any shell can run it. `dir` is built into `cmd.exe`; in PowerShell, `dir` is an alias for `Get-ChildItem`, which has different switches.
