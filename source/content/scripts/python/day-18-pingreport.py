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
