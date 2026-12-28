# archive_old.py - move files older than DAYS from a folder to its Archive subfolder.
# Preview:  py archive_old.py          Do it:  py archive_old.py --apply
import shutil
import sys
import time
from pathlib import Path

FOLDER = Path(r"C:\Lab\Logs")
DAYS = 30

if DAYS < 1:
    sys.exit("DAYS must be at least 1.")

archive = FOLDER / "Archive"
apply = "--apply" in sys.argv
cutoff = time.time() - DAYS * 86400

old = [p for p in FOLDER.rglob("*")
       if p.is_file() and archive not in p.parents and p.stat().st_mtime < cutoff]

total_mb = sum(p.stat().st_size for p in old) / 1024 / 1024
print(f"{len(old)} file(s) older than {DAYS} days, {total_mb:.1f} MB, under {FOLDER}")

if apply:
    archive.mkdir(exist_ok=True)
for p in old:
    target = archive / p.relative_to(FOLDER)
    if apply:
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(p, target)
        print(f"Moved      {p}")
    else:
        print(f"Would move {p}")

if not apply and old:
    print("Nothing was moved. Run again with --apply to move them.")
