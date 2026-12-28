# iiserrors.py - count IIS server errors per page and per hour.
#   py iiserrors.py u_ex261228.log
import re
import sys
from collections import Counter
from pathlib import Path

HOUR = re.compile(r"^(\d{2}):")      # the hour at the start of a time like 09:14:02


def parse(lines):
    """Yield one dictionary per request line, using the #Fields: header for the column names."""
    fields = []
    for line in lines:
        line = line.rstrip("\n")
        if line.startswith("#Fields:"):
            fields = line.split()[1:]
        elif line and not line.startswith("#") and fields:
            values = line.split(" ")
            if len(values) == len(fields):
                yield dict(zip(fields, values))


def main():
    if len(sys.argv) != 2:
        sys.exit("usage: py iiserrors.py <log file>")
    path = Path(sys.argv[1])
    with open(path, encoding="utf-8", errors="replace") as f:
        requests = list(parse(f))

    errors = [r for r in requests if r.get("sc-status", "").isdigit() and int(r["sc-status"]) >= 500]
    by_page = Counter(r["cs-uri-stem"] for r in errors)
    by_hour = Counter(HOUR.match(r["time"]).group(1) for r in errors if HOUR.match(r["time"]))

    print(f"{path.name}: {len(requests)} requests, {len(errors)} server errors")
    print("\nErrors per page:")
    for page, n in by_page.most_common():
        print(f"  {n:>4}  {page}")
    print("\nErrors per hour:")
    for hour in sorted(by_hour):
        print(f"  {hour}:00  {by_hour[hour]:>4}  {'#' * by_hour[hour]}")


if __name__ == "__main__":
    main()
