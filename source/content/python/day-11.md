# Day 11: CSV and JSON

**Goal:** read and write CSV files with the `csv` module, read and write JSON with the `json` module, and convert between the two.

**Time:** about 20 minutes reading, 25 minutes lab.

## Read

### Two formats you'll meet everywhere

- **CSV** (comma-separated values) is a table in a text file: a header row of column names, then one row per item. Excel opens it, and most tools export it, including PowerShell's `Export-Csv`.
- **JSON** (JavaScript Object Notation) holds nested data: lists inside objects inside lists. Web services return it (Day 16), and many config files use it.

Python reads both with modules in its standard library, so there's nothing to install.

### Reading CSV with DictReader

Here's `servers.csv`:

```text
name,role,ip,os
LAB-WEB01,web,10.10.20.21,Windows Server 2022
LAB-WEB02,web,10.10.20.22,Windows Server 2022
LAB-SQL01,sql,10.10.20.31,Windows Server 2022
```

```python
import csv

with open("servers.csv", newline="", encoding="utf-8") as f:
    for row in csv.DictReader(f):
        print(row["name"], row["ip"])
```

- `DictReader` uses the header row for names, so each `row` is a dictionary (Day 6): `{"name": "LAB-WEB01", "role": "web", ...}`.
- Open CSV files with `newline=""`. The `csv` module handles line endings itself, and without it you can get blank rows on Windows.
- Every value comes back as a **string**, even numbers. Convert with `int()` or `float()` when you need to do arithmetic.
- A file saved from Excel may start with a hidden byte-order mark, which turns the first column's name into `"\ufeffname"`. Open it with `encoding="utf-8-sig"` to strip it.

### Writing CSV with DictWriter

```python
rows = [
    {"name": "LAB-WEB01", "status": "OK"},
    {"name": "LAB-SQL01", "status": "Critical"},
]
with open("status.csv", "w", newline="", encoding="utf-8") as f:
    writer = csv.DictWriter(f, fieldnames=["name", "status"])
    writer.writeheader()
    writer.writerows(rows)
```

`fieldnames` sets the columns and their order. A value with a comma or quote in it is quoted for you, which is the main reason to use the module rather than joining strings with commas.

### JSON

```python
import json

data = {"server": "LAB-WEB01", "disks": [{"drive": "C:", "free_gb": 41.0}], "patched": True}

text = json.dumps(data, indent=2)      # a dictionary to JSON text
back = json.loads(text)                # JSON text to a dictionary
print(back["disks"][0]["free_gb"])     # 41.0
```

To and from files, use `json.dump(data, f)` and `json.load(f)` (no `s`). JSON's types map straight onto Python's:

| JSON | Python |
| --- | --- |
| object `{}` | `dict` |
| array `[]` | `list` |
| string | `str` |
| number | `int` or `float` |
| `true` / `false` | `True` / `False` |
| `null` | `None` |

`indent=2` makes the output readable; leave it out for compact output. `sort_keys=True` sorts keys, which makes two files easy to compare.

### Converting between them

CSV is flat; JSON can nest. A list of `DictReader` rows is already a list of dictionaries, so `json.dump(list(reader), f)` writes it as JSON. Going the other way, each item must be flat (no lists inside) to become one CSV row.

!!! tip "Coming from PowerShell"
    `csv.DictReader` is `Import-Csv`, `DictWriter` is `Export-Csv -NoTypeInformation`, and `json.load` / `json.dumps(indent=2)` are `Get-Content | ConvertFrom-Json` and `ConvertTo-Json`. One difference: `ConvertTo-Json` stops at a depth of 2 by default and quietly flattens deeper data, while Python writes the whole structure.

!!! note "More than one way"
    For a table you only read and write, the `csv` module is enough. For sorting, grouping and totals across thousands of rows, the `pandas` package (Day 15 covers installing packages) is much quicker to write, at the cost of a large dependency. For settings files, Python also reads TOML with the built-in `tomllib`.

!!! warning "Security"
    A CSV value that starts with `=`, `+`, `-` or `@` can run as a formula when someone opens the file in Excel. If a report you write includes text from outside (log lines, user names, page titles), put a `'` in front of any value that starts with one of those characters.

## Try it

```pycon
>>> import json
>>> data = {"server": "LAB-WEB01", "ports": [80, 443], "patched": True, "owner": None}
>>> print(json.dumps(data, indent=2))
{
  "server": "LAB-WEB01",
  "ports": [
    80,
    443
  ],
  "patched": true,
  "owner": null
}
>>> json.loads('{"free_gb": 41.5}')["free_gb"] * 2
83.0
```

## Example

Read `servers.csv` (from the Read section) from the script's own folder, add a full domain name column, and write the result as both CSV and JSON:

```python
# inventory.py - add an fqdn column to servers.csv and save it as CSV and JSON.
import csv
import json
from pathlib import Path

HERE = Path(__file__).parent          # the folder this script is in
DOMAIN = "lab.local"


def load_servers(path):
    """Return the rows of a CSV file as a list of dictionaries."""
    with open(path, newline="", encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def main():
    servers = load_servers(HERE / "servers.csv")
    for s in servers:
        s["fqdn"] = f"{s['name'].lower()}.{DOMAIN}"

    columns = list(servers[0].keys())          # the original columns, then fqdn
    with open(HERE / "servers-out.csv", "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=columns)
        writer.writeheader()
        writer.writerows(servers)

    with open(HERE / "servers.json", "w", encoding="utf-8") as f:
        json.dump(servers, f, indent=2)

    roles = sorted({s["role"] for s in servers})
    print(f"{len(servers)} servers ({', '.join(roles)}): wrote servers-out.csv and servers.json")


if __name__ == "__main__":
    main()
```

`Path(__file__).parent` finds files next to the script, so it works from any folder and from Task Scheduler (Day 18).

## Lab

1. Save `servers.csv` from the Read section next to `inventory.py`, run it, and open both output files.
2. Add a `patched` column with `"yes"` for the web servers and `"no"` for the others.
3. Write a second script that reads `servers.json` and prints only the servers whose role is `sql`.
4. Add a row to `servers.csv` whose `os` value has a comma in it (`"Windows Server 2022, Core"`, in quotes). Run the script and open `servers-out.csv` in Notepad: how did `DictWriter` handle the comma?
5. Open `servers.csv` in Excel, save it as **CSV UTF-8**, and run the script again. What would happen with `encoding="utf-8"` instead of `"utf-8-sig"`?

## Check yourself

1. What does `csv.DictReader` give you for each row?

    ??? question "Answer"
        A dictionary keyed by the header row's column names, with every value as a string.

2. Why open CSV files with `newline=""`?

    ??? question "Answer"
        The `csv` module handles line endings itself; without it you can get blank rows between lines on Windows.

3. What's the difference between `json.dump` and `json.dumps`?

    ??? question "Answer"
        `dump` writes JSON to a file; `dumps` returns it as a string. `load` and `loads` are the same pair for reading.

4. What does JSON's `null` become in Python?

    ??? question "Answer"
        `None`.
