# Day 4: Lists and loops

**Goal:** keep many values in a list, loop over them with `for`, sort and count them, and read a list of servers from a file.

**Time:** about 20 minutes reading, 25 minutes lab.

## Read

### Lists

A **list** holds values in order, in square brackets:

```python
servers = ["LAB-WEB01", "LAB-WEB02", "LAB-SQL01"]
servers[0]          # "LAB-WEB01": counting starts at 0, as with strings
servers[-1]         # "LAB-SQL01"
servers[1:]         # ["LAB-WEB02", "LAB-SQL01"]
len(servers)        # 3
"LAB-SQL01" in servers   # True
```

Unlike strings, lists **can** be changed in place:

```python
servers.append("LAB-FS01")        # add to the end
servers.insert(0, "LAB-DC01")     # add at a position
servers.remove("LAB-WEB02")       # remove the first match (error if missing)
last = servers.pop()              # remove and return the last item
servers[0] = "LAB-DC02"           # replace an item
```

A list can hold any mix of types, including other lists, but in practice keep one kind of thing per list.

### for loops

`for` runs the indented block once per item:

```python
for server in servers:
    print(f"Checking {server}")
print("Done")   # not indented: runs once, after the loop
```

The line ends with `:` and the block is indented 4 spaces. The loop variable (`server`) takes each value in turn.

### range(): loops over numbers

```python
for i in range(3):          # 0, 1, 2
    print(i)
for n in range(1, 6):       # 1 to 5
    print(n)
for n in range(10, 0, -2):  # 10, 8, 6, 4, 2
    print(n)
```

`range(stop)` counts from 0 up to but not including `stop`, like slices.

### enumerate(): position and value together

```python
for number, server in enumerate(servers, start=1):
    print(f"{number}. {server}")
```

### Sorting

```python
names = ["lab-web02", "LAB-SQL01", "lab-web01"]
sorted(names)                     # a new sorted list; uppercase sorts before lowercase
sorted(names, key=str.lower)      # sort ignoring case
sorted(names, reverse=True)
names.sort()                      # sort this list in place, returns None
```

`sorted()` gives you a new list and leaves the original alone; `.sort()` changes the list and returns nothing. A classic mistake is `names = names.sort()`, which leaves you with `None`.

### Building a list in a loop, and list comprehensions

```python
upper_names = []
for name in names:
    upper_names.append(name.upper())

upper_names = [name.upper() for name in names]                       # the same, in one line
web_only = [name for name in upper_names if name.startswith("LAB-WEB")]
```

The one-line form is a **list comprehension**. Use it for short, simple transformations; use a normal loop when there's more going on.

!!! tip "Coming from PowerShell"
    `@("a","b")` becomes `["a", "b"]`, `foreach ($s in $servers) { }` becomes `for s in servers:` with an indented block, and `$servers.Count` becomes `len(servers)`. There's no pipeline: a comprehension is the closest thing to `ForEach-Object` and `Where-Object` in one step.

### Reading a list from a file

```python
with open(r"C:\Lab\servers.txt", encoding="utf-8") as f:
    lines = f.read().splitlines()
```

`splitlines()` splits the text into lines and drops the newline characters. Day 8 covers files properly; for now, `with open(...)` opens the file and closes it again when the block ends.

!!! note "More than one way"
    To skip blank lines and comments: a loop with `if` and `continue` (Day 5), or a comprehension: `[l.strip() for l in lines if l.strip() and not l.strip().startswith("#")]`. The loop is easier to read and extend; the comprehension is shorter. Both are fine.

!!! warning "Security"
    A server list drives everything that follows: pings, scans, changes. Check it before you act on it (no blanks, no typos, no duplicates), and print the final list so a person can see exactly what the script will touch.

## Try it

```pycon
>>> servers = ["lab-web02", "LAB-SQL01", "lab-web01", "lab-web01"]
>>> clean = sorted({s.upper() for s in servers})
>>> clean
['LAB-SQL01', 'LAB-WEB01', 'LAB-WEB02']
>>> for n, s in enumerate(clean, 1):
...     print(n, s)
...
1 LAB-SQL01
2 LAB-WEB01
3 LAB-WEB02
```

The `{...}` with curly braces made a **set**, which keeps one of each (Day 6), so the duplicate disappeared. In the REPL, a `...` prompt means it's waiting for the rest of the block; press Enter on an empty line to finish.

## Example

Save as `serverlist.py`, and make `C:\Lab\servers.txt` with a few names, a blank line, a comment and a duplicate.

```python
# serverlist.py - read servers.txt, clean it up, and print a numbered list.
path = r"C:\Lab\servers.txt"

with open(path, encoding="utf-8") as f:
    lines = f.read().splitlines()

servers = []
for line in lines:
    name = line.strip().upper()
    if name == "" or name.startswith("#"):   # skip blank lines and comments
        continue
    if name not in servers:                  # keep the first of any duplicates
        servers.append(name)

servers.sort()
print(f"{len(servers)} servers from {path}:")
for number, name in enumerate(servers, start=1):
    print(f"{number:>3}. {name}")
```

## Lab

1. Run `serverlist.py` against your `servers.txt`. Does it skip the blank line, the comment and the duplicate?
2. Add a name with spaces around it and one in lower case. Does the script still handle them?
3. Print only the web servers, using a list comprehension.
4. Print the list in reverse order without changing `servers`.
5. Make the script print a warning line for any name that doesn't start with `LAB-`.

## Check yourself

1. What's the difference between `sorted(servers)` and `servers.sort()`?

    ??? question "Answer"
        `sorted()` returns a new sorted list and leaves `servers` alone. `.sort()` sorts `servers` in place and returns `None`.

2. What numbers does `range(1, 4)` give?

    ??? question "Answer"
        1, 2 and 3. The stop value isn't included.

3. How does Python know which lines are inside a `for` loop?

    ??? question "Answer"
        They're indented under the line that ends with `:`. The first line back at the original indentation is after the loop.

4. Write a comprehension that gives the lengths of every name in `servers`.

    ??? question "Answer"
        `[len(name) for name in servers]`.
