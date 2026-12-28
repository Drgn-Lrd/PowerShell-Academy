# test_diskstatus.py - run with:  python -m pytest -v
import pytest

from diskstatus import percent_free, status_for


@pytest.mark.parametrize(
    ("percent", "expected"),
    [
        (5, "Critical"),
        (9.99, "Critical"),
        (10, "Warning"),
        (19.9, "Warning"),
        (20, "OK"),
        (75, "OK"),
    ],
)
def test_status_levels(percent, expected):
    assert status_for(percent) == expected


def test_custom_levels():
    assert status_for(15, warn_at=30, critical_at=15) == "Warning"


def test_levels_the_wrong_way_round():
    with pytest.raises(ValueError):
        status_for(15, warn_at=10, critical_at=20)


def test_percent_free():
    assert percent_free(500, 42) == pytest.approx(8.4)


def test_empty_disk_size():
    assert percent_free(0, 0) == 0.0


@pytest.mark.parametrize(("size", "free"), [(-1, 0), (100, -5), (100, 150)])
def test_impossible_values(size, free):
    with pytest.raises(ValueError):
        percent_free(size, free)
