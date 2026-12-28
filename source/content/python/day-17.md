# Day 17: Python and Windows

**Goal:** read environment variables and the registry from Python, get service states and event log entries through Windows' own tools, handle Windows paths and permissions, and decide when PowerShell is the better tool.

**Time:** about 25 minutes reading, 25 minutes lab.

## Read

### Environment variables

`os.environ` is a dictionary of the process's environment variables:

```python
import os

print(os.environ["COMPUTERNAME"])               # a KeyError if it isn't set
print(os.environ.get("USERDOMAIN", "none"))     # a default instead
print(os.environ["PATH"].split(os.pathsep))     # PATH as a list of folders
```

Names aren't case-sensitive on Windows, as in PowerShell's `$env:`. Setting `os.environ["X"] = "1"` changes it for this script and any program it starts, not for Windows as a whole.

### Reading the registry with winreg

`winreg` comes with Python on Windows. Open a key, read values, close it:

```python
import winreg

path = r"SOFTWARE\Microsoft\Windows NT\CurrentVersion"
with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, path) as key:
    product, _ = winreg.QueryValueEx(key, "ProductName")
    build, _ = winreg.QueryValueEx(key, "CurrentBuild")
print(product, build)
```

- `QueryValueEx` returns the value and its type; the `_` throws the type away.
- A missing value raises `FileNotFoundError`.
- Opening a key reads it by default. Writing needs `winreg.KEY_SET_VALUE` and, under `HKEY_LOCAL_MACHINE`, an elevated window.
- `ProductName` says "Windows 10" even on Windows 11, for compatibility. The build number tells them apart: 22000 and up is Windows 11, and Windows Server 2022 is 20348.

### Services and event logs

Python has no built-in module for services or event logs. The `pywin32` package can reach them, but for reading, asking Windows' own tools (Day 13) is simpler and needs nothing installed:

```python
import json, subprocess

def powershell_json(command, timeout=60):
    """Run a PowerShell command that ends in ConvertTo-Json and return the parsed result."""
    r = subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", command],
                       capture_output=True, text=True, timeout=timeout, check=False)
    if r.returncode != 0:
        raise RuntimeError(r.stderr.strip() or f"PowerShell exited with {r.returncode}")
    return json.loads(r.stdout) if r.stdout.strip() else []

events = powershell_json(
    "ConvertTo-Json -Depth 2 -InputObject @(Get-WinEvent -FilterHashtable @{LogName='System'; Level=2} "
    "-MaxEvents 5 -ErrorAction SilentlyContinue | Select-Object TimeCreated, Id, ProviderName, Message)")
```

`ConvertTo-Json -InputObject @(...)` always returns a list, even for one item, so the Python side doesn't need two cases.

### Paths and permissions

- Use `pathlib.Path`, and raw strings for Windows paths: `Path(r"C:\Lab\Logs")`. In a normal string, `"C:\new"` contains a newline character.
- `Path.home()` is the user's profile folder. `os.environ["ProgramData"]` and `os.environ["TEMP"]` find the others without hard-coding drive letters.
- `PermissionError` is what you get for a file you can't read or one another program has locked (Day 10). Python can't change NTFS permissions on its own; `icacls` (Command Prompt, Day 7) or PowerShell's `Get-Acl`/`Set-Acl` can.
- To check whether the script is running elevated: `ctypes.windll.shell32.IsUserAnAdmin()` returns 1 or 0.

### Python or PowerShell?

| Job | Better fit |
| --- | --- |
| Services, event logs, IIS, Active Directory, certificates in the store, remoting | **PowerShell**: built in, and Windows hands it real objects |
| Text, logs, CSV and JSON wrangling, calculations | Either; Python is often shorter and faster |
| Web APIs, data work, anything that also runs on Linux | **Python** |
| A tool many Windows admins will maintain | **PowerShell**: they already read it |

Mixing them is normal: Python can call PowerShell for the Windows parts, and PowerShell can run a Python script and read its JSON.

!!! tip "Coming from PowerShell"
    `os.environ["X"]` is `$env:X`, `winreg.QueryValueEx` is `Get-ItemPropertyValue`, and `HKEY_LOCAL_MACHINE` is `HKLM:`. PowerShell treats the registry as a drive you can `cd` into; Python opens one key at a time.

!!! note "More than one way"
    To read a service's state you can parse `sc query` (no dependencies, but text in the system's language), call `Get-Service` through PowerShell and read JSON (reliable, slower to start), or use `pywin32`'s `win32serviceutil.QueryServiceStatus` (fast and native, but a package to install and approve). For an occasional check, the PowerShell route is the easiest to read.

!!! warning "Security"
    Read the registry freely, but write to it only when you mean to, under `HKEY_CURRENT_USER` where possible, after exporting the key with `reg export` so you can put it back. A script that changes `HKEY_LOCAL_MACHINE` affects every user and every service on the machine.

## Try it

On your Windows lab machine:

```pycon
>>> import os, winreg
>>> os.environ["COMPUTERNAME"], os.environ["USERNAME"]
('LAB-WEB01', 'Test')
>>> with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows NT\CurrentVersion") as k:
...     winreg.QueryValueEx(k, "CurrentBuild")
...
('20348', 1)
```

Your names and build will differ. The `1` is the value's type, `REG_SZ` (a string).

## Example

First make a lab value to read, in PowerShell (no elevation needed):

```powershell
New-Item -Path 'HKCU:\Software\LabAcademy' -Force | Out-Null
Set-ItemProperty -Path 'HKCU:\Software\LabAcademy' -Name 'Environment' -Value 'Lab'
```

Then this script gathers facts about the machine: some through Python, some through PowerShell:

```python
# winfacts.py - Windows facts from Python: environment, registry, services and recent errors.
import json
import os
import subprocess
import sys

if sys.platform != "win32":
    sys.exit("winfacts.py reads the Windows registry and services, so it only runs on Windows.")

import ctypes
import winreg


def reg_value(hive, path, name, default=None):
    """Read one registry value, or return default if the key or value isn't there."""
    try:
        with winreg.OpenKey(hive, path) as key:
            return winreg.QueryValueEx(key, name)[0]
    except FileNotFoundError:
        return default


def powershell_json(command, timeout=60):
    """Run a PowerShell command that ends in ConvertTo-Json and return the parsed result."""
    r = subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", command],
                       capture_output=True, text=True, timeout=timeout, check=False)
    if r.returncode != 0:
        raise RuntimeError(r.stderr.strip() or f"PowerShell exited with {r.returncode}")
    return json.loads(r.stdout) if r.stdout.strip() else []


def main():
    nt = r"SOFTWARE\Microsoft\Windows NT\CurrentVersion"
    build = reg_value(winreg.HKEY_LOCAL_MACHINE, nt, "CurrentBuild", "?")
    print(f"Computer:     {os.environ.get('COMPUTERNAME')}  (user {os.environ.get('USERNAME')})")
    print(f"Windows:      {reg_value(winreg.HKEY_LOCAL_MACHINE, nt, 'ProductName')}, build {build}")
    print(f"Elevated:     {'yes' if ctypes.windll.shell32.IsUserAnAdmin() else 'no'}")
    env = reg_value(winreg.HKEY_CURRENT_USER, r"Software\LabAcademy", "Environment", "not set")
    print(f"Lab setting:  {env}")

    services = powershell_json(
        "ConvertTo-Json -InputObject @(Get-Service -Name W3SVC, MSSQLSERVER, Spooler "
        "-ErrorAction SilentlyContinue | Select-Object Name, @{n='Status';e={\"$($_.Status)\"}})")
    print("Services:")
    for s in services:
        print(f"  {s['Name']:<12} {s['Status']}")

    errors = powershell_json(
        "ConvertTo-Json -InputObject @(Get-WinEvent -FilterHashtable @{LogName='System'; Level=2} "
        "-MaxEvents 3 -ErrorAction SilentlyContinue | Select-Object @{n='Time';e={$_.TimeCreated.ToString('s')}}, "
        "Id, ProviderName)")
    print("Latest System errors:" if errors else "No errors in the System log.")
    for e in errors:
        print(f"  {e['Time']}  {e['Id']:>5}  {e['ProviderName']}")


if __name__ == "__main__":
    main()
```

- A service that doesn't exist is simply left out, because of `-ErrorAction SilentlyContinue`.
- `"$($_.Status)"` turns the status into text like `Running`; otherwise Windows PowerShell sends a number.
- The imports of `ctypes` and `winreg` come after the Windows check, so the script stops with a clear message on another system instead of an import error.

## Lab

1. Make the lab registry value, then run the example. Change the value to `Test` and run it again.
2. Add `UBR` (the update build revision, the number after the dot in `20348.2849`) from the same registry key, and print the full build.
3. Add `Get-Service` for one service that doesn't exist on your machine. Is it reported? Change the script so missing services are listed as `not installed`.
4. Write the same report in PowerShell. Count the lines of each. Which parts were easier in which language?
5. Delete the lab key when you're done: `Remove-Item 'HKCU:\Software\LabAcademy'`.

## Check yourself

1. How do you read an environment variable with a default?

    ??? question "Answer"
        `os.environ.get("NAME", "default")`.

2. What does `winreg.QueryValueEx` return?

    ??? question "Answer"
        A tuple of the value and its registry type, like `('20348', 1)`.

3. Why ask PowerShell for service states instead of reading `sc query` text?

    ??? question "Answer"
        `ConvertTo-Json` gives structured data that doesn't change with the system's language or the tool's wording.

4. Name one job where PowerShell is the better fit, and one where Python is.

    ??? question "Answer"
        PowerShell: services, event logs, IIS, Active Directory, the certificate store or remoting. Python: web APIs, heavy text or data work, or something that also has to run on Linux.
