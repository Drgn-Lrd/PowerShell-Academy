# archive_old.py (Day 10) - move old files to Archive, skipping and logging any that fail.
# Preview:  py archive_old.py          Do it:  py archive_old.py --apply
import shutil
import sys
import time
from pathlib import Path

FOLDER = Path(r"C:\Lab\Logs")
DAYS = 30


def old_files(folder, days, archive):
    """Return the files under folder older than days, leaving out the archive itself."""
    cutoff = time.time() - days * 86400
    return [p for p in folder.rglob("*")
            if p.is_file() and archive not in p.parents and p.stat().st_mtime < cutoff]


def main():
    if not FOLDER.is_dir():
        sys.exit(f"Folder not found: {FOLDER}")
    archive = FOLDER / "Archive"
    apply = "--apply" in sys.argv
    failed = []

    files = old_files(FOLDER, DAYS, archive)
    print(f"{len(files)} file(s) older than {DAYS} days under {FOLDER}")
    for p in files:
        target = archive / p.relative_to(FOLDER)
        if not apply:
            print(f"Would move {p}")
            continue
        try:
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(p, target)
        except OSError as e:            # PermissionError is a kind of OSError
            failed.append(p)
            print(f"FAILED     {p}: {e}")
        else:
            print(f"Moved      {p}")

    if failed:
        with open(archive / "failed.log", "a", encoding="utf-8") as log:
            for p in failed:
                log.write(f"{time.strftime('%Y-%m-%d %H:%M:%S')} {p}\n")
        print(f"{len(failed)} file(s) couldn't be moved. See {archive / 'failed.log'}")
        sys.exit(1)


if __name__ == "__main__":
    main()
