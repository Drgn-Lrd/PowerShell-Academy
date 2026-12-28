# errorlines.py - copy the ERROR lines from app.log into app-errors.txt, both next to this script.
from pathlib import Path

here = Path(__file__).resolve().parent
source = here / "app.log"
target = here / "app-errors.txt"

kept = 0
total = 0
with open(source, encoding="utf-8", errors="replace") as log, \
     open(target, "w", encoding="utf-8") as out:
    for line in log:
        total += 1
        if " ERROR " in line:
            out.write(line)
            kept += 1

print(f"{kept} error line(s) of {total} written to {target.name}")
