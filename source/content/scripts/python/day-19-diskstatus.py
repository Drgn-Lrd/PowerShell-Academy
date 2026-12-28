# diskstatus.py - disk status functions, with type hints, ready to test.


def percent_free(size_gb: float, free_gb: float) -> float:
    """Return the percent of a disk that's free.

    Raises ValueError for a negative size or free space, or free space larger than the disk.
    A disk with no size returns 0.0.
    """
    if size_gb < 0 or free_gb < 0:
        raise ValueError("size and free space can't be negative")
    if free_gb > size_gb:
        raise ValueError(
            f"free space {free_gb} GB is larger than the disk ({size_gb} GB)"
        )
    if size_gb == 0:
        return 0.0
    return free_gb / size_gb * 100


def status_for(percent: float, warn_at: float = 20, critical_at: float = 10) -> str:
    """Return 'Critical' below critical_at, 'Warning' below warn_at, otherwise 'OK'."""
    if critical_at > warn_at:
        raise ValueError("critical_at must not be above warn_at")
    if percent < critical_at:
        return "Critical"
    if percent < warn_at:
        return "Warning"
    return "OK"
