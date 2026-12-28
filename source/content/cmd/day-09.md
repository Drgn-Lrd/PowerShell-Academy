# Day 9: Batch files, part 2

**Goal:** loop over files, numbers and the lines of a file or a command's output, count and log inside loops with delayed expansion, and leave an exit code Task Scheduler can act on.

**Time:** about 20 minutes reading, 30 minutes lab.

## Read

### for over files and folders

At the prompt the loop variable is `%f`; **inside a batch file it's `%%f`**. That's the most common batch mistake of all.

```bat
for %%f in (C:\Lab\Logs\*.log) do echo %%f
for /d %%d in (C:\Lab\*) do echo Folder: %%d
for /r C:\Lab\Logs %%f in (*.log) do echo %%~nxf %%~zf bytes
```

- A plain `for` loops over files matching a wildcard.
- `/d` loops over folders instead.
- `/r` goes down through every subfolder.
- The `~` modifiers work on loop variables too: `%%~nxf` is the name and extension, `%%~zf` the size in bytes, `%%~tf` the date and time, `%%~dpf` the folder.

### for /l: numbers

```bat
for /l %%i in (1,1,5) do echo Pass %%i
for /l %%n in (21,1,23) do ping -n 1 -w 500 10.10.20.%%n
```

`(start,step,end)`: from 1, in steps of 1, up to 5.

### for /f: lines of a file or a command

`for /f` reads text one line at a time and can split each line into pieces.

```bat
for /f %%s in (C:\Lab\servers.txt) do echo %%s
for /f "tokens=1,2 delims=," %%a in (C:\Lab\servers.csv) do echo %%a is a %%b server
for /f "skip=1 tokens=1,2 delims=," %%a in (C:\Lab\servers.csv) do echo %%a %%b
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr IPv4') do echo Address:%%a
for /f "usebackq delims=" %%s in ("C:\Lab\My Lists\servers.txt") do echo %%s
```

- `tokens=1,2` takes the first and second pieces into `%%a` and the next letter, `%%b`. `delims=,` splits on commas (the default is spaces and tabs).
- `skip=1` skips a header line.
- A command in **single quotes** runs it and reads its output. Inside the quotes, `|` must be written `^|`.
- `usebackq` lets you put a file name with spaces in double quotes. `delims=` with nothing after it keeps each whole line, spaces and all.
- Lines starting with `;` are skipped by default, so a `;` in a server list works as a comment.

### Delayed expansion: !var!

cmd reads a whole block in brackets **once**, before running it, and swaps every `%VAR%` for its value at that moment. So this always prints 0:

```bat
set COUNT=0
for %%f in (*.log) do (
    set /a COUNT+=1
    echo %COUNT%
)
```

Turn on **delayed expansion** and use `!VAR!` for anything that changes inside the loop:

```bat
setlocal enabledelayedexpansion
set COUNT=0
for %%f in (*.log) do (
    set /a COUNT+=1
    echo !COUNT! %%f
)
echo %COUNT% log files
```

After the loop has finished, `%COUNT%` is fine again. One side effect: with delayed expansion on, a `!` in a file name or text gets eaten, so turn it on only in scripts that need it.

### Did the server answer?

`ping`'s exit code can mislead: when a router replies "Destination host unreachable", ping still returns 0 on IPv4. Check the output for **TTL=**, which only a real reply has:

```bat
ping -n 1 -w 1000 LAB-WEB01 | findstr /c:"TTL=" >nul
if errorlevel 1 (echo No reply) else (echo Answered)
```

`>nul` throws away the output; `findstr` sets `%ERRORLEVEL%` to 0 when it found the text and 1 when it didn't.

`&&` and `||` are a shorter way: run the next command only if the last one succeeded, or only if it failed.

```bat
ping -n 1 -w 1000 LAB-WEB01 | findstr /c:"TTL=" >nul && echo Answered || echo No reply
```

### Logging with a timestamp

```bat
set "LOG=%~dp0pingcheck.log"
>>"%LOG%" echo %DATE% %TIME% LAB-WEB01 answered
```

Putting the redirection first, `>>"%LOG%" echo ...`, avoids a nasty surprise: `echo Count 1>> file` would read `1>>` as "redirect stream 1", and the 1 would vanish from your log.

### Exit codes for Task Scheduler

Task Scheduler records each run's exit code as its **Last Run Result**. End the batch file with a meaningful one, like the number of servers that didn't answer:

```bat
exit /b %FAILED%
```

0 then means "all fine", and anything else is worth a look, or an alert from your monitoring.

!!! warning "Security"
    A list file that a batch file loops over is input to the script. If the script runs as administrator or SYSTEM, keep the list where only administrators can change it, or someone can add a line that makes the script act on a machine it shouldn't.

!!! tip "Coming from PowerShell"
    `for /f` reading lines is `Get-Content | ForEach-Object`, and splitting with `tokens` and `delims` is `Import-Csv` or `-split`. PowerShell has no delayed expansion problem: variables always hold their current value.

!!! note "More than one way"
    To read a list of servers you can use `for /f` on a text file (one name per line), `for /f` with `tokens` on a CSV (when you need more columns), or a plain `for %%s in (LAB-WEB01 LAB-WEB02 LAB-SQL01)` with the names typed in the script. A file is easier to update without touching the script; typed-in names are fine for three servers that never change.

## Try it

At the prompt (single `%`):

```bat
for /l %i in (1,1,3) do @echo Pass %i
for %f in (C:\Windows\*.ini) do @echo %~nxf %~zf
for /f "tokens=2 delims=:" %a in ('ipconfig ^| findstr IPv4') do @echo My address is%a
ping -n 1 127.0.0.1 | findstr /c:"TTL=" >nul && echo Answered || echo No reply
```

The `@` before `echo` hides each command as the loop runs.

## Example

Save the server list as `C:\Lab\Scripts\servers.txt`:

```text
; lab servers to check, one per line
LAB-WEB01
LAB-WEB02
LAB-SQL01
```

And the check as `C:\Lab\Scripts\pingcheck.bat`:

```bat
@echo off
rem pingcheck.bat  -  ping every server in servers.txt, log who answered, exit with the number that didn't
setlocal enabledelayedexpansion
set "LIST=%~dp0servers.txt"
set "LOG=%~dp0pingcheck.log"
set TOTAL=0
set FAILED=0

if not exist "%LIST%" (
    echo Can't find "%LIST%".
    exit /b 99
)

for /f "usebackq delims=" %%s in ("%LIST%") do (
    set /a TOTAL+=1
    ping -n 1 -w 1000 %%s | findstr /c:"TTL=" >nul
    if errorlevel 1 (
        set /a FAILED+=1
        echo %%s  NO REPLY
        >>"%LOG%" echo %DATE% %TIME% %%s NO REPLY
    ) else (
        echo %%s  answered
        >>"%LOG%" echo %DATE% %TIME% %%s answered
    )
)

echo !FAILED! of !TOTAL! servers didn't answer.
>>"%LOG%" echo %DATE% %TIME% done: !FAILED! of !TOTAL! didn't answer
exit /b %FAILED%
```

`%DATE%` and `%TIME%` inside the loop show the time the loop *started*, because the block was read once (delayed expansion would need `!TIME!`). For a quick check that's fine; change them to `!DATE! !TIME!` if each line needs its own time.

## Lab

1. Run the Try it lines at the prompt. Then put the second one in a batch file, and fix it so it works there.
2. Write a batch file that counts the `.log` files under `C:\Lab\Logs` and prints the count. First without delayed expansion, to see the problem, then with it.
3. Save `servers.txt` and `pingcheck.bat`, and run it. Add a name that doesn't exist, run it again, and check `echo %ERRORLEVEL%`.
4. Change the log lines to `!DATE! !TIME!` and check each line now has its own time.
5. Make a `servers.csv` with a header line and two columns (name and role), and print "LAB-WEB01 is a web server" for each line with `for /f "skip=1 tokens=1,2 delims=,"`.
6. Write the note you'd put in the scheduled task's description: what the script checks, where it logs, and what its exit code means.

## Check yourself

1. Why does `for %f in (*.log) do echo %f` work at the prompt but not in a batch file?

    ??? question "Answer"
        In a batch file the loop variable needs two percent signs: `%%f`.

2. Why does `echo %COUNT%` inside a loop always show the starting value?

    ??? question "Answer"
        cmd expands `%VAR%` once when it reads the whole block. Use `setlocal enabledelayedexpansion` and `!COUNT!`.

3. Why check ping's output for "TTL=" instead of its exit code?

    ??? question "Answer"
        A "Destination host unreachable" reply from a router still gives exit code 0 on IPv4; only a real reply has TTL=.

4. What does `tokens=1,2 delims=,` do in `for /f`?

    ??? question "Answer"
        Splits each line on commas and puts the first two pieces in the loop variable and the next letter, like `%%a` and `%%b`.
