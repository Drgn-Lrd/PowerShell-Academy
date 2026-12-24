# Python for Windows admins

**Tools:** Python 3 from python.org, the `py` launcher, the standard library, `pip` and virtual environments, and Visual Studio Code. Everything runs on a Windows lab machine.

**By the end:** you can read and write Python scripts that work with files, folders, CSV, JSON, logs, other programs and web APIs, handle errors properly, package a script so others can run it, and know when Python is a better fit than PowerShell.

A month of lunches: twenty lessons of about 40 minutes. No programming needed first, though PowerShell experience helps and the lessons point out where the two differ. Every server and address in the labs is made up.

## Day 1: Why Python, and setting it up on Windows
- **Covers:** what Python is and where admins meet it; installing Python 3 from an approved source; the `py` launcher and `python` on the PATH; the interactive prompt (REPL); running a `.py` file; VS Code with the Python extension.
- **Lab:** install Python on the lab VM, check the version two ways, and run a one-line script from a file.

## Day 2: Values, variables and printing
- **Covers:** numbers, text and true/false values; variables; `print()` and f-strings; `input()`; turning text into numbers; comments; reading an error message.
- **Lab:** write a script that asks for a disk size and free space and prints the percent free, then break it on purpose and read the error.

## Day 3: Working with text
- **Covers:** string methods (`split`, `strip`, `lower`, `startswith`, `replace`, `join`), indexing and slicing, escape characters and raw strings for Windows paths, multi-line strings.
- **Lab:** pull the server name, date and status out of a log line, and build a clean report line from them.

## Day 4: Lists and loops
- **Covers:** lists, adding and removing items, `for` loops, `range()`, `len()`, `in`, sorting, `enumerate()`, and reading a list of servers from a file.
- **Lab:** read `servers.txt`, skip blank lines and comments, sort the names and print them numbered.

## Day 5: Decisions
- **Covers:** `if`, `elif` and `else`; comparison and logical operators; what counts as true; `while` loops; `break` and `continue`.
- **Lab:** sort a list of disks into OK, Warning and Critical by percent free, and stop early when a disk is critical.

## Day 6: Dictionaries and sets
- **Covers:** key-value dictionaries, looping over items, `get()` with a default, counting with a dictionary, sets for unique values and differences between lists.
- **Lab:** count log entries per status code, and find the servers that are in the inventory but missing from a scan list.

## Day 7: Functions
- **Covers:** `def`, parameters and defaults, keyword arguments, return values, docstrings, scope, and splitting a script into small functions.
- **Lab:** turn the Day 5 script into a function that returns a status, with a docstring, and call it for every disk.

## Day 8: Reading and writing files
- **Covers:** `open()` with `with`, reading lines, writing and appending, encodings (UTF-8 and the Windows default), and `pathlib.Path` for building paths.
- **Lab:** read a log file, write only its error lines to a new file, and make the script work from any folder.

## Day 9: Folders and file housekeeping
- **Covers:** `Path.glob` and `rglob`, `os.walk`, file sizes and ages, `shutil` to copy, move and delete, and a dry-run switch before anything is removed.
- **Lab:** find files older than 30 days under a lab folder, preview them, then move them to an archive folder.

## Day 10: Errors and exceptions
- **Covers:** reading a traceback, `try`, `except`, `else` and `finally`, catching the right exception, raising your own, and exit codes.
- **Lab:** make the Day 9 script carry on past a locked file, log what failed and exit with a non-zero code when anything did.

## Day 11: CSV and JSON
- **Covers:** the `csv` module (`DictReader`, `DictWriter`), the `json` module, converting between them, and pretty-printing.
- **Lab:** read a server inventory CSV, add a column, write it back, and save the same data as JSON.

## Day 12: Scripts with arguments
- **Covers:** `argparse` for switches, required and optional arguments and help text, `if __name__ == "__main__":`, and `sys.exit()`.
- **Lab:** give the Day 9 script `--path`, `--days` and `--dry-run` arguments with help, and run it from Task Scheduler's point of view.

## Day 13: Running other programs
- **Covers:** `subprocess.run()`, capturing output, checking return codes, timeouts, calling `ping`, `sc` and PowerShell from Python, and why `shell=True` with outside input is dangerous.
- **Lab:** ping every server in `servers.txt` from Python and report which answered, with a timeout.

## Day 14: Logs and regular expressions
- **Covers:** the `re` module, patterns for dates, IP addresses and status codes, named groups, and parsing IIS log lines.
- **Lab:** count IIS errors per page and per hour from a lab log file.

## Day 15: Packages, pip and virtual environments
- **Covers:** the standard library versus packages, `pip install`, `venv`, `requirements.txt`, installing from an internal mirror or approved source, and checking what a package is before installing it.
- **Lab:** create a virtual environment, install one approved package into it, and freeze the requirements.

## Day 16: Talking to web services
- **Covers:** HTTP requests with `urllib.request` and with `requests`, REST APIs that return JSON, headers and API keys kept out of the script, certificate checking, and timeouts.
- **Lab:** call a lab REST API, read the JSON, and report what it returns, with the key read from an environment variable.

## Day 17: Python and Windows
- **Covers:** environment variables, the registry with `winreg` (reading), services and event logs through PowerShell and `sc`, file paths and permissions, and where Python is a better or worse fit than PowerShell.
- **Lab:** read a value from the lab registry and a service's state, and decide which parts you'd have written in PowerShell instead.

## Day 18: Dates, times and scheduling
- **Covers:** `datetime` and `timedelta`, formatting and parsing dates, time zones and UTC, and running a Python script from Task Scheduler with the right working folder and logging.
- **Lab:** add timestamps to the Day 13 report and schedule it to run daily on the lab VM.

## Day 19: Readable, tested code
- **Covers:** type hints, `pytest` basics, `black` and `ruff` for formatting and checks, and writing a README for a script.
- **Lab:** write three tests for the Day 7 status function and run them.

## Day 20: Capstone: certificate expiry report
- **Covers:** putting it together: read a server list, connect to each HTTPS port with the `ssl` module, read each certificate's expiry date, and write a CSV report with a status column.
- **Lab:** build the certificate report for the lab servers and compare it with the PowerShell version from Month 2.
