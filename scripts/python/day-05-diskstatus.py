# diskstatus.py - classify disks by percent free, and stop at the first critical one.
disks = [
    ("LAB-WEB01", "C:", 120, 41.0),
    ("LAB-WEB02", "C:", 120, 19.5),
    ("LAB-SQL01", "D:", 500, 140.0),
    ("LAB-SQL01", "L:", 200, 28.0),
    ("LAB-FS01",  "E:", 1000, 300.0),
]

checked = 0
for server, drive, size_gb, free_gb in disks:   # each item is unpacked into four names
    percent = free_gb / size_gb * 100
    checked += 1

    if percent < 10:
        status = "Critical"
    elif percent < 20:
        status = "Warning"
    else:
        status = "OK"

    print(f"{server:<10} {drive:<3} {percent:5.1f}% free  {status}")

    if status == "Critical":
        print("Critical disk found: stopping so someone can look at it now.")
        break
else:
    print(f"All {checked} disks checked. None critical.")
