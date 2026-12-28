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
