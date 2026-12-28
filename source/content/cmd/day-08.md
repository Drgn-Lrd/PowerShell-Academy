# Day 8: Batch files, part 1

**Goal:** write a batch file that takes arguments, checks them, makes decisions, and reports success or failure from a program's exit code, without breaking on paths with spaces.

**Time:** about 20 minutes reading, 30 minutes lab.

## Read

A **batch file** is a text file of cmd commands, saved as `.bat` or `.cmd`, that runs top to bottom. You'll meet them everywhere: logon scripts, scheduled jobs, vendor installers. Reading them is a core skill even if you write new scripts in PowerShell.

### The first lines

```bat
@echo off
rem This line is a comment.
:: So is this one (a label nobody jumps to).
setlocal
```

- `@echo off` stops cmd printing each command before running it. The `@` hides that line itself.
- `rem` and `::` are comments. `::` can break inside brackets `( )`, so use `rem` there.
- `setlocal` keeps variables you set inside the file from leaking into the window that ran it.

### Variables

```bat
set SERVER=LAB-WEB01
set "TARGET=C:\Lab\Backup Copy"
echo Backing up %SERVER% to "%TARGET%"
set /a COUNT=COUNT+1
set /p ANSWER=Continue? (y/n) 
```

- No spaces around `=`: `set SERVER = LAB-WEB01` makes a variable named `SERVER ` (with a space) holding ` LAB-WEB01`.
- `set "NAME=value"` with the quotes around the whole thing keeps stray spaces at the end of the line out of the value.
- `set /a` does whole-number arithmetic. `set /p` asks the user (avoid it in scripts that run unattended).
- Built-in variables: `%DATE%`, `%TIME%`, `%COMPUTERNAME%`, `%USERNAME%`, `%TEMP%`, `%ERRORLEVEL%`.

### Arguments

When you run `backup.bat "C:\Lab\Web Content" LAB-FS01`, the batch file sees:

| Variable | Holds |
| --- | --- |
| `%0` | the batch file itself, as it was typed |
| `%1`, `%2` ... `%9` | the arguments, quotes included: `"C:\Lab\Web Content"` |
| `%~1` | the first argument with its quotes removed |
| `%~dp0` | the drive and folder of the batch file, ending in `\` |
| `%*` | all the arguments |

`%~dp0` is how a batch file finds files next to itself, wherever it's run from: `"%~dp0servers.txt"`.

### Quotes and spaces

Most batch file bugs are spaces in paths. The rule: **strip the quotes when you read, add them when you use**.

```bat
set "SRC=%~1"
if not exist "%SRC%\" echo The folder "%SRC%" doesn't exist.
robocopy "%SRC%" "%TARGET%" /e
```

### if

```bat
if "%~1"=="" echo Give a folder name.
if /i "%ROLE%"=="web" echo It's a web server.
if exist "%SRC%\" echo That's a folder.
if exist "%SRC%" echo That's a file or a folder.
if not exist "C:\Lab\Logs" mkdir "C:\Lab\Logs"
if %COUNT% GEQ 3 echo Three or more.
```

- Put quotes on both sides of `==`, so an empty value still compares: `if ""==""` works, `if ==` is a syntax error.
- `/i` ignores case. The number comparisons are `EQU NEQ LSS LEQ GTR GEQ`.
- A trailing `\` in `if exist "%SRC%\"` tests for a folder specifically.

A block in brackets runs several lines; `else` has to sit on the same line as the closing bracket:

```bat
if exist "%SRC%\" (
    echo Found it.
) else (
    echo Not found.
)
```

### Exit codes

Every program leaves a number in `%ERRORLEVEL%` when it ends. Usually 0 means success, but not always: **robocopy uses 0 to 7 for success** (0 nothing copied, 1 files copied, 2 extra files found, and so on) and **8 or more for failure**.

```bat
robocopy "%SRC%" "%TARGET%" /e
if %ERRORLEVEL% GEQ 8 echo The copy failed.
if errorlevel 8 echo The copy failed.
```

Both lines test the same thing. `if errorlevel 8` means "8 **or more**", not "exactly 8", which surprises people.

### goto, call and exit

```bat
if "%~1"=="" goto :usage
call :log "Starting the copy"
goto :eof

:usage
echo Usage: %~nx0 folder
exit /b 1

:log
echo %DATE% %TIME% %~1
goto :eof
```

- `goto :label` jumps; `goto :eof` means "go to the end of the file" (or back from a `call`).
- `call :label` runs a section like a small function and comes back. `call other.bat` runs another batch file and comes back; without `call`, control never returns.
- `exit /b 1` ends the batch file with exit code 1, without closing the window. Plain `exit` closes the whole Command Prompt.
- `%~nx0` is the batch file's own name and extension, handy in usage messages.
- `pause` waits for a key; leave it out of anything that runs unattended, or it waits forever.

!!! warning "Security"
    A batch file runs with the rights of whoever starts it. Keep scripts that run as administrator, or from Task Scheduler as SYSTEM, in a folder only administrators can change, or anyone who can edit the file can run anything as administrator.

!!! tip "Coming from PowerShell"
    `%1` is like `$args[0]`, `if exist` like `Test-Path`, and `%ERRORLEVEL%` like `$LASTEXITCODE`. PowerShell's `param()` block, with types and mandatory parameters, does all of today's argument checking for you.

!!! note "More than one way"
    To stop on a missing argument you can test it with `if "%~1"==""` and `goto :usage`, or let the next command fail and check `%ERRORLEVEL%`. Testing first gives a clear message; letting it fail gives the user a robocopy error to decode. Test first.

## Try it

Save this as `C:\Lab\Scripts\args.bat` and run it a few ways: `args.bat`, `args.bat one`, `args.bat "two words" three`.

```bat
@echo off
setlocal
echo Script folder: %~dp0
echo Script name:   %~nx0
echo First, as typed:   [%1]
echo First, no quotes:  [%~1]
echo Second:            [%2]
echo All of them:       [%*]
if "%~1"=="" (echo No arguments given.) else (echo The first argument is %~1.)
```

## Example

A copy job that checks its argument, copies with robocopy, logs next to itself and reports success or failure from robocopy's exit code:

```bat
@echo off
rem copy-folder.bat "C:\Lab\Web Content"  -  copy a folder to the lab backup share and say whether it worked
setlocal
set "SRC=%~1"
set "DEST=C:\Lab\Backup\%~n1"
set "LOG=%~dp0copy-folder.log"

if "%SRC%"=="" goto :usage
if not exist "%SRC%\" (
    echo The folder "%SRC%" doesn't exist.
    exit /b 2
)

echo Copying "%SRC%" to "%DEST%" ...
robocopy "%SRC%" "%DEST%" /e /r:2 /w:5 /np /log+:"%LOG%" >nul
set RC=%ERRORLEVEL%

if %RC% GEQ 8 (
    echo FAILED: robocopy exit code %RC%. See "%LOG%".
    exit /b %RC%
)
echo OK: robocopy exit code %RC% ^(0 to 7 means success^).
exit /b 0

:usage
echo Usage: %~nx0 "folder to copy"
exit /b 1
```

- `%~n1` is the first argument's name without its path, so `C:\Lab\Web Content` is copied to `C:\Lab\Backup\Web Content`.
- `/r:2 /w:5` retries a locked file twice, five seconds apart, instead of robocopy's default of a million retries 30 seconds apart.
- The `^` before each bracket in the OK line stops cmd reading them as the end of a block.
- `set RC=%ERRORLEVEL%` saves the code at once, because the next command overwrites it.

## Lab

1. Save and run the Try it file with no arguments, one argument, and a quoted argument with a space. Note what `%1` and `%~1` show each time.
2. Save the Example as `C:\Lab\Scripts\copy-folder.bat`. Make a folder `C:\Lab\Web Content` with a few files, and run it on that folder. What exit code did robocopy give?
3. Run it again with nothing changed. Why is the exit code different now?
4. Run it on a folder that doesn't exist, and with no argument. Check `echo %ERRORLEVEL%` after each.
5. Break it on purpose: remove the quotes from `if not exist "%SRC%\"` and run it on `C:\Lab\Web Content`. What happens? Put them back.
6. Add a `call :log` section that writes each message to the log file with the date and time.

## Check yourself

1. What's the difference between `%1` and `%~1`?

    ??? question "Answer"
        `%1` is the argument as typed, quotes included; `%~1` removes the quotes.

2. What does `%~dp0` hold?

    ??? question "Answer"
        The drive and folder of the batch file itself, ending in a backslash.

3. Robocopy returned 1. Did it fail?

    ??? question "Answer"
        No. Robocopy's codes 0 to 7 are success (1 means files were copied); 8 or more means failure.

4. What does `if errorlevel 8` really test?

    ??? question "Answer"
        Whether the exit code is 8 or more, not exactly 8.

5. What's the difference between `exit` and `exit /b 1` in a batch file?

    ??? question "Answer"
        `exit` closes the whole Command Prompt window; `exit /b 1` ends only the batch file, with exit code 1.
