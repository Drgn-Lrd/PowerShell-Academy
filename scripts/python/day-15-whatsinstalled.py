# whatsinstalled.py - compare the installed packages with requirements.txt.
#   .venv\Scripts\python.exe whatsinstalled.py
import re
import sys
from importlib import metadata
from pathlib import Path

HERE = Path(__file__).parent


def normalize(name):
    """Package names ignore case, and treat -, _ and . the same."""
    return re.sub(r"[-_.]+", "-", name).lower()


def installed():
    """Return {name: version} for every package in this environment."""
    return {normalize(d.metadata["Name"]): d.version for d in metadata.distributions()}


def required(path):
    """Return {name: version} from a requirements file's name==version lines."""
    wanted = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.split("#")[0].strip()
        if "==" in line:
            name, version = line.split("==", 1)
            wanted[normalize(name)] = version.strip()
    return wanted


def main():
    print(f"Python {sys.version.split()[0]} at {sys.prefix}")
    have = installed()
    req_file = HERE / "requirements.txt"
    if not req_file.exists():
        for name in sorted(have):
            print(f"  {name}=={have[name]}")
        print("No requirements.txt beside this script, so that's everything installed.")
        return 0

    want = required(req_file)
    problems = 0
    for name in sorted(want):
        if name not in have:
            print(f"  MISSING      {name}=={want[name]}")
            problems += 1
        elif have[name] != want[name]:
            print(f"  DIFFERENT    {name}: installed {have[name]}, requirements.txt says {want[name]}")
            problems += 1
    for name in sorted(set(have) - set(want) - {"pip", "setuptools"}):
        print(f"  NOT RECORDED {name}=={have[name]}")
    print("Matches requirements.txt" if problems == 0 else f"{problems} difference(s)")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
