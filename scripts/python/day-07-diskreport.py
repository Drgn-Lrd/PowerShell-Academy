# diskreport.py - the disk check as small, documented functions.

def percent_free(size_gb, free_gb):
    """Return the percent of a disk that's free, or 0.0 for a disk with no size."""
    if size_gb <= 0:
        return 0.0
    return free_gb / size_gb * 100


def status_for(percent, warn_at=20, critical_at=10):
    """Return 'Critical', 'Warning' or 'OK' for a percent free."""
    if percent < critical_at:
        return "Critical"
    if percent < warn_at:
        return "Warning"
    return "OK"


def report_line(server, drive, percent):
    """Return one aligned line of the report."""
    return f"{server:<10} {drive:<3} {percent:5.1f}% free  {status_for(percent)}"


def main():
    disks = [
        ("LAB-WEB01", "C:", 120, 41.0),
        ("LAB-WEB02", "C:", 120, 19.5),
        ("LAB-SQL01", "D:", 500, 140.0),
        ("LAB-SQL01", "L:", 200, 15.0),
    ]
    critical = 0
    for server, drive, size_gb, free_gb in disks:
        percent = percent_free(size_gb, free_gb)
        if status_for(percent) == "Critical":
            critical += 1
        print(report_line(server, drive, percent))
    print(f"{critical} critical disk(s)")


if __name__ == "__main__":
    main()
