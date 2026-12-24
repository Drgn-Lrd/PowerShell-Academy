# Day 4: Reading and searching text

**Goal:** read text files, search one file or a whole folder of logs for the lines you need, and send output to files and other commands with redirection and pipes.

**Time:** about 20 minutes reading, 25 minutes lab.

## Read

### Reading a file

```bat
type C:\Lab\Logs\app.log
type C:\Lab\Logs\app.log | more
more +100 C:\Lab\Logs\app.log
```

`type` prints a whole file. For anything longer than a screen, pipe it to `more`, or give `more` the file directly; `more +100` starts at line 100. Press Space for the next page, Enter for the next line, Q to quit.

### Searching with find

`find` looks for an exact piece of text, in quotes:

```bat
find "ERROR" C:\Lab\Logs\app.log
find /i "error" C:\Lab\Logs\app.log
find /c "ERROR" C:\Lab\Logs\*.log
find /v "DEBUG" C:\Lab\Logs\app.log
```

| Switch | What it does |
| --- | --- |
| `/i` | Ignore upper and lower case |
| `/c` | Count the matching lines instead of showing them |
| `/v` | Show the lines that **don't** match |
| `/n` | Show line numbers |

### Searching with findstr

`findstr` is the more powerful one: several words at once, simple regular expressions, and whole folder trees.

```bat
findstr /i "error warn" C:\Lab\Logs\app.log
findstr /i /c:"access denied" C:\Lab\Logs\*.log
findstr /s /i /m "LAB-SQL01" C:\Lab\Source\*.config
findstr /r "^2026-12-2[0-4]" C:\Lab\Logs\app.log
findstr /n /i "error" C:\Lab\Logs\app.log
```

| Switch | What it does |
| --- | --- |
| `"a b"` | Matches lines with **either** `a` or `b` (a space means "or") |
| `/c:"a b"` | Matches the exact phrase `a b` |
| `/i` | Ignore case |
| `/s` | Search the current folder and every subfolder |
| `/m` | Show only the names of files that match |
| `/n` | Show line numbers |
| `/v` | Show lines that don't match |
| `/r` | Treat the text as a regular expression (`^` start of line, `$` end, `.` any character, `[0-9]`, `*`) |
| `/g:file` | Read the words to search for from a file |

!!! tip "Coming from PowerShell"
    `findstr` is roughly `Select-String`. Its regular expressions are a much smaller, older set: no `+`, no `?`, no `\d`, no `{2}`. When the pattern gets complicated, that's a sign to use `Select-String` instead.

### Redirection: sending output somewhere else

| Symbol | What it does |
| --- | --- |
| `>` | Send output to a file, replacing it |
| `>>` | Add output to the end of a file |
| `2>` | Send error messages to a file |
| `2>&1` | Send errors to the same place as the normal output |
| `> nul` | Throw the output away |
| `<` | Feed a file in as input |

```bat
dir C:\Lab\Logs > C:\Lab\Reports\logs-list.txt
echo Checked %DATE% %TIME% >> C:\Lab\Reports\logs-list.txt
dir C:\NoSuchFolder 2> C:\Lab\Reports\errors.txt
robocopy C:\Lab\Source C:\Lab\Copy /E > C:\Lab\Reports\copy.txt 2>&1
ping LAB-WEB01 > nul
```

### Pipes: one command's output into the next

`|` sends one command's output into the next command as text:

```bat
type C:\Lab\Logs\app.log | findstr /i "error" | find /c /v ""
ipconfig /all | findstr /i "IPv4 DNS"
tasklist | findstr /i "w3wp"
dir /b C:\Lab\Logs | sort /r
```

`find /c /v ""` is an old trick: it counts lines that don't match "nothing", which is every line. `sort` sorts lines, `/r` reverses.

!!! note "More than one way"
    To count error lines in one file: `find /c /i "error" app.log` counts them directly; `findstr /i "error" app.log | find /c /v ""` counts the output of a richer search. Use the first for a simple word and the second when you need `findstr`'s phrases or patterns.

!!! warning "Security"
    Logs and config files can hold user names, connection strings and sometimes passwords. When you save search results to attach to a ticket, read them first and remove anything sensitive.

## Try it

These read files and write only to your temp folder.

```bat
ipconfig /all | findstr /i "host IPv4 DNS"
findstr /s /i /m "localhost" C:\Windows\System32\drivers\etc\*
dir /b C:\Windows\*.exe | sort /r | more
dir C:\NoSuchFolder > %TEMP%\out.txt 2>&1
type %TEMP%\out.txt
```

## Example

Count the error lines in every log file in a folder, one line per file, and save the result. `find /c` already prints `---------- FILE: count` for each file it searches; this tidies the output and keeps only files with errors.

```bat
rem Count lines containing "error" (any case) in each log file.
rem find prints "---------- C:\Lab\Logs\app.log: 12" for each file.
rem findstr /v ": 0$" drops the files with no errors.
find /c /i "error" C:\Lab\Logs\*.log | findstr /v /r ": 0$" > C:\Lab\Reports\error-counts.txt
type C:\Lab\Reports\error-counts.txt
```

## Lab

1. Show the first page of a log file in `C:\Lab\Logs`, then jump to line 50.
2. Find every line containing "error" or "warn" in that log, ignoring case, with line numbers.
3. List the names of all files under `C:\Lab\Source` that mention `LAB-SQL01`.
4. Count the error lines per log file and save them to `C:\Lab\Reports\error-counts.txt`, without the files that have none.
5. Run a command that fails, and save both its output and its error message in one file.
6. Look at your saved files. Is there anything in them you wouldn't paste into a ticket?

## Check yourself

1. What's the difference between `findstr "access denied"` and `findstr /c:"access denied"`?

    ??? question "Answer"
        Without `/c:` the space means "or", so it matches lines with either word. `/c:` matches the exact phrase.

2. What does `2>&1` do?

    ??? question "Answer"
        It sends error messages (stream 2) to the same place as normal output (stream 1), so both end up in the same file or pipe.

3. How do you list only the names of files that contain a word, across a whole folder tree?

    ??? question "Answer"
        `findstr /s /i /m "word" C:\Folder\*`.

4. Why might `findstr /r "[0-9]+"` not do what you expect?

    ??? question "Answer"
        `findstr` doesn't support `+`. Use `[0-9][0-9]*` for "one or more digits", or switch to PowerShell's `Select-String` for full regular expressions.
