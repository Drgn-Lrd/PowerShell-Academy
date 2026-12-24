# Command Prompt: the Windows command line

**Tools:** `cmd.exe`, the Command Prompt that has shipped with every version of Windows, and the classic tools that run in it: `dir`, `robocopy`, `findstr`, `ipconfig`, `netstat`, `sc`, `icacls`, `schtasks` and batch files.

**By the end:** you can find your way around any Windows machine from Command Prompt, copy and search files, troubleshoot the network, check services and permissions, read and write batch files, and know when to reach for PowerShell instead.

Self-paced, ten lessons of about 40 minutes. No PowerShell needed first, though the last lesson connects the two. Every server and address in the labs is made up.

## Day 1: Command Prompt, and why you'll still meet it
- **Covers:** what `cmd.exe` is next to PowerShell and Windows Terminal; reading the prompt; getting help with `/?` and `help`; where cmd still turns up (recovery and setup screens, Server Core first boot, old batch files, scheduled tasks, vendor install notes); running it as administrator.
- **Lab:** open Command Prompt three ways, run as administrator once, and use `/?` to find out what `dir /o:-d` does before you run it.

## Day 2: Finding your way around
- **Covers:** `cd`, drive letters, `dir` and its switches (`/s`, `/b`, `/a`, `/o`), `tree`, paths with spaces in quotes, wildcards, Tab completion, command history (arrow keys, F7), `cls` and `pushd`/`popd`.
- **Lab:** find the five newest log files under `C:\Lab\Logs`, list every `.config` file under a folder tree, and get back to where you started with `popd`.

## Day 3: Files and folders
- **Covers:** `mkdir`, `copy`, `move`, `ren`, `del`, `rd`, `attrib`, `xcopy`, and `robocopy` for real copying jobs: `/E`, `/MIR`, `/L` to preview, retries, logs and exit codes.
- **Lab:** back up a folder with `robocopy`, preview a mirror with `/L` first, and explain from the log what it would have deleted.

## Day 4: Reading and searching text
- **Covers:** `type` and `more`, `find` and `findstr` (case, whole words, regular expressions, searching many files), `sort`, redirection (`>`, `>>`, `2>`, `2>&1`, `nul`) and pipes.
- **Lab:** find every error line in a folder of logs, count them per file, and save the result to a text file without the noise.

## Day 5: Network troubleshooting
- **Covers:** `ipconfig` (`/all`, `/flushdns`, `/displaydns`), `ping`, `tracert`, `pathping`, `nslookup`, `netstat -ano` and matching a port to a process, `arp -a`, `route print`, and `curl.exe` for a quick web check.
- **Lab:** work out why a lab server name doesn't resolve, find what's listening on port 443, and check a site answers, writing down each command and what it proved.

## Day 6: System info, processes and services
- **Covers:** `hostname`, `whoami /all`, `systeminfo`, `ver`, `tasklist` and `taskkill`, `sc query`, `sc qc`, `sc config`, `net start` and `net stop`, `shutdown /r /t`, and why `wmic` is going away.
- **Lab:** list a service's settings, change its startup type on the lab machine, and find which process is using the most memory.

## Day 7: Users, shares and permissions
- **Covers:** `net user`, `net localgroup`, `net use`, `net share`, `icacls` to read and change permissions (inheritance, grants and removals), `takeown`, and saving and restoring permissions.
- **Lab:** read the permissions on a lab folder, grant a lab group read access, save the permissions to a file and restore them.

## Day 8: Batch files, part 1
- **Covers:** `@echo off`, `rem` and `::`, variables with `set` and `%VAR%`, arguments `%1` to `%9` and `%~dp0`, `if`, `if exist`, `if errorlevel`, `goto` and labels, `call`, `pause`, and why batch files break on spaces.
- **Lab:** write a batch file that takes a folder as an argument, checks it exists, copies it with `robocopy` and reports success or failure from the exit code.

## Day 9: Batch files, part 2
- **Covers:** `for` loops over files, folders, numbers (`/l`) and the lines of a file or a command (`/f` with `tokens` and `delims`), `setlocal`, delayed expansion and `!var!`, logging with timestamps, and `exit /b` codes for Task Scheduler.
- **Lab:** write a batch file that pings every server in `servers.txt` and logs which ones answered, with the date and time.

## Day 10: From Command Prompt to PowerShell
- **Covers:** reading someone else's batch file line by line, running cmd tools from PowerShell and back, rewriting a batch file in PowerShell, `schtasks` for scheduled jobs, and when cmd is still the right tool.
- **Lab:** take the Day 9 batch file, rewrite it in PowerShell, and compare the two for readability and error handling.
