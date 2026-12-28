# Day 6: Dictionaries and sets

**Goal:** look things up by name with dictionaries, count with them, and use sets to find what's unique, what's missing and what two lists have in common.

**Time:** about 20 minutes reading, 25 minutes lab.

## Read

### Dictionaries: values by name

A **dictionary** (`dict`) holds pairs: a **key** and its **value**. You look things up by key instead of by position.

```python
roles = {"LAB-WEB01": "web", "LAB-WEB02": "web", "LAB-SQL01": "sql"}

roles["LAB-SQL01"]            # 'sql'
roles["LAB-FS01"] = "file"    # add a new pair (or replace the value if the key exists)
del roles["LAB-FS01"]         # remove a pair
"LAB-WEB01" in roles          # True: 'in' checks the keys
len(roles)                    # 3
```

Keys must be unique and unchangeable (strings and numbers are the usual ones). Values can be anything, even lists or other dictionaries.

### Missing keys

`roles["LAB-XX99"]` stops the script with a `KeyError`. When a key might be missing, use `get()`, which gives `None` or a default instead:

```python
roles.get("LAB-XX99")               # None
roles.get("LAB-XX99", "unknown")    # 'unknown'
```

### Looping over a dictionary

```python
for server in roles:                        # the keys
    print(server)

for server, role in roles.items():          # key and value together
    print(f"{server:<10} {role}")

for role in roles.values():                 # just the values
    print(role)
```

Dictionaries keep the order you added things in.

### Counting with a dictionary

Counting how often each thing appears is one of the most useful things you'll do with logs:

```python
codes = ["200", "200", "404", "500", "200", "404"]
counts = {}
for code in codes:
    counts[code] = counts.get(code, 0) + 1
print(counts)        # {'200': 3, '404': 2, '500': 1}
```

`counts.get(code, 0)` is 0 the first time a code is seen, so there's no `KeyError`. Python's `collections.Counter` does the same in one line: `Counter(codes)`.

### Sets: unique values, and comparing lists

A **set** holds each value once, in no particular order:

```python
seen = {"LAB-WEB01", "LAB-WEB02", "LAB-WEB01"}
print(seen)                              # {'LAB-WEB01', 'LAB-WEB02'} (order may differ)
unique = set(["a", "b", "a"])            # turn a list into a set
```

Sets shine when you compare two lists:

| Code | Gives | Example question |
| --- | --- | --- |
| `a - b` | in `a` but not `b` | Which inventory servers weren't scanned? |
| `a & b` | in both | Which servers are in both lists? |
| `a \| b` | in either | Every server in either list |
| `a ^ b` | in one but not both | Where do the two lists disagree? |

```python
inventory = {"LAB-WEB01", "LAB-WEB02", "LAB-SQL01"}
scanned = {"LAB-WEB01", "LAB-WEB02"}
print(inventory - scanned)     # {'LAB-SQL01'}
```

Sets have no order, so use `sorted(...)` when you print them for people.

!!! tip "Coming from PowerShell"
    A dictionary is PowerShell's hashtable, `@{ 'LAB-WEB01' = 'web' }`, but Python's keys are **case-sensitive**: `roles["lab-web01"]` won't find `"LAB-WEB01"`. Normalize names with `.upper()` before you use them as keys. `Compare-Object` is the PowerShell way to do what set differences do here.

!!! note "More than one way"
    To count things you can use a plain dictionary with `get()` (clear, nothing to import), `collections.Counter` (shortest, and `most_common(3)` gives the top three), or `dict.setdefault`. Use the plain dictionary until the pattern is second nature, then `Counter`.

!!! warning "Security"
    Comparing lists is how you find gaps: servers nobody scans, accounts nobody owns. Write the comparison down with its two sources and the time, so someone else can repeat it, and don't drop names you can't explain; investigate them.

## Try it

```pycon
>>> roles = {"LAB-WEB01": "web", "LAB-SQL01": "sql"}
>>> roles.get("LAB-WEB02", "unknown")
'unknown'
>>> from collections import Counter
>>> Counter(["200", "404", "200"]).most_common(1)
[('200', 2)]
>>> sorted({"LAB-WEB01", "LAB-WEB02", "LAB-SQL01"} - {"LAB-WEB02"})
['LAB-SQL01', 'LAB-WEB01']
```

## Example

Save as `logcount.py`. It counts web log lines by status code, and compares the inventory with the servers that appear in a scan list.

```python
# logcount.py - count status codes in web log lines, and find servers missing from a scan.
log_lines = [
    "2026-12-24 08:00:01 LAB-WEB01 GET /health 200",
    "2026-12-24 08:00:02 LAB-WEB02 GET /health 200",
    "2026-12-24 08:00:05 LAB-WEB01 GET /reports 500",
    "2026-12-24 08:00:09 LAB-WEB02 GET /missing 404",
    "2026-12-24 08:00:11 LAB-WEB01 GET /health 200",
    "2026-12-24 08:00:15 LAB-WEB01 GET /reports 500",
]

counts = {}
for line in log_lines:
    code = line.split()[-1]          # the status code is the last word
    counts[code] = counts.get(code, 0) + 1

print("Requests by status code:")
for code in sorted(counts):
    print(f"  {code}: {counts[code]}")

inventory = {"LAB-WEB01", "LAB-WEB02", "LAB-SQL01"}
scanned = {"lab-web01", "LAB-WEB02"}
scanned = {name.upper() for name in scanned}   # normalize before comparing

missing = inventory - scanned
extra = scanned - inventory
print("In the inventory but not scanned:", ", ".join(sorted(missing)) or "none")
print("Scanned but not in the inventory:", ", ".join(sorted(extra)) or "none")
```

`{name.upper() for name in scanned}` builds a new set from an old one in one line: a **set comprehension**. The same idea for lists, `[name.upper() for name in names]`, is a list comprehension, and you'll use it often.

## Lab

1. Run `logcount.py`. Which status code appears most, and which server returned the 500s?
2. Change the counting to count by **server** instead of by status code.
3. Count with `collections.Counter`, and print the most common code with `most_common(1)`.
4. Remove the `.upper()` line and run it again. What goes wrong, and why?
5. Add `"LAB-FS01"` to `scanned`. What does the "not in the inventory" line say now, and what would you do about it at work?
6. Make a dictionary of each server's role, and print every web server by looping over `.items()`.

## Check yourself

1. What happens with `roles["LAB-XX99"]` when that key isn't there, and how do you avoid it?

    ??? question "Answer"
        A `KeyError` stops the script. Use `roles.get("LAB-XX99")`, or `roles.get("LAB-XX99", "unknown")` for a default.

2. How do you loop over a dictionary's keys and values together?

    ??? question "Answer"
        `for key, value in mydict.items():`

3. Which set operation answers "in the inventory but not scanned"?

    ??? question "Answer"
        `inventory - scanned`.

4. Why normalize case before comparing server names in Python?

    ??? question "Answer"
        Python's string comparisons, set lookups and dictionary keys are case-sensitive, so `lab-web01` and `LAB-WEB01` count as different names.
