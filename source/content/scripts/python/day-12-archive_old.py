# archive_old.py (Day 12) - move old files to Archive, with arguments.
#   py archive_old.py --path C:\Lab\Logs              preview
#   py archive_old.py --path C:\Lab\Logs --days 14 --apply
import argparse
import shutil
import sys
import time
from pathlib import Path


def parse_args(argv=None):
    parser = argparse.ArgumentParser(
        description="Move files older than a number of days into an Archive folder inside the same folder.")
    parser.add_argument("--path", required=True, type=Path, help="the folder to clean up")
    parser.add_argument("--days", type=int, default=30, help="move files older than this many days (default: 30)")
    parser.add_argument("--archive-name", default="Archive", help="the archive folder's name (default: Archive)")
    parser.add_argument("--apply", action="store_true", help="really move the files; without it, only list them")
    args = parser.parse_args(argv)
    if args.days < 1:
        parser.error("--days must be 1 or more")
    if not args.path.is_dir():
        parser.error(f"--path {args.path} is not a folder")
    return args


def old_files(folder, days, archive):
    """Return the files under folder older than days, leaving out the archive itself."""
    cutoff = time.time() - days * 86400
    return [p for p in folder.rglob("*")
            if p.is_file() and archive not in p.parents and p.stat().st_mtime < cutoff]


def main(argv=None):
    args = parse_args(argv)
    archive = args.path / args.archive_name
    failed = []

    files = old_files(args.path, args.days, archive)
    mode = "Moving" if args.apply else "Preview:"
    print(f"{mode} {len(files)} file(s) older than {args.days} days under {args.path}")
    for p in files:
        target = archive / p.relative_to(args.path)
        if not args.apply:
            print(f"  would move {p}")
            continue
        try:
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(p, target)
            print(f"  moved      {p}")
        except OSError as e:
            failed.append(p)
            print(f"  FAILED     {p}: {e}", file=sys.stderr)

    if failed:
        print(f"{len(failed)} file(s) couldn't be moved", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
