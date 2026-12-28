# Day 19: Readable, tested code

**Goal:** add type hints, write and run tests with `pytest`, keep code tidy with `black` and `ruff`, and give a script a README someone else can follow.

**Time:** about 25 minutes reading, 30 minutes lab.

## Read

### Why bother

A script you wrote last month is a script someone else wrote. Hints say what each function takes and gives back; tests prove it still works after a change; a formatter ends arguments about spacing; a README tells the next person how to run it. Together they turn "it works on my machine" into something a team can maintain.

### Type hints

```python
def status_for(percent: float, warn_at: float = 20, critical_at: float = 10) -> str:
    ...

def load_servers(path: Path) -> list[str]:
    ...

def find(name: str, servers: dict[str, str]) -> str | None:
    ...
```

- `percent: float` says what a parameter should be; `-> str` says what the function returns.
- `list[str]`, `dict[str, str]`, `tuple[str, float]` describe what's inside.
- `str | None` means "a string, or `None`": the function might not find anything.

Python **doesn't check** hints when the code runs; `status_for("15")` still runs, and fails inside. They're for people, for your editor (which uses them to warn you and to suggest names), and for checkers such as `mypy`. An `int` is accepted where a hint says `float`.

### pytest

`pytest` (install it into your virtual environment, Day 15) finds files named `test_*.py`, runs every function in them named `test_*`, and reports which failed:

```python
# test_diskstatus.py
from diskstatus import status_for

def test_low_space_is_critical():
    assert status_for(5) == "Critical"
```

```text
> python -m pytest
================= test session starts =================
collected 1 item

test_diskstatus.py .                             [100%]

================== 1 passed in 0.01s ==================
```

- A test is a function with `assert` statements. If every `assert` holds, it passes.
- When one fails, pytest shows both sides of the comparison, so you can see what came back.
- `pytest.raises(ValueError)` checks that something raises an error.
- `@pytest.mark.parametrize` runs one test with many inputs.

Test the **edges**: exactly 10 and exactly 20, zero, negative numbers, an empty file. That's where the bugs are.

### What makes code testable

The functions from Day 7 on (take arguments, return a value, don't print or read files themselves) are easy to test. A function that reads a hard-coded path, prints the result and calls `sys.exit()` isn't. Keep the file reading and printing in `main()`, and the decisions in small functions.

### black and ruff

```text
python -m pip install black ruff
black .                 rewrite every .py file in one consistent layout
ruff check .            find unused imports, undefined names, likely bugs
ruff check --fix .      fix what it safely can
```

`black` has almost no settings on purpose: the layout stops being something to discuss. `ruff` is a **linter**: it reads your code and points at mistakes before you run it, such as a misspelled variable or an import you no longer use. (`ruff format` can also do `black`'s job.)

### A README for a script

A short `README.md` beside the script answers the questions the next person will have:

```text
# pingcheck

Pings every server in servers.txt once and reports which answered.

## Run it
    .venv\Scripts\python.exe pingcheck.py

## Needs
Python 3.12 or later. No packages (see requirements.txt for the tests).

## Exit codes
0 all answered, 1 at least one didn't.

## Scheduled
Task "Lab ping check", daily at 07:00, as svc-labping. Log: pingreport.log.
```

!!! tip "Coming from PowerShell"
    Type hints are like `[int]$Days` in a `param()` block, except PowerShell converts and checks them when the script runs and Python doesn't. `pytest` is Pester: `assert x == y` is `$x | Should -Be $y`, and `parametrize` is `-ForEach`. `ruff` is PSScriptAnalyzer.

!!! note "More than one way"
    Python also ships a test framework, `unittest`, with test classes and methods like `self.assertEqual`. It needs nothing installed, which helps on locked-down machines, and pytest can run `unittest` tests too. For new tests, pytest's plain `assert` is shorter and its failure messages are clearer.

!!! warning "Security"
    Tests should never touch real servers, real accounts or production data. Use made-up values like the LAB- names, and pytest's `tmp_path` folder for files, so running the tests can't change anything that matters.

## Try it

In a virtual environment with pytest installed, save this as `test_try.py` and run `python -m pytest -v`:

```python
def double(n: int) -> int:
    return n * 2

def test_double():
    assert double(21) == 42

def test_double_wrong_on_purpose():
    assert double(2) == 5
```

Read how pytest reports the failure, then fix the second test.

## Example

Day 7's disk status functions with type hints and input checks, in their own module:

```python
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
```

And its tests, in `test_diskstatus.py` beside it:

```python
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
```

- `pytest.approx` compares decimals safely: `500 * 0.084` isn't exactly `42.0` in floating point.
- The parametrized edges, 10 and 20, are exactly where a `<` written as `<=` would show up.

## Lab

1. Save both files in one folder, install pytest in a virtual environment, and run `python -m pytest -v`. How many tests ran?
2. Break `status_for` on purpose: change `percent < critical_at` to `percent <= critical_at`. Run the tests. Which one catches it, and what does pytest show?
3. Write three tests of your own for the Day 13 `ping_command` function: one for Windows and one for Linux, using pytest's `monkeypatch.setattr(platform, "system", lambda: "Windows")`, and one checking the server name is the last item.
4. Run `ruff check .` and `black --check .` on your Days 11 to 18 scripts. What did they find?
5. Write a README for one of your scripts, then ask someone else to run the script using only the README.

## Check yourself

1. Does Python stop `status_for("15")` from running because of the hint `percent: float`?

    ??? question "Answer"
        No. Hints aren't checked at run time; they help people, editors and checkers like `mypy`.

2. How does pytest find tests?

    ??? question "Answer"
        It runs functions named `test_*` in files named `test_*.py` (or `*_test.py`).

3. Why test values like exactly 10 and exactly 20?

    ??? question "Answer"
        They're the edges between levels, where a `<` versus `<=` mistake shows up.

4. What's the difference between `black` and `ruff check`?

    ??? question "Answer"
        `black` rewrites the layout of the code; `ruff check` looks for mistakes such as unused imports and undefined names.
