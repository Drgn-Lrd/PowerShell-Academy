# Day 6: System info, processes and services

**Goal:** find out what a machine is and who you are on it, see what's running and stop what shouldn't be, and read and change Windows services from the command line.

**Time:** about 20 minutes reading, 25 minutes lab.

## Read

### Who and where am I?

```bat
hostname
whoami
whoami /groups
whoami /priv
ver
systeminfo
systeminfo | findstr /b /c:"OS Name" /c:"OS Version" /c:"System Boot Time"
```

- `whoami /groups` lists your groups; look for `BUILTIN\Administrators` and the line **Mandatory Label\High Mandatory Level**, which means this window is running as administrator. **Medium** means it isn't, even if your account is an admin.
- `ver` prints the Windows version in one line. `systeminfo` prints much more: the OS, the last boot time, memory, and the installed updates (hotfixes). It takes a few seconds.
- `systeminfo /s LAB-WEB01` asks another server, if you're an admin there.

### Processes: tasklist and taskkill

```bat
tasklist
tasklist /fi "imagename eq w3wp.exe"
tasklist /fi "memusage gt 200000"
tasklist /svc /fi "imagename eq svchost.exe"
tasklist /s LAB-WEB01
```

`/fi` filters: by name, by PID, by status, or by memory use in **KB** (`gt 200000` means more than about 200 MB). `/svc` shows which services run inside each process, which explains the many copies of `svchost.exe`.

```bat
taskkill /pid 4321
taskkill /im notepad.exe
taskkill /im notepad.exe /f
taskkill /pid 4321 /t /f
```

Without `/f`, `taskkill` asks the program to close, the way clicking the X does. `/f` forces it, with no chance to save. `/t` also ends any programs it started.

!!! warning "Security"
    On a server, find out what a process is before you kill it: `tasklist /svc` and `tasklist /v` show which service and which account it belongs to. Ending the wrong `svchost.exe` or a database process can take a service down for everyone. If it's part of a service, stop the service instead.

### Services: sc and net

Two tools manage services. `net` is short and friendly; `sc` (Service Control) does everything.

```bat
net start
net start W3SVC
net stop W3SVC
sc query W3SVC
sc query state= all | findstr /i "SERVICE_NAME STATE"
sc qc W3SVC
sc \\LAB-WEB02 query RemoteRegistry
```

- `net start` with no name lists the running services. With a name, it starts one and waits until it's running.
- `sc query` shows the state; `sc qc` (query config) shows the startup type, the program and the account it runs as.
- `sc \\LAB-WEB02 ...` asks another server.

A service has two names: the short **service name** (`W3SVC`) and the **display name** ("World Wide Web Publishing Service"). `sc` wants the service name.

### Changing the startup type

```bat
sc config RemoteRegistry start= demand
sc config RemoteRegistry start= auto
sc config RemoteRegistry start= disabled
```

The space after `start=` is **required**: `start=auto` without it fails with a confusing usage message. `demand` is Manual, `auto` is Automatic, and `delayed-auto` is Automatic (Delayed Start).

### Restarting the machine

```bat
shutdown /r /t 300 /c "Restart for KB5035857, ticket 4821"
shutdown /a
shutdown /r /m \\LAB-WEB02 /t 60 /c "Patch window restart"
```

`/r` restarts, `/t 300` waits five minutes and warns signed-in users, `/c` is the message they see, and `/a` aborts a restart that's still counting down. `/m` targets another server.

### wmic is going away

Older scripts use `wmic` (`wmic os get caption`, `wmic process list`). Microsoft has deprecated it: on newer versions of Windows it's an optional feature that's turned off, and it's being removed. Use `tasklist`, `sc`, `systeminfo`, or PowerShell's `Get-CimInstance` instead.

!!! tip "Coming from PowerShell"
    `Get-Process` and `Stop-Process` match `tasklist` and `taskkill`; `Get-Service`, `Start-Service` and `Set-Service -StartupType` match `sc` and `net start`. PowerShell gives you objects to sort and filter, which is why "the five processes using the most memory" is one line there and awkward here.

!!! note "More than one way"
    Starting a service: `net start W3SVC` waits until it's running and tells you; `sc start W3SVC` sends the request and returns at once with the state "START_PENDING". In a batch file that needs the service up before the next line, `net start` is the better choice.

## Try it

All read-only:

```bat
whoami /groups | findstr /i "Mandatory"
systeminfo | findstr /b /c:"OS Name" /c:"System Boot Time"
tasklist /fi "memusage gt 100000"
sc query state= all | findstr /i "SERVICE_NAME" | find /c ":"
sc qc Spooler
```

The fourth line counts the services on the machine.

## Example

A quick "what is this server?" report, saved for a ticket:

```bat
@echo off
rem server-facts.bat  -  who, what and what's running, saved to a file
set OUT=C:\Lab\Reports\facts-%COMPUTERNAME%.txt
echo Server facts for %COMPUTERNAME%, taken %DATE% %TIME% by %USERNAME% > "%OUT%"
echo --- Windows >> "%OUT%"
systeminfo | findstr /b /c:"OS Name" /c:"OS Version" /c:"System Boot Time" >> "%OUT%"
echo --- Processes over 200 MB >> "%OUT%"
tasklist /fi "memusage gt 200000" >> "%OUT%"
echo --- Web and remote registry services >> "%OUT%"
sc query W3SVC >> "%OUT%" 2>&1
sc qc RemoteRegistry >> "%OUT%" 2>&1
type "%OUT%"
```

The quotes around `"%OUT%"` keep it working if the path ever has a space in it (Day 8).

## Lab

1. Check whether your Command Prompt window is running as administrator, from `whoami /groups`.
2. Find the lab machine's last boot time and OS version with `systeminfo` and `findstr`.
3. List the processes using more than 100 MB. Which uses the most?
4. Read the Print Spooler service's settings with `sc qc Spooler`: startup type, program and account.
5. On the lab machine, as administrator, change the Spooler's startup type to Manual (`demand`), check it with `sc qc`, then set it back to what it was.
6. Start a restart with a 10-minute timer and a message, then abort it with `shutdown /a`. (Lab machine only.)
7. Write the ticket note for step 5: the service, the setting before and after, and the commands you used.

## Check yourself

1. How do you tell from the command line whether your window is running as administrator?

    ??? question "Answer"
        `whoami /groups` shows Mandatory Label\High Mandatory Level for an administrator window, Medium otherwise.

2. What's the difference between `taskkill /im app.exe` and `taskkill /im app.exe /f`?

    ??? question "Answer"
        Without `/f` it asks the program to close, as the X button does; `/f` ends it at once, with no chance to save.

3. Why does `sc config RemoteRegistry start=auto` fail?

    ??? question "Answer"
        `sc` needs a space after the equals sign: `start= auto`.

4. Why should you stop using `wmic` in new scripts?

    ??? question "Answer"
        Microsoft has deprecated it, it's off by default on newer Windows, and it's being removed. Use `tasklist`, `sc`, `systeminfo` or PowerShell's `Get-CimInstance`.
