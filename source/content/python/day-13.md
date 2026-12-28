# Day 13: Running other programs

**Goal:** run other programs from Python with `subprocess.run()`, capture what they print, check their exit codes, stop them with a timeout, and avoid the command injection trap.

**Time:** about 20 minutes reading, 30 minutes lab.

## Read

### Why run other programs

Python doesn't have to do everything itself. Windows already has tools that answer most questions: `ping`, `sc`, `ipconfig`, `nslookup`, and PowerShell itself. `subprocess` lets a Python script run them and read what they say.

### subprocess.run

```python
import subprocess

result = subprocess.run(["ping", "-n", "1", "LAB-WEB01"], capture_output=True, text=True, timeout=10)
print(result.returncode)     # 0 if the program reported success
print(result.stdout)         # what it printed
print(result.stderr)         # what it printed as errors
```

- The command is a **list**: the program, then each argument as its own item. Python passes them exactly as written, with no quoting to get right.
- `capture_output=True` keeps the output in `result.stdout` and `result.stderr` instead of printing it.
- `text=True` gives you strings rather than bytes.
- `timeout=10` stops the program after 10 seconds and raises `subprocess.TimeoutExpired`.

### Checking the exit code

Most programs exit with 0 for success and something else for failure. Check `result.returncode` yourself, or pass `check=True` to have Python raise `subprocess.CalledProcessError` on any non-zero code:

```python
try:
    subprocess.run(["sc", "query", "W3SVC"], capture_output=True, text=True, check=True, timeout=10)
except subprocess.CalledProcessError as e:
    print(f"sc failed with code {e.returncode}: {e.stdout.strip()}")
except FileNotFoundError:
    print("sc.exe isn't on this machine")
```

`FileNotFoundError` means the program itself wasn't found.

### Reading what came back

```python
r = subprocess.run(["sc", "query", "W3SVC"], capture_output=True, text=True, timeout=10)
running = "RUNNING" in r.stdout
```

Searching the text works, but it depends on the program's wording, which can change between versions and languages. Prefer an exit code, or a program that can give structured output.

### Calling PowerShell

PowerShell can hand back JSON, which Python reads without any text matching:

```python
import json

cmd = "Get-Service W3SVC, MSSQLSERVER -ErrorAction SilentlyContinue | Select-Object Name, Status | ConvertTo-Json"
r = subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", cmd],
                   capture_output=True, text=True, timeout=30)
services = json.loads(r.stdout)
```

`-NoProfile` skips the user's profile so the result is the same for everyone; `-NonInteractive` stops it waiting for input that will never come. With one service, `ConvertTo-Json` returns an object instead of a list, so check `isinstance(services, dict)`. A `Status` comes back as a number unless you add `@{n='Status';e={"$($_.Status)"}}` to the `Select-Object`.

### shell=True and command injection

`subprocess.run("ping -n 1 " + server, shell=True)` passes one string to the command shell to interpret. If `server` came from a file or a person, a value like `LAB-WEB01 & del /q C:\Lab\*` runs a second command. With a list and no `shell=True`, the same value is just one strange server name that `ping` can't find.

!!! tip "Coming from PowerShell"
    `subprocess.run([...])` is `& ping -n 1 LAB-WEB01` with `$LASTEXITCODE` afterwards. PowerShell turns a program's output into lines of text you can pipe; Python gives you one string in `result.stdout`, and `.splitlines()` turns it into lines.

!!! note "More than one way"
    To check whether a server answers, you can run `ping` (simple, but ICMP may be blocked by a firewall), connect to the port you care about with Python's `socket` module (tests the real service: Day 20 does this), or ask PowerShell's `Test-NetConnection` and read the JSON. When Python can do the job itself, that's usually more reliable than reading another program's text.

!!! warning "Security"
    Don't use `shell=True` with anything that came from outside your script: a file, an argument, a web service. Pass a list. If you really need a shell feature, build the list from checked values, and check server names against a pattern such as `^[A-Za-z0-9.-]+$` before using them.

## Try it

```pycon
>>> import subprocess, sys
>>> r = subprocess.run([sys.executable, "-c", "print('hello'); import sys; sys.exit(3)"], capture_output=True, text=True)
>>> r.returncode, r.stdout
(3, 'hello\n')
>>> subprocess.run([sys.executable, "-c", "import time; time.sleep(5)"], timeout=1)
Traceback (most recent call last):
  ...
subprocess.TimeoutExpired: Command '[...]' timed out after 1 seconds
```

`sys.executable` is the Python running your script, so this works on any machine.

## Example

Ping every server in `servers.txt` and report which answered, with a timeout for each, a check on every name, and an exit code for "something didn't answer":

```python
# pingcheck.py - ping each server in servers.txt once and report which answered.
import platform
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).parent
SAFE_NAME = re.compile(r"^[A-Za-z0-9.-]+$")


def ping_command(server):
    """Build a one-ping command for this operating system."""
    if platform.system() == "Windows":
        return ["ping", "-n", "1", "-w", "1000", server]   # 1 ping, wait 1000 ms
    return ["ping", "-c", "1", "-W", "1", server]          # Linux: 1 ping, wait 1 s


def answers(server):
    """Return True if the server answered one ping."""
    try:
        r = subprocess.run(ping_command(server), capture_output=True, text=True, timeout=5, check=False)
    except subprocess.TimeoutExpired:
        return False
    return r.returncode == 0 and "TTL=" in r.stdout.upper()


def main():
    servers = [line.strip() for line in (HERE / "servers.txt").read_text(encoding="utf-8").splitlines()
               if line.strip() and not line.startswith("#")]
    down = 0
    for server in servers:
        if not SAFE_NAME.match(server):
            print(f"{server!r:<12} SKIPPED: not a valid server name")
            down += 1
            continue
        ok = answers(server)
        down += not ok
        print(f"{server:<12} {'answered' if ok else 'NO ANSWER'}")
    print(f"{len(servers) - down} of {len(servers)} answered")
    return 1 if down else 0


if __name__ == "__main__":
    sys.exit(main())
```

- On Windows, `ping` can exit with 0 even when the reply is "Destination host unreachable" from a router, so the script also checks for `TTL=` in the reply, as Command Prompt's Day 9 did.
- `down += not ok` adds 1 when `ok` is `False`, because `True` counts as 1 in arithmetic.

## Lab

1. Make `servers.txt` next to the script with your lab machine's name, `127.0.0.1`, `192.0.2.1` (a test address that never answers) and `LAB-FAKE99`. Run the example and check the exit code.
2. Add a line `LAB-WEB01 & echo hacked` to `servers.txt`. What does the script do with it? Explain why it would be dangerous with `shell=True` and a string.
3. Add a column with the time each ping took, measured with `time.perf_counter()` around `subprocess.run`.
4. Write a function `service_state(name)` that runs `sc query <name>` and returns `"RUNNING"`, `"STOPPED"` or `"NOT FOUND"` (sc exits with 1060 for a service that doesn't exist). Try it with `Spooler` and `NoSuchService`.
5. Rewrite `service_state` to call PowerShell's `Get-Service` with `ConvertTo-Json`, as in Read. Which version would you trust on a server set to another language?

## Check yourself

1. Why pass the command as a list rather than one string?

    ??? question "Answer"
        Each argument goes to the program exactly as written, with no shell interpreting it, so odd values can't run extra commands and there's no quoting to get right.

2. What does `timeout=5` do?

    ??? question "Answer"
        Stops the program after 5 seconds and raises `subprocess.TimeoutExpired`.

3. What does `check=True` change?

    ??? question "Answer"
        A non-zero exit code raises `subprocess.CalledProcessError` instead of just being stored in `returncode`.

4. Why ask PowerShell for JSON instead of reading its normal output?

    ??? question "Answer"
        JSON is structured, so `json.loads` reads it reliably; formatted text can change with versions, window width and language.
