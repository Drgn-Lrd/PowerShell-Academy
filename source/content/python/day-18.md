# Day 18: Dates, times and scheduling

**Goal:** work with dates and times using `datetime` and `timedelta`, format and parse them, keep time zones straight with UTC, log with the `logging` module, and run a script from Task Scheduler with the right working folder.

**Time:** about 25 minutes reading, 30 minutes lab.

## Read

### datetime

```python
from datetime import datetime, date, timedelta, timezone

now = datetime.now()                     # local time, with no time zone attached
today = date.today()
print(now, today)                        # 2026-12-28 09:14:02.513220 2026-12-28
```

A `datetime` has `.year`, `.month`, `.day`, `.hour`, `.minute`, `.second` and `.weekday()` (Monday is 0).

### Doing arithmetic with timedelta

```python
expires = datetime(2027, 1, 15, 23, 59)
left = expires - now                     # a timedelta
print(left.days)                         # whole days left
week_ago = now - timedelta(days=7)
if expires < now + timedelta(days=30):
    print("expires within 30 days")
```

Subtracting two `datetime`s gives a `timedelta`; adding a `timedelta` to a `datetime` gives a `datetime`. `left.total_seconds()` gives the whole gap in seconds.

### Formatting and parsing

```python
now.strftime("%Y-%m-%d %H:%M:%S")       # '2026-12-28 09:14:02'
now.strftime("%A %d %B %Y")             # 'Monday 28 December 2026'
now.isoformat(timespec="seconds")       # '2026-12-28T09:14:02'

datetime.strptime("28/12/2026 09:14", "%d/%m/%Y %H:%M")   # text in a known layout to a datetime
datetime.fromisoformat("2026-12-28T14:14:02+00:00")       # ISO 8601, with or without a zone
```

`strftime` formats (**f**ormat); `strptime` parses (**p**arse). The codes: `%Y` year, `%m` month, `%d` day, `%H` hour (24-hour), `%I` hour (12-hour) with `%p` for AM/PM, `%M` minute, `%S` second. For file names, use `%Y-%m-%d`: it sorts in date order.

### Time zones and UTC

`datetime.now()` has no time zone attached (it's **naive**), so a time written by a server in another zone, or across a daylight saving change, is ambiguous. Two rules keep you out of trouble:

- **Store and compare in UTC:** `datetime.now(timezone.utc)`.
- **Show local time to people:** `.astimezone()` converts to the machine's local zone.

```python
utc = datetime.now(timezone.utc)
print(utc.isoformat(timespec="seconds"))                 # 2026-12-28T14:14:02+00:00
print(utc.astimezone().strftime("%Y-%m-%d %H:%M %Z"))   # 2026-12-28 09:14 Eastern Standard Time
```

For a named zone, use `zoneinfo`: `datetime.now(ZoneInfo("America/New_York"))`. Windows doesn't ship the zone database Python uses, so on Windows install the `tzdata` package first (Day 15), or `ZoneInfo` raises `ZoneInfoNotFoundError`.

### logging

`print` is for people watching. A scheduled script has nobody watching, so it should write a log with a time on every line. The `logging` module does that:

```python
import logging

logging.basicConfig(filename="pingreport.log", level=logging.INFO,
                    format="%(asctime)s %(levelname)-7s %(message)s", encoding="utf-8")
logging.info("Started")
logging.warning("LAB-SQL01 didn't answer")
logging.error("Couldn't write the report: %s", "disk full")
```

`level=logging.INFO` writes INFO, WARNING, ERROR and CRITICAL lines and skips DEBUG. Pass values as extra arguments (`"%s"`) rather than f-strings, so a message is only built when its line is really written.

### Running from Task Scheduler

Three things trip up scheduled Python scripts:

1. **The program.** Use the full path to the Python that has the script's packages: `C:\Lab\pingcheck\.venv\Scripts\python.exe` (Day 15), or `C:\Windows\py.exe` if there are none.
2. **The working folder.** Task Scheduler starts in `C:\Windows\System32` unless you fill in **Start in**. A script that opens `servers.txt` by name looks there. Set **Start in** and, better, build paths from `Path(__file__).parent`, as these lessons do.
3. **The account.** "Run whether user is logged on or not" runs without your mapped drives and with that account's permissions. Use full UNC paths (`\\LAB-FS01\Share`), and test with the same account.

Use `pythonw.exe` instead of `python.exe` if a window flashing up on the desktop matters; output then only goes to your log.

!!! tip "Coming from PowerShell"
    `datetime.now()` is `Get-Date`, `timedelta(days=7)` is `New-TimeSpan -Days 7` (or `(Get-Date).AddDays(-7)`), `strftime("%Y-%m-%d")` is `Get-Date -Format yyyy-MM-dd`, and `datetime.now(timezone.utc)` is `(Get-Date).ToUniversalTime()`. Note the codes differ: PowerShell's `MM` is month and `mm` is minutes; Python's are `%m` and `%M`.

!!! note "More than one way"
    To run a script on a schedule you can use Task Scheduler (built in, and what Windows admins expect to find), a loop with `time.sleep()` inside the script (simple, but if it crashes nothing restarts it), or a service manager such as NSSM for something that must run all the time. For a report once a day, Task Scheduler is the right answer.

!!! warning "Security"
    Run a scheduled task with the least privilege it needs: a dedicated account, not your own or a domain admin. Keep the script, its virtual environment and its log in a folder that ordinary users can't change, or anyone who can edit the script can run code as that account.

## Try it

```pycon
>>> from datetime import datetime, timedelta, timezone
>>> start = datetime(2026, 12, 28, 23, 30, tzinfo=timezone.utc)
>>> (start + timedelta(hours=2)).isoformat()
'2026-12-29T01:30:00+00:00'
>>> (datetime(2027, 1, 15, tzinfo=timezone.utc) - start).days
17
>>> datetime.strptime("2026-12-28 09:14:02", "%Y-%m-%d %H:%M:%S").strftime("%I:%M %p")
'09:14 AM'
```

## Example

Day 13's ping check, as a scheduled report: a dated CSV with local and UTC times, a log of every run, and paths that work from Task Scheduler. Save it beside `pingcheck.py`, because it reuses that script's functions:

```python
# pingreport.py - ping each server and append timestamped results to a daily CSV, with a log.
#   Task Scheduler: Program  C:\Lab\pingcheck\.venv\Scripts\python.exe  (or C:\Windows\py.exe)
#                   Arguments  C:\Lab\pingcheck\pingreport.py      Start in  C:\Lab\pingcheck
import csv
import logging
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

# Day 13's functions. Importing pingcheck doesn't run its main block.
from pingcheck import SAFE_NAME, answers

HERE = Path(__file__).parent
REPORTS = HERE / "reports"
KEEP_DAYS = 14

logging.basicConfig(filename=HERE / "pingreport.log", level=logging.INFO, encoding="utf-8",
                    format="%(asctime)s %(levelname)-7s %(message)s")
log = logging.getLogger("pingreport")


def remove_old_reports(folder, keep_days):
    """Delete report files whose date in the name is older than keep_days."""
    cutoff = datetime.now(timezone.utc).astimezone().date() - timedelta(days=keep_days)
    for f in folder.glob("ping-*.csv"):
        try:
            day = date.fromisoformat(f.stem.removeprefix("ping-"))
        except ValueError:
            continue                          # not one of ours: leave it alone
        if day < cutoff:
            f.unlink()
            log.info("Removed old report %s", f.name)


def main():
    log.info("Started")
    servers = [s.strip() for s in (HERE / "servers.txt").read_text(encoding="utf-8").splitlines()
               if s.strip() and not s.startswith("#")]
    REPORTS.mkdir(exist_ok=True)
    now_utc = datetime.now(timezone.utc)
    now_local = now_utc.astimezone()
    report = REPORTS / f"ping-{now_local:%Y-%m-%d}.csv"
    new_file = not report.exists()

    down = 0
    with open(report, "a", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        if new_file:
            writer.writerow(["local_time", "utc_time", "server", "result"])
        for server in servers:
            if not SAFE_NAME.match(server):
                result = "skipped"
            else:
                result = "answered" if answers(server) else "no answer"
            if result != "answered":
                down += 1
                log.warning("%s: %s", server, result)
            writer.writerow([now_local.isoformat(timespec="seconds"),
                             now_utc.isoformat(timespec="seconds"), server, result])

    remove_old_reports(REPORTS, KEEP_DAYS)
    log.info("Finished: %d of %d answered, report %s", len(servers) - down, len(servers), report.name)
    return 1 if down else 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception:
        log.exception("Failed")               # writes the whole traceback to the log
        sys.exit(2)
```

- `f"{now_local:%Y-%m-%d}"` puts a date format straight into an f-string, and `date.fromisoformat` reads it back.
- `logging.getLogger("pingreport")` gives the script its own named logger, so its lines are easy to tell apart if it's ever imported by something that logs too.
- `logging.exception` inside `except` writes the error and its traceback, so a failure at 3 AM leaves a record.
- The report is appended to, so several runs a day go in one file, and files older than 14 days are removed by the date in their name.

## Lab

1. Put `pingreport.py` beside your Day 13 `pingcheck.py` and `servers.txt`, run it twice, and open the CSV and the log.
2. Run it from another folder (`cd C:\` then `py C:\Lab\pingcheck\pingreport.py`). Does it still find its files? Why?
3. Make a fake old report (`ping-2026-11-01.csv`) in `reports` and run the script. Check the log.
4. Create a Task Scheduler task that runs it daily at 07:00, with the Program, Arguments and Start in from the comment at the top. Right-click the task and choose **Run**, then check the log and the task's **Last Run Result** (0x0 or 0x1).
5. Add a column with how many days are left until the end of the year, using `date(year, 12, 31) - date.today()`.

## Check yourself

1. What do you get when you subtract one `datetime` from another?

    ??? question "Answer"
        A `timedelta`, with `.days` and `.total_seconds()`.

2. What's the difference between `strftime` and `strptime`?

    ??? question "Answer"
        `strftime` turns a datetime into text in a layout; `strptime` reads text in a known layout into a datetime.

3. Why store times in UTC?

    ??? question "Answer"
        A local time without a zone is ambiguous across servers in different zones and across daylight saving changes; UTC isn't.

4. A scheduled script can't find `servers.txt`, but it works when you run it yourself. What's the likely cause?

    ??? question "Answer"
        Task Scheduler started it in `C:\Windows\System32`. Set **Start in**, or build paths from `Path(__file__).parent`.
