# Day 5: Decisions

**Goal:** make a script choose what to do with `if`, `elif` and `else`, combine conditions, repeat with `while`, and leave or skip part of a loop with `break` and `continue`.

**Time:** about 20 minutes reading, 25 minutes lab.

## Read

### if, elif and else

```python
percent_free = 8.5

if percent_free < 10:
    status = "Critical"
elif percent_free < 20:
    status = "Warning"
else:
    status = "OK"
```

Python checks each condition from the top and runs the first block that's true; the rest are skipped. `elif` ("else if") and `else` are optional. Order matters: test the most specific case first. If `< 20` came first, a disk at 5% would be called a Warning.

### Comparisons

| Operator | Meaning |
| --- | --- |
| `==`, `!=` | Equal, not equal |
| `<`, `<=`, `>`, `>=` | Less than, at most, more than, at least |
| `in`, `not in` | Is in a list, string or other collection |
| `is None`, `is not None` | Is (or isn't) the special value `None` |

Comparisons chain: `10 <= percent < 20` means "at least 10 and less than 20".

`=` assigns and `==` compares. Writing `if status = "OK":` is a syntax error, which at least stops you before anything runs.

### and, or, not

```python
if is_online and percent_free < 10:
    print("Online but nearly full")
if role == "web" or role == "sql":
    print("Patched in the Saturday window")
if role in ("web", "sql"):          # the same test, shorter
    print("Patched in the Saturday window")
if not is_online:
    print("Can't reach it")
```

### What counts as true

Python treats these as **false**: `False`, `None`, `0`, `0.0`, an empty string `""`, an empty list `[]` and other empty collections. Everything else is true. So `if servers:` means "if the list isn't empty", and `if name:` means "if the name isn't blank".

!!! tip "Coming from PowerShell"
    `-eq`, `-lt` and `-and` become `==`, `<` and `and`; `$true` and `$null` become `True` and `None`. One trap: Python's `==` on strings is **case-sensitive**, while PowerShell's `-eq` isn't. Compare `name.lower() == "lab-web01"` when case shouldn't matter.

### while loops

`while` repeats as long as its condition is true. Use it when you don't know in advance how many times:

```python
attempts = 0
while attempts < 3:
    attempts += 1          # the same as attempts = attempts + 1
    print(f"Attempt {attempts}")
```

Make sure something inside the loop eventually makes the condition false, or it runs forever. Ctrl+C stops a runaway script.

### break and continue

- `break` leaves the loop at once.
- `continue` skips the rest of this pass and goes on to the next item.

```python
for server in servers:
    if server.startswith("#"):
        continue                 # skip comments
    if server == "STOP":
        break                    # stop processing the list here
    print(server)
```

A loop can have an `else` block that runs only when the loop finished **without** a `break`. It reads oddly at first, but it's handy for "searched everything and didn't find it".

!!! note "More than one way"
    For a simple two-way choice, the one-line form reads well: `status = "OK" if percent_free >= 20 else "Low"`. For three or more outcomes, use `if`/`elif`/`else`; nested one-liners get hard to read fast.

!!! warning "Security"
    When a script decides whether to change, restart or delete something, make the safe path the default: change only when every condition says yes, and print what it decided and why.

## Try it

```pycon
>>> percent = 15
>>> "Critical" if percent < 10 else "Warning" if percent < 20 else "OK"
'Warning'
>>> bool(""), bool("LAB-WEB01"), bool([]), bool([0])
(False, True, False, True)
>>> 10 <= percent < 20
True
>>> "web" == "WEB"
False
```

## Example

Save as `diskstatus.py`. It sorts disks into OK, Warning and Critical, and stops early if anything is critical, because in this lab a critical disk needs a person before anything else is checked.

```python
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
```

Each disk is a **tuple**: a fixed group of values in round brackets, like a list that can't be changed. `for server, drive, size_gb, free_gb in disks:` unpacks each one into four variables.

## Lab

1. Run `diskstatus.py`. Which line runs at the end, and why?
2. Change LAB-SQL01's `L:` drive to 15 GB free and run it again. What changes, and which disks are never checked?
3. Add a `"Full"` status for exactly 0 GB free. Where in the `if` chain does it have to go?
4. Use `continue` to skip any disk on `LAB-FS01`.
5. Write a `while` loop that "retries" up to 3 times and stops early when a variable `answered` becomes `True` (set it to `True` on the second try).

## Check yourself

1. A disk is at 5% free. Why does the order of `if percent < 20` and `if percent < 10` matter?

    ??? question "Answer"
        Python runs the first true branch only. If `< 20` comes first, the 5% disk is labelled a Warning and the Critical branch is never reached.

2. What's the difference between `break` and `continue`?

    ??? question "Answer"
        `break` leaves the loop completely; `continue` skips the rest of the current pass and moves to the next item.

3. When does a loop's `else` block run?

    ??? question "Answer"
        When the loop finishes normally, without hitting `break`.

4. Is `if servers:` true for an empty list?

    ??? question "Answer"
        No. Empty collections, `0`, `""` and `None` all count as false.
