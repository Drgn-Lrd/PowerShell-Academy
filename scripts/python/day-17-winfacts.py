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
