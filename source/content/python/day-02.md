# Day 2: Values, variables and printing

**Goal:** store numbers and text in variables, do arithmetic, print clear results with f-strings, read input, and read Python's error messages instead of fearing them.

**Time:** about 20 minutes reading, 20 minutes lab.

## Read

### Values have types

Every value in Python has a **type**:

| Type | Examples | Used for |
| --- | --- | --- |
| `int` | `42`, `-1`, `1_000_000` | Whole numbers (the `_` is just for reading) |
| `float` | `3.5`, `0.25`, `1e6` | Numbers with a decimal point |
| `str` | `"LAB-WEB01"`, `'C:\\Lab'` | Text, in single or double quotes |
| `bool` | `True`, `False` | Yes or no |
| `NoneType` | `None` | "Nothing here yet" |

`type()` tells you what you've got: `type(42)` is `<class 'int'>`.

### Variables

A variable is a name for a value. Assign with `=`:

```python
server = "LAB-WEB01"
size_gb = 120
free_gb = 18.5
is_online = True
```

Names use lowercase letters, digits and underscores (`free_gb`, not `FreeGB` or `free-gb`), and can't start with a digit. They're case-sensitive: `server` and `Server` are different variables. There's no `$` and no declaring: the first assignment creates the variable.

!!! tip "Coming from PowerShell"
    No `$` in front of names, and `=` always means "assign". Comparisons use `==`, `!=`, `<` and `>` instead of `-eq`, `-ne`, `-lt` and `-gt` (Day 5). And Python is case-sensitive everywhere: `print` works, `Print` doesn't.

### Arithmetic

```python
size_gb = 120
free_gb = 18.5
used_gb = size_gb - free_gb      # 101.5
percent_free = free_gb / size_gb * 100
whole_days = 100 // 7            # 14: floor division drops the remainder
left_over = 100 % 7              # 2: the remainder
bytes_in_gb = 1024 ** 3          # ** is "to the power of"
```

`/` always gives a float (`10 / 2` is `5.0`); `//` gives a whole number. `round(percent_free, 1)` rounds to one decimal place.

### Printing, and f-strings

`print()` shows values, separated by spaces:

```python
print("Free:", free_gb, "GB")
```

For anything more than that, use an **f-string**: put `f` before the quotes and write expressions in `{}`:

```python
print(f"{server} has {free_gb} GB free of {size_gb} GB")
print(f"{server}: {percent_free:.1f}% free")
print(f"{'Server':<10} {'Free':>8}")
print(f"{server:<10} {free_gb:>8.1f}")
```

After a `:` inside the braces comes a format: `.1f` means one decimal place, `<10` means left-align in 10 characters, `>8` right-align in 8, and `,` adds thousands separators (`{1234567:,}` is `1,234,567`).

### Turning text into numbers, and back

`input()` asks a question and always returns **text**. Convert before doing arithmetic:

```python
size_text = input("Disk size in GB: ")
size_gb = float(size_text)
```

`int()`, `float()` and `str()` convert between types. Python never converts for you behind your back: `"120" + 5` is an error, not `125` and not `"1205"`.

!!! note "More than one way"
    Three ways to build the same line: `"Free: " + str(free_gb) + " GB"` (joining text), `"Free: {} GB".format(free_gb)` (the older `format` method you'll see in older scripts), and `f"Free: {free_gb} GB"`. Use f-strings in new code; recognize the others when reading.

### Reading an error

When something goes wrong, Python prints a **traceback**. Read it from the bottom up:

```text
Traceback (most recent call last):
  File "C:\Lab\Python\disk.py", line 3, in <module>
    total = size + 5
            ~~~~~^~~
TypeError: can only concatenate str (not "int") to str
```

The last line says what happened (`TypeError`) and why. The line above it shows which line of which file, and recent Pythons underline the exact part. Here, `size` was still text from `input()`: it needed `float()` first.

!!! warning "Security"
    Never use `eval()` to turn typed input into a number. It runs whatever is typed as Python code. Use `int()` or `float()`, which only accept numbers.

## Try it

In the REPL (`python`):

```pycon
>>> size_gb = 120
>>> free_gb = 18.5
>>> free_gb / size_gb * 100
15.416666666666668
>>> f"{free_gb / size_gb * 100:.1f}%"
'15.4%'
>>> type(10 / 2)
<class 'float'>
>>> "120" + 5
```

The last line fails on purpose: read the `TypeError`, then try `int("120") + 5`.

## Example

Save as `disk.py` and run with `py disk.py`.

```python
# disk.py - ask for a disk's size and free space, report the percent free.

server = input("Server name: ").strip().upper()  # strip() removes stray spaces
size_gb = float(input("Disk size in GB: "))      # input() gives text; float() makes it a number
free_gb = float(input("Free space in GB: "))

used_gb = size_gb - free_gb
percent_free = free_gb / size_gb * 100

print()  # an empty line
print(f"{'Server':<12}{'Size':>8}{'Used':>8}{'Free':>8}{'% free':>8}")
print(f"{server:<12}{size_gb:>8.1f}{used_gb:>8.1f}{free_gb:>8.1f}{percent_free:>8.1f}")
```

## Lab

1. Run `disk.py` with LAB-SQL01, 500 and 42. Check the percent free by hand.
2. Run it again and type `lots` for the size. Read the traceback: what's the error's type, and which line caused it?
3. Run it with a size of 0. What error do you get now, and why?
4. Add a line that also prints the free space in MB, with a thousands separator.
5. Rewrite one of the print lines using `.format()` instead of an f-string, so you'll recognize it in old scripts.

## Check yourself

1. What type does `input()` return, and why does that matter?

    ??? question "Answer"
        Always `str` (text). You must convert it with `int()` or `float()` before doing arithmetic.

2. What does `{percent:.1f}` do inside an f-string?

    ??? question "Answer"
        Shows the value of `percent` as a number with one decimal place.

3. What's the difference between `10 / 4` and `10 // 4`?

    ??? question "Answer"
        `10 / 4` is `2.5` (always a float); `10 // 4` is `2` (floor division, the whole-number part).

4. Where do you look first in a traceback?

    ??? question "Answer"
        The last line: the type of error and its message. The lines above it show where it happened.
