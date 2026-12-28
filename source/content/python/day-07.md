# Day 7: Functions

**Goal:** write functions with parameters, defaults and return values, document them with docstrings, and split a script into small pieces that each do one job.

**Time:** about 20 minutes reading, 25 minutes lab.

## Read

### def

```python
def percent_free(size_gb, free_gb):
    return free_gb / size_gb * 100

p = percent_free(500, 42)
print(f"{p:.1f}%")        # 8.4%
```

- `def` starts a function; the indented lines under it are its body.
- The names in brackets are its **parameters**. When you call it, the values you pass are its **arguments**.
- `return` sends a value back and ends the function. A function with no `return` gives back `None`.

Define a function before the line that calls it runs, which in a script usually means near the top.

### Defaults and keyword arguments

```python
def status_for(percent, warn_at=20, critical_at=10):
    if percent < critical_at:
        return "Critical"
    if percent < warn_at:
        return "Warning"
    return "OK"

status_for(15)                      # 'Warning'
status_for(15, warn_at=12)          # 'OK'
status_for(percent=8, critical_at=5) # 'Warning'
```

- `warn_at=20` gives a parameter a **default**, used when the caller leaves it out.
- Naming arguments when you call (`warn_at=12`) makes the call readable and lets you skip the ones in between.
- Never use a list or dictionary as a default (`def f(items=[])`): Python makes it once and every call shares the same one. Use `None` and create the list inside.

### Returning more than one value

```python
def used_and_percent(size_gb, free_gb):
    return size_gb - free_gb, free_gb / size_gb * 100

used, percent = used_and_percent(500, 42)
```

The function returns a tuple; the caller unpacks it, as with `for server, drive in ...` on Day 5.

### Docstrings

A string on the first line of a function is its **docstring**: what it does, what it takes and what it returns. `help(status_for)` prints it, and editors show it when you hover.

```python
def status_for(percent, warn_at=20, critical_at=10):
    """Return 'Critical', 'Warning' or 'OK' for a disk's percent free.

    Below critical_at is Critical, below warn_at is Warning, anything else is OK.
    """
```

### Scope

Variables made inside a function exist only inside it. A function can **read** a variable from the main script, but if it assigns to that name, it makes a new local one instead. Pass what a function needs as arguments, and return what it produces: it's easier to test and reuse than one that reaches out for variables.

### The main block

```python
def main():
    ...

if __name__ == "__main__":
    main()
```

The last two lines run `main()` only when you run the file itself, not when another script imports it to use its functions (Day 19 tests do exactly that). It's a habit worth starting now.

!!! tip "Coming from PowerShell"
    `def name(a, b=2):` is `function Name { param($A, $B = 2) }`, and calling it is `name(1, b=3)` instead of `Name -A 1 -B 3`. The big difference: PowerShell functions return everything written to the pipeline, while a Python function returns only what follows `return`.

!!! note "More than one way"
    For a tiny calculation used once, a **lambda** is a nameless one-line function: `sorted(disks, key=lambda d: d[3])` sorts disks by their fourth value. Use `def` for anything with a name, a docstring or more than one line.

!!! warning "Security"
    Check inputs at the top of a function and refuse bad ones, rather than letting them cause damage halfway through. A function that deletes files older than `days` should refuse `days=0`, not delete everything.

## Try it

```pycon
>>> def double(n):
...     return n * 2
...
>>> double(21)
42
>>> def greet(name, greeting="Hello"):
...     return f"{greeting}, {name}"
...
>>> greet("Test"), greet("Test", greeting="Hi")
('Hello, Test', 'Hi, Test')
>>> print(double)
<function double at 0x...>
```

The last line shows the function itself, because there are no brackets: forgetting `()` is a common slip.

## Example

Day 5's disk check, split into functions, each doing one job:

```python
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
```

## Lab

1. Run `diskreport.py`. Which disk is critical, and does the count agree?
2. Change the warning level to 25% for the whole report by passing `warn_at=25` in `report_line`. Which disks change?
3. Run `help(status_for)` in the REPL after `from diskreport import status_for` (start the REPL in the script's folder). Does the main report run? Why not?
4. Add a disk with a size of 0. What does the report say? Make `report_line` print "unknown size" instead.
5. Write `gb_to_mb(gb)` with a docstring, and use it to add a free MB column.
6. Move the `disks` list out of `main()` to the top of the file and have `main()` take it as a parameter. Why is that easier to test?

## Check yourself

1. What does a function return if it has no `return` line?

    ??? question "Answer"
        `None`.

2. Why is `def add(item, items=[])` a bug?

    ??? question "Answer"
        The default list is created once and shared by every call, so items pile up across calls. Default to `None` and create the list inside.

3. What does `if __name__ == "__main__":` do?

    ??? question "Answer"
        Runs the code under it only when the file is run directly, not when another script imports it.

4. What's a docstring, and how do you read one?

    ??? question "Answer"
        The string on the first line of a function that describes it. `help(function)` prints it, and editors show it.
