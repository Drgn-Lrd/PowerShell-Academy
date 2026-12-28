# Day 15: Packages, pip and virtual environments

**Goal:** know what the standard library already does, install packages with `pip` into a virtual environment, record them in `requirements.txt`, and check a package before you trust it.

**Time:** about 20 minutes reading, 30 minutes lab.

## Read

### Batteries included

Everything you've used so far (`csv`, `json`, `re`, `pathlib`, `subprocess`, `argparse`) comes with Python: the **standard library**. Before you install anything, check whether it's already there; the documentation's [library index](https://docs.python.org/3/library/) lists every module.

### Packages and PyPI

A **package** is code someone else wrote and shared. The **Python Package Index**, PyPI, at [pypi.org](https://pypi.org), holds hundreds of thousands of them. `pip`, which comes with Python, downloads and installs them:

```text
py -m pip install requests
py -m pip list
py -m pip show requests
py -m pip uninstall requests
```

Run pip as `py -m pip` rather than plain `pip`, so you're sure which Python it installs into.

### Virtual environments

Installing everything into the one Python on a machine causes trouble: two scripts need different versions of the same package, or an upgrade for one breaks another. A **virtual environment** is a folder with its own copy of Python's package area, made for one project:

```text
cd C:\Lab\pingcheck
py -m venv .venv
.venv\Scripts\Activate.ps1          (PowerShell; in Command Prompt: .venv\Scripts\activate.bat)
python -m pip install requests
deactivate
```

- While it's **activated**, the prompt starts with `(.venv)`, and `python` and `pip` mean the ones in `.venv`.
- You don't have to activate it to use it: `.venv\Scripts\python.exe script.py` runs the script with that environment's packages. That's the form to use in Task Scheduler.
- If PowerShell refuses `Activate.ps1` because of its execution policy, use the full path to `python.exe` instead of changing the policy.
- A virtual environment can't be copied to another machine or folder. Rebuild it from `requirements.txt`.

### requirements.txt

```text
python -m pip freeze > requirements.txt
```

`freeze` writes every installed package with its exact version:

```text
certifi==2026.11.4
charset-normalizer==3.4.4
idna==3.11
requests==2.34.2
urllib3==2.6.3
```

On another machine, `python -m pip install -r requirements.txt` installs exactly those versions. Keep `requirements.txt` beside the script and in source control; leave `.venv` out.

### Approved sources and offline machines

Servers on a closed network often can't reach pypi.org, and many organizations only allow packages from an approved list or an internal mirror. pip can use one:

```text
python -m pip install --index-url https://pypi.mirror.lab.local/simple requests
```

For a machine with no network at all, download the files on a connected machine, carry them over, and install from the folder:

```text
python -m pip download -r requirements.txt -d wheels
python -m pip install --no-index --find-links wheels -r requirements.txt
```

The connected machine should run the same Python version and Windows, because some packages ship different files for each.

### Checking a package before you install it

A package's code runs with your permissions, and installing it can run code too. Before installing something new:

- **Spelling:** attackers publish look-alike names (`reqeusts`, `python-requests`) hoping for a typo.
- **The project page on PyPI:** who maintains it, when it was last released, and where its source code is.
- **Popularity and age:** a package used by many projects for years is a safer bet than one published last week.
- **Dependencies:** `pip show` lists what else it pulls in. Each one is another package to trust.
- **Your organization's list:** if there's an approved list, use it, and ask before adding to it.

!!! tip "Coming from PowerShell"
    PyPI is the PowerShell Gallery, `pip install` is `Install-Module` (or `Install-PSResource`), and `pip freeze` is like listing `Get-InstalledModule`. PowerShell has no virtual environments; modules are installed per user or for everyone. `-m venv` is closer to keeping a script's modules in a folder beside it.

!!! note "More than one way"
    `venv` and `pip` come with Python and are enough for scripts. `pipx` installs command-line tools (like `ruff` on Day 19) each in their own environment. `uv` is a much faster replacement for `pip` and `venv` together, worth a look once these make sense. Whichever you use, the idea is the same: one environment per project, with its versions written down.

!!! warning "Security"
    Never run `pip install` as an administrator into the system's Python on a server, and never install a package because a web page, a chat message or an email told you to. Install into a virtual environment, from your approved source, after the checks above. When a package is no longer needed, remove it.

## Try it

```text
cd C:\Lab
mkdir venvtry
cd venvtry
py -m venv .venv
.venv\Scripts\python.exe -c "import sys; print(sys.prefix)"
.venv\Scripts\python.exe -m pip list
```

`sys.prefix` shows the environment's own folder, and `pip list` shows only `pip` itself: a clean start.

## Example

A script that lists the packages in the environment that runs it and compares them with `requirements.txt`, so you can see what's installed but not recorded, and what's recorded but missing or at another version:

```python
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
```

`importlib.metadata` reads what pip installed, without running pip.

## Lab

1. Make a virtual environment in a new folder and run the example with its `python.exe`. What does it list?
2. Install one package your organization approves (if you're not sure, `requests`, which Day 16 uses, is very widely used) and run the example again. How many packages did that one install bring in?
3. Run `python -m pip freeze > requirements.txt`, then the example. Then edit one version number in `requirements.txt` and run it again.
4. Run the example with the system's `py` instead. How does the list differ from the environment's?
5. On a connected machine, `pip download` your `requirements.txt` into a `wheels` folder, then make a fresh environment and install from that folder with `--no-index`. This is how you'd get the script onto a closed network.

## Check yourself

1. What problem does a virtual environment solve?

    ??? question "Answer"
        It gives each project its own packages and versions, so installing or upgrading for one project can't break another.

2. How do you run a script with a virtual environment's packages without activating it?

    ??? question "Answer"
        Run it with that environment's Python: `.venv\Scripts\python.exe script.py`.

3. What does `pip freeze > requirements.txt` record, and how do you use it?

    ??? question "Answer"
        Every installed package with its exact version; `pip install -r requirements.txt` installs the same versions elsewhere.

4. Name two checks before installing a new package.

    ??? question "Answer"
        Any two of: the exact spelling, the PyPI page and its maintainers and source, how widely used and how old it is, what it depends on, and whether your organization approves it.
