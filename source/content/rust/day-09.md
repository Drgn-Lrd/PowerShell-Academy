# Day 9: Enums and match

**Goal:** model "one of these" with enums, including variants that carry data, handle every case with `match`, use `Option` instead of null, and keep short cases short with `if let`.

**Time:** about 20 minutes reading, 30 minutes lab.

## Read

### Enums: one of a fixed set

An **enum** is a type whose value is exactly one of a list of **variants**:

```rust
#[derive(Debug, Clone, Copy, PartialEq)]
enum Status {
    Ok,
    Warning,
    Critical,
}

let s = Status::Warning;
```

Compared with a string like `"Warning"`, an enum can't be misspelled (`Status::Warnign` doesn't compile), and the compiler knows every possible value.

### Variants that carry data

Each variant can hold its own data, of its own shape:

```rust
enum Check {
    Up { ms: u32 },                  // named fields, like a struct
    Slow { ms: u32, limit_ms: u32 },
    Down(String),                    // one value, like a tuple
    Unknown,                         // nothing
}

let c = Check::Down(String::from("connection refused"));
```

This is one of Rust's best features: "the server is down, and here's why" is one value, and the reason can't exist without the Down.

### match: every case, by name

```rust
let line = match c {
    Check::Up { ms } => format!("up in {ms} ms"),
    Check::Slow { ms, limit_ms } => format!("slow: {ms} ms, over the {limit_ms} ms limit"),
    Check::Down(reason) => format!("DOWN: {reason}"),
    Check::Unknown => String::from("not checked"),
};
```

Each **arm** has a pattern, `=>`, and an expression. The pattern can pull the data out (`ms`, `reason`). The compiler checks the arms are **exhaustive**: leave one out and it won't compile, which means adding a new variant later shows you every `match` that needs updating.

```text
error[E0004]: non-exhaustive patterns: `Check::Unknown` not covered
```

`_` matches anything; use it on purpose, not to silence the check. A **guard** adds a condition: `Check::Up { ms } if ms > 500 => ...`.

### Option: no null

Rust has no null. A value that might be missing is an `Option<T>`, a built-in enum:

```rust
enum Option<T> {
    Some(T),
    None,
}
```

```rust
let servers = vec!["LAB-WEB01", "LAB-SQL01"];
let found: Option<&&str> = servers.iter().find(|s| s.contains("SQL"));
match found {
    Some(name) => println!("Found {name}"),
    None => println!("No SQL server in the list"),
}
```

You can't use the value inside an `Option` without saying what happens when it's `None`. That's the whole point: no "null reference" crashes. Handy methods: `.unwrap_or(default)`, `.is_some()`, `.is_none()`. `.unwrap()` takes the value and **stops the program** on `None`; Day 10 says when that's acceptable.

### if let and let else

When you care about only one case, `match` is long-winded. `if let` handles just one pattern:

```rust
if let Some(name) = found {
    println!("Found {name}");
}
```

`let ... else` takes the value or leaves the function:

```rust
let Some(name) = found else {
    println!("Nothing found");
    return;
};
println!("Working on {name}");
```

### Methods on enums

Enums can have `impl` blocks, just like structs:

```rust
impl Status {
    fn label(self) -> &'static str {
        match self {
            Status::Ok => "OK",
            Status::Warning => "Warning",
            Status::Critical => "Critical",
        }
    }
}
```

!!! tip "Coming from PowerShell"
    PowerShell's `enum` is a set of named numbers; a Rust enum variant can carry its own data. `Option` replaces checking for `$null`, and the compiler makes sure you checked. `match` is `switch` that must cover every case.

!!! note "More than one way"
    With one case that matters, use `if let`. With a value you need or else give up, `let ... else`. With several cases, `match`. And for simple fallbacks on an `Option`, `unwrap_or` and friends are often one line.

!!! warning "Security"
    Use `_` in a `match` sparingly. A catch-all arm that does something permissive, like treating any unknown status as OK, means a new status added later is quietly treated as fine. List the cases, and let the compiler tell you when one is new.

## Try it

```rust
#[derive(Debug)]
enum Status {
    Ok,
    Warning,
    Critical,
}

fn status_for(percent: f64) -> Status {
    if percent < 10.0 {
        Status::Critical
    } else if percent < 20.0 {
        Status::Warning
    } else {
        Status::Ok
    }
}

fn main() {
    for p in [34.2, 16.2, 7.5] {
        let s = status_for(p);
        let note = match s {
            Status::Ok => "nothing to do",
            Status::Warning => "plan a clean-up",
            Status::Critical => "act now",
        };
        println!("{p:>5.1}% {s:?}: {note}");
    }
}
```

Then delete the `Status::Critical` arm and run `cargo check`.

## Example

Health checks as an enum with data, turned into report lines with `match`:

```rust
// health - each check result is one enum value, and match turns it into a report line.

enum Health {
    Up { ms: u32 },
    Slow { ms: u32, limit_ms: u32 },
    Down(String),
    NotChecked,
}

impl Health {
    fn is_problem(&self) -> bool {
        matches!(self, Health::Slow { .. } | Health::Down(_))
    }

    fn line(&self, server: &str) -> String {
        match self {
            Health::Up { ms } => format!("{server:<10} UP    {ms} ms"),
            Health::Slow { ms, limit_ms } => format!("{server:<10} SLOW  {ms} ms (limit {limit_ms} ms)"),
            Health::Down(reason) => format!("{server:<10} DOWN  {reason}"),
            Health::NotChecked => format!("{server:<10} ----  not checked"),
        }
    }
}

fn find_server<'a>(results: &'a [(&'a str, Health)], name: &str) -> Option<&'a Health> {
    results.iter().find(|(s, _)| *s == name).map(|(_, h)| h)
}

fn main() {
    let results = [
        ("LAB-WEB01", Health::Up { ms: 42 }),
        ("LAB-WEB02", Health::Slow { ms: 2400, limit_ms: 1000 }),
        ("LAB-SQL01", Health::Down(String::from("port 1433 refused the connection"))),
        ("LAB-FS01", Health::NotChecked),
    ];

    for (server, health) in &results {
        println!("{}", health.line(server));
    }

    let problems = results.iter().filter(|(_, h)| h.is_problem()).count();
    println!("{problems} problem(s)");

    if let Some(Health::Down(reason)) = find_server(&results, "LAB-SQL01") {
        println!("LAB-SQL01 needs a ticket: {reason}");
    }
}
```

- `matches!` is a short way to ask "does this value fit this pattern?"; `{ .. }` and `_` ignore the data.
- The `'a` in `find_server` is a **lifetime**: it tells the compiler the returned reference points into `results`, so it can't outlive it. You'll rarely need to write one; the compiler asks when it can't work it out.

## Lab

1. Run the example. Which servers count as problems?
2. Add a variant `Unreachable` (no data) and run `cargo check` before changing anything else. Which `match` does the compiler point at? Fix it.
3. Add a guard so an `Up` slower than 500 ms prints `UP (slowish)`.
4. Use `let ... else` in `main` to get LAB-WEB02's health or print "not found" and stop.
5. Change `find_server` to look for `"LAB-XX99"` and handle the `None` with `if let ... else`.

## Check yourself

1. What does it mean that `match` is exhaustive?

    ??? question "Answer"
        Every possible value must be covered by an arm, or the code won't compile.

2. What replaces null in Rust?

    ??? question "Answer"
        `Option<T>`: `Some(value)` or `None`, and the compiler makes you handle both.

3. When is `if let` better than `match`?

    ??? question "Answer"
        When only one pattern matters and everything else can be ignored.

4. Why is a catch-all `_` arm risky?

    ??? question "Answer"
        New variants added later fall into it silently, instead of the compiler pointing out every match that needs to handle them.
