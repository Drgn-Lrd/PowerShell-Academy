# Day 11: Collections

**Goal:** keep many values in the standard library's three workhorse collections, `Vec`, `HashMap` and `HashSet`: add, find, change and remove items, and choose the right one for the job.

**Time:** about 20 minutes reading, 30 minutes lab.

## Read

### Vec: a list that grows

A `Vec<T>` holds any number of values of one type, in order:

```rust
let mut servers: Vec<String> = Vec::new();
servers.push(String::from("LAB-WEB01"));
servers.push(String::from("LAB-SQL01"));

let ports = vec![80, 443, 1433];        // vec! makes one with values in it

println!("{}", servers.len());           // 2
println!("{}", ports[1]);                // 443: counting starts at 0
```

- `ports[5]` **panics** if there's no item 5. `ports.get(5)` returns an `Option` (Day 9) instead: `Some(&value)` or `None`.
- `push` adds to the end, `pop` removes from the end (returning an `Option`), `insert(i, v)` and `remove(i)` work at a position.
- `contains(&value)` checks whether a value is in it; `sort()` sorts it in place, `dedup()` removes repeats that sit next to each other.
- Looping: `for s in &servers` borrows each item (Day 7), `for s in &mut servers` lets you change them, and `for s in servers` takes the items and uses up the `Vec`.

### HashMap: look things up by key

A `HashMap<K, V>` stores values under keys, like a PowerShell hashtable or a Python dictionary:

```rust
use std::collections::HashMap;

let mut owner: HashMap<String, String> = HashMap::new();
owner.insert(String::from("LAB-WEB01"), String::from("Web team"));
owner.insert(String::from("LAB-SQL01"), String::from("Data team"));

match owner.get("LAB-SQL01") {
    Some(team) => println!("LAB-SQL01 belongs to {team}"),
    None => println!("No owner recorded"),
}
owner.remove("LAB-WEB01");
println!("{}", owner.contains_key("LAB-WEB01"));    // false
```

`get` returns an `Option`, because the key might not be there. `insert` replaces any value already under that key.

### The entry API: counting

The most common job for a map is counting. `entry` finds a key's slot, and `or_insert` fills it if it's empty:

```rust
let codes = [200, 404, 200, 500, 200, 500];
let mut counts: HashMap<u16, u32> = HashMap::new();
for code in codes {
    *counts.entry(code).or_insert(0) += 1;
}
// counts: {200: 3, 404: 1, 500: 2}, in no particular order
```

`or_insert(0)` returns a `&mut u32` to the count, and `*` reaches through it to add 1.

A `HashMap` has **no order**: printing it twice can list the keys differently. To print in order, copy the pairs into a `Vec` and sort it, or use a `BTreeMap`, which keeps its keys sorted.

### HashSet: unique values

A `HashSet<T>` holds each value at most once, and answers "is this in it?" quickly:

```rust
use std::collections::HashSet;

let expected: HashSet<&str> = ["LAB-WEB01", "LAB-WEB02", "LAB-SQL01"].into_iter().collect();
let scanned: HashSet<&str> = ["LAB-WEB01", "LAB-SQL01", "LAB-FAKE99"].into_iter().collect();

let missing: Vec<_> = expected.difference(&scanned).collect();     // in expected, not scanned
let extra: Vec<_> = scanned.difference(&expected).collect();       // scanned, not expected
let both: Vec<_> = expected.intersection(&scanned).collect();
```

`insert` returns `false` when the value was already there, which is a quick way to spot duplicates.

### Choosing

| You need | Use |
| --- | --- |
| Items in order, by position | `Vec` |
| To find a value by a key, or count things | `HashMap` (or `BTreeMap` for sorted keys) |
| Each value once, or to compare two groups | `HashSet` (or `BTreeSet` for sorted) |

!!! tip "Coming from PowerShell"
    `Vec` is a `[System.Collections.Generic.List[T]]` (not `@()`, which makes a new array on every `+=`), `HashMap` is `@{}`, and `HashSet` is `[System.Collections.Generic.HashSet[T]]`. `Compare-Object` does what `difference` does here. One difference: a PowerShell hashtable's keys ignore case by default; a Rust map's don't, so `"lab-web01"` and `"LAB-WEB01"` are two keys.

!!! note "More than one way"
    To find servers missing from a scan you could loop over one `Vec` calling `contains` on the other (fine for a handful, slow for thousands, because it checks every item each time), sort both and walk them together, or put them in `HashSet`s and use `difference` (the clearest and fastest for most sizes). Reach for the set.

!!! warning "Security"
    Indexing with `[i]` panics on a bad position, and a panic in a tool someone runs from a scheduled task leaves only a stack message in a log. When a position or key comes from outside (a file, an argument), use `get` and handle `None`.

## Try it

```rust
use std::collections::HashMap;

fn main() {
    let codes = [200, 404, 200, 500, 200, 500, 302];
    let mut counts: HashMap<u16, u32> = HashMap::new();
    for code in codes {
        *counts.entry(code).or_insert(0) += 1;
    }
    println!("{counts:?}");                     // run it twice: the order can change
    let mut sorted: Vec<_> = counts.into_iter().collect();
    sorted.sort();
    println!("{sorted:?}");
}
```

## Example

Count log entries per status code, and compare the servers a scan covered with the ones it should have:

```rust
// logcount - count status codes per server, and find servers missing from a scan.
use std::collections::{BTreeMap, HashMap, HashSet};

fn main() {
    // server, status code: as if read from a log
    let entries = [
        ("LAB-WEB01", 200), ("LAB-WEB01", 200), ("LAB-WEB01", 500),
        ("LAB-WEB02", 200), ("LAB-WEB02", 404), ("LAB-WEB02", 500), ("LAB-WEB02", 500),
        ("LAB-SQL01", 200),
    ];

    // status code -> count, kept in code order by BTreeMap
    let mut per_code: BTreeMap<u16, u32> = BTreeMap::new();
    // server -> its error count
    let mut errors: HashMap<&str, u32> = HashMap::new();
    for (server, code) in entries {
        *per_code.entry(code).or_insert(0) += 1;
        if code >= 500 {
            *errors.entry(server).or_insert(0) += 1;
        }
    }

    println!("Entries per status code:");
    for (code, n) in &per_code {
        println!("  {code}: {n}");
    }

    let mut worst: Vec<(&str, u32)> = errors.into_iter().collect();
    worst.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(b.0)));     // most errors first, then by name
    println!("Server errors:");
    for (server, n) in &worst {
        println!("  {server}: {n}");
    }

    let expected: HashSet<&str> = ["LAB-WEB01", "LAB-WEB02", "LAB-SQL01", "LAB-FS01"].into_iter().collect();
    let scanned: HashSet<&str> = entries.iter().map(|(server, _)| *server).collect();
    let mut missing: Vec<&&str> = expected.difference(&scanned).collect();
    missing.sort();
    if missing.is_empty() {
        println!("Every expected server is in the log.");
    } else {
        println!("Missing from the log: {missing:?}");
    }
}
```

- `sort_by` takes a **closure** (a small inline function, `|a, b| ...`) that compares two items; tomorrow covers closures properly. `b.1.cmp(&a.1)` compares the counts backwards, for "most first".
- `entries.iter().map(...).collect()` builds the set from the log; Day 12 explains that line too.

## Lab

1. Run the example. Which server has the most errors, and which is missing from the log?
2. Add three more entries, one of them for a server that isn't on the expected list. Print the servers that are in the log but not expected.
3. Change `per_code` to a `HashMap` and run it several times. What changes in the output?
4. Make a `HashMap<&str, Vec<u16>>` that keeps every status code each server returned, using `entry(server).or_insert_with(Vec::new).push(code)`, and print it sorted by server.
5. Use `HashSet::insert`'s return value to print any server name that appears twice in a list of names.

## Check yourself

1. What's the difference between `v[3]` and `v.get(3)`?

    ??? question "Answer"
        `v[3]` panics if there's no item 3; `v.get(3)` returns `Some(&item)` or `None`.

2. What does `*counts.entry(key).or_insert(0) += 1` do?

    ??? question "Answer"
        Finds the key's count, starting it at 0 if the key is new, and adds 1 to it.

3. Why might a `HashMap` print in a different order each time?

    ??? question "Answer"
        It keeps no order. Sort the pairs into a `Vec`, or use a `BTreeMap`, for a fixed order.

4. Which collection would you use to find servers missing from a scan?

    ??? question "Answer"
        Two `HashSet`s and `difference`.
