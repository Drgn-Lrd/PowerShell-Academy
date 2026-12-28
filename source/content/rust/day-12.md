# Day 12: Iterators and closures

**Goal:** process collections with iterator chains (`iter`, `map`, `filter`, `collect`, `sum`, `count` and friends), write closures, and know why a chain is as fast as the loop it replaces.

**Time:** about 25 minutes reading, 25 minutes lab.

## Read

### Closures

A **closure** is a function without a name, written inline:

```rust
let double = |n: u32| n * 2;
println!("{}", double(21));           // 42

let limit = 20.0;
let is_low = |percent: f64| percent < limit;     // uses `limit` from around it
println!("{}", is_low(8.4));          // true
```

- The parameters go between `| |`; the body follows. For more than one line, use braces: `|n| { let m = n * 2; m + 1 }`.
- Types can usually be left out; Rust works them out from how the closure is used.
- A closure can **capture** variables from where it's written, like `limit` above. A normal `fn` can't.

You met one yesterday in `sort_by(|a, b| ...)`.

### Iterators

An **iterator** hands out items one at a time. Every collection can give you one:

- `v.iter()` hands out **borrowed** items (`&T`): the collection is untouched.
- `v.iter_mut()` hands out `&mut T`, to change items in place.
- `v.into_iter()` hands out the items themselves and uses up the collection.

A `for` loop uses one behind the scenes: `for s in &servers` is `for s in servers.iter()`.

### Adapters and consumers

**Adapters** turn one iterator into another. Nothing runs until a **consumer** asks for the results:

```rust
let disks = vec![("C:", 120.0, 41.0), ("D:", 500.0, 42.0), ("L:", 200.0, 15.0)];

let low: Vec<&str> = disks
    .iter()
    .filter(|(_, size, free)| free / size * 100.0 < 10.0)   // keep only low disks
    .map(|(drive, _, _)| *drive)                             // keep just the drive letter
    .collect();                                              // consumer: build a Vec
// low == ["D:", "L:"]
```

| Adapters (make a new iterator) | Consumers (produce a result) |
| --- | --- |
| `map(f)` change each item | `collect()` into a `Vec`, `HashMap`, `String`... |
| `filter(f)` keep items where `f` is true | `sum()`, `count()`, `min()`, `max()` |
| `filter_map(f)` change and drop `None`s | `any(f)`, `all(f)` |
| `enumerate()` add a position number | `find(f)` the first match, as an `Option` |
| `take(n)`, `skip(n)` | `fold(start, f)` combine everything into one value |
| `rev()`, `zip(other)`, `chain(other)` | `for_each(f)` |

`collect` needs to know what to build. Give the variable a type (`Vec<&str>`, `HashMap<_, _>`), or use the "turbofish": `.collect::<Vec<_>>()`.

### Some useful chains

```rust
let sizes = [120, 500, 200];
let total: u32 = sizes.iter().sum();                                   // 820
let biggest = sizes.iter().max();                                      // Some(&500)
let any_huge = sizes.iter().any(|&s| s > 400);                         // true
let names: Vec<String> = (1..=3).map(|n| format!("LAB-WEB{n:02}")).collect();
let numbered: Vec<String> = names.iter().enumerate().map(|(i, n)| format!("{}. {n}", i + 1)).collect();
let ports: Vec<u16> = "80,443,x,1433".split(',').filter_map(|p| p.parse().ok()).collect();  // [80, 443, 1433]
```

`filter_map` with `.ok()` is the standard way to keep the values that parse and drop the rest.

### As fast as a loop

An iterator chain isn't a series of passes over the data, and it builds no lists in between. The compiler fuses the whole chain into one loop, and often a faster one, because it can skip bounds checks it knows are safe. These are called **zero-cost abstractions**: you pay nothing for the clearer code.

Chains are also **lazy**: `take(5)` on a million lines stops after five, and `find` stops at the first match.

!!! tip "Coming from PowerShell"
    An iterator chain is a pipeline: `map` is `ForEach-Object`, `filter` is `Where-Object`, `count` and `sum` are `Measure-Object`, `take(5)` is `Select-Object -First 5`, and a closure is a script block, with `|x|` instead of `$_`. Unlike a pipeline, nothing runs until a consumer like `collect` or `sum` asks for it.

!!! note "More than one way"
    A `for` loop and an iterator chain compile to much the same code, so choose for reading. A chain reads well for "take these, keep those, change them, add them up". A loop is clearer when each item needs several steps, early exits with explanations, or changes to more than one variable. Mixing both in one program is normal.

!!! warning "Security"
    `filter_map(|x| x.parse().ok())` silently drops everything that doesn't parse. That's right for picking numbers out of noise, but wrong for a config file, where a typo should be an error. When dropping bad input would hide a mistake, count what you skipped and report it, or collect into a `Result` (Day 13 shows how).

## Try it

```rust
fn main() {
    let sizes = [120, 500, 200, 80];
    let total: u32 = sizes.iter().sum();
    let big: Vec<u32> = sizes.iter().copied().filter(|&s| s >= 200).collect();
    let names: Vec<String> = (1..=3).map(|n| format!("LAB-WEB{n:02}")).collect();
    let ports: Vec<u16> = "80,443,x,1433".split(',').filter_map(|p| p.parse().ok()).collect();
    println!("{total} {big:?} {names:?} {ports:?}");
}
```

Then remove `: Vec<u16>` from `ports` and read the error: without the type, Rust can't tell what to parse the text into, or what to collect it into.

## Example

Day 11's counting, rewritten as iterator chains, plus a few questions answered in one line each:

```rust
// logchain - Day 11's log counting as iterator chains.
use std::collections::{BTreeMap, HashSet};

fn main() {
    let log = "\
LAB-WEB01 200
LAB-WEB01 200
LAB-WEB01 500
LAB-WEB02 200
LAB-WEB02 404
LAB-WEB02 500
LAB-WEB02 500
LAB-SQL01 200
this line is broken
LAB-SQL01 abc";

    // parse each line into (server, code), dropping lines that don't fit
    let entries: Vec<(&str, u16)> = log
        .lines()
        .filter_map(|line| {
            let (server, code) = line.split_once(' ')?;     // ? on an Option: give up on this line
            Some((server, code.parse().ok()?))
        })
        .collect();
    let skipped = log.lines().count() - entries.len();

    let per_code: BTreeMap<u16, usize> = entries.iter().fold(BTreeMap::new(), |mut map, (_, code)| {
        *map.entry(*code).or_insert(0) += 1;
        map
    });

    let error_count = entries.iter().filter(|(_, code)| *code >= 500).count();
    let servers_with_errors: HashSet<&str> =
        entries.iter().filter(|(_, code)| *code >= 500).map(|(server, _)| *server).collect();
    let all_ok = entries.iter().all(|(_, code)| *code < 500);
    let first_404 = entries.iter().find(|(_, code)| *code == 404);

    println!("{} entries, {skipped} line(s) skipped", entries.len());
    println!("Per status code: {per_code:?}");
    println!("{error_count} server errors, on {} server(s)", servers_with_errors.len());
    println!("All OK: {all_ok}");
    if let Some((server, _)) = first_404 {
        println!("First 404 came from {server}");
    }
}
```

- `"\` at the end of the first line lets a string continue on the next line without a leading newline.
- Inside the `filter_map` closure, `?` works on `Option`s: if `split_once` finds no space or the code doesn't parse, that line returns `None` and is dropped.
- `skipped` is counted, so dropped lines are reported rather than hidden.

## Lab

1. Run the example. How many lines were skipped, and why each?
2. Add a line that prints the servers in alphabetical order with no repeats, in one chain (hint: collect into a `BTreeSet`).
3. Replace the `fold` with a plain `for` loop. Which version is easier to read?
4. Use `max_by_key` to find the server with the most entries.
5. Change `log.lines()` to `log.lines().take(4)` and run it. Which numbers change?

## Check yourself

1. What can a closure do that a normal `fn` can't?

    ??? question "Answer"
        Capture variables from the code around it.

2. What's the difference between an adapter and a consumer?

    ??? question "Answer"
        An adapter (`map`, `filter`) makes a new iterator and runs nothing yet; a consumer (`collect`, `sum`, `count`) pulls the items through and produces a result.

3. Is an iterator chain slower than a `for` loop?

    ??? question "Answer"
        No. The compiler fuses it into one loop with no lists in between: a zero-cost abstraction.

4. What does `filter_map(|p| p.parse().ok())` do, and what's the risk?

    ??? question "Answer"
        Keeps the values that parse and drops the rest; the risk is silently hiding bad input that should have been an error.
