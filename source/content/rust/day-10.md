# Day 10: Error handling

**Goal:** handle failures with `Result`, pass errors up with `?`, know when `unwrap` and `expect` are acceptable, write error messages a person can act on, and return errors from `main` with an exit code.

**Time:** about 25 minutes reading, 30 minutes lab.

## Read

### Two kinds of failure

- A **bug**, a "this can't happen" state, stops the program with a **panic**: it prints a message and exits. `unwrap()` on a `None`, an index past the end of a list, and integer overflow in a debug build all panic.
- An **expected failure** (a missing file, a bad number in a config, a server that doesn't answer) is a value your code handles: a `Result`.

### Result

`Result` is an enum like `Option`, with a value for success and one for failure:

```rust
enum Result<T, E> {
    Ok(T),
    Err(E),
}
```

Functions that can fail return one:

```rust
let parsed: Result<u32, std::num::ParseIntError> = "42".parse::<u32>();
match parsed {
    Ok(n) => println!("Got {n}"),
    Err(e) => println!("Not a number: {e}"),
}
```

As with `Option`, you can't use the value without deciding what happens on `Err`.

### ? : pass the error up

Most of the time a function can't fix an error itself; it should hand it to its caller. The `?` operator does that in one character:

```rust
use std::fs;
use std::io;

fn read_limit(path: &str) -> Result<String, io::Error> {
    let text = fs::read_to_string(path)?;    // on Err, return the error from read_limit now
    Ok(text.trim().to_string())
}
```

`?` means: if this is `Ok`, take the value and carry on; if it's `Err`, return that error from this function straight away. It only works in a function that itself returns a `Result` (or `Option`).

### Errors of different kinds

Reading a number from a file can fail two ways: the file (`io::Error`) or the number (`ParseIntError`). A function returning both needs an error type that can hold either. The simplest is a **boxed error**, `Box<dyn std::error::Error>`, which `?` converts into for you:

```rust
use std::error::Error;

fn read_number(path: &str) -> Result<u32, Box<dyn Error>> {
    let text = std::fs::read_to_string(path)?;
    let n: u32 = text.trim().parse()?;
    Ok(n)
}
```

Day 15's `anyhow` crate makes this even easier, and adds context to each error.

### Messages a person can act on

"invalid digit found in string" doesn't say which file or which value. Add the context where you know it, with `map_err`:

```rust
let text = std::fs::read_to_string(path)
    .map_err(|e| format!("can't read the limit file {path}: {e}"))?;
let n: u32 = text.trim().parse()
    .map_err(|e| format!("{path} should hold a whole number, but has {:?}: {e}", text.trim()))?;
```

A `String` turns into a `Box<dyn Error>` automatically, so `?` still works. Each message says what was being done, to which file, and what was found.

### unwrap and expect

`.unwrap()` takes the `Ok` value and **panics** on `Err`. `.expect("message")` does the same with your message. They're acceptable:

- in quick experiments and tests,
- when a failure really is a bug: `"10.10.20.21".parse::<std::net::IpAddr>().expect("hard-coded address is valid")`.

In a tool someone runs on a server, a panic message ("thread 'main' panicked at src/main.rs:12:44") isn't something an operator can act on. Return an error with a message instead.

### main can return a Result

```rust
use std::error::Error;

fn main() -> Result<(), Box<dyn Error>> {
    let n = read_number("limit.txt")?;
    println!("Limit: {n}");
    Ok(())
}
```

If `main` returns an `Err`, the program prints `Error: ` and the error (in its debug form) and exits with code **1**. For full control over the message and the exit code, handle the error in `main` yourself and call `std::process::exit(2)`.

!!! tip "Coming from PowerShell"
    `Result` and `?` replace `try`/`catch` and `-ErrorAction Stop`: a function's return type says it can fail, and the caller can't forget to deal with it. A panic is like an unhandled terminating error.

!!! note "More than one way"
    On an `Err` you can pass it up with `?` (the usual case), handle it with `match` (when you can do something useful, like a default), use `unwrap_or` or `unwrap_or_else` for a fallback value, or `expect` it (only when failure would be a bug). Start with `?`, and add context with `map_err`.

!!! warning "Security"
    Error messages end up in logs and tickets. Say which file or setting was wrong, but never include a password, key or token in the message, even when that's what failed to parse.

## Try it

```rust
fn main() {
    for text in ["42", " 7 ", "4x2", "-3", ""] {
        match text.trim().parse::<u32>() {
            Ok(n) => println!("{text:?} -> {n}"),
            Err(e) => println!("{text:?} -> error: {e}"),
        }
    }
}
```

Read each error. Then change `u32` to `i32` and run it again: which line changes, and why?

## Example

Read a disk limit from a file next to the program, with a clear message for each way it can fail, and an exit code a scheduled task can act on:

```rust
// limitcheck - read a percent limit from limit.txt and check it, with a useful message for every failure.
use std::error::Error;
use std::fs;
use std::path::{Path, PathBuf};
use std::process;

/// Read a whole-number percent (1 to 99) from the file at `path`.
fn read_limit(path: &Path) -> Result<u32, Box<dyn Error>> {
    let text = fs::read_to_string(path)
        .map_err(|e| format!("can't read {}: {e}", path.display()))?;
    let value = text.trim();
    if value.is_empty() {
        return Err(format!("{} is empty: it should hold a percent, like 15", path.display()).into());
    }
    let n: u32 = value
        .parse()
        .map_err(|e| format!("{} should hold a whole number, but has {value:?}: {e}", path.display()))?;
    if !(1..=99).contains(&n) {
        return Err(format!("{} holds {n}, but the limit must be between 1 and 99", path.display()).into());
    }
    Ok(n)
}

fn limit_path() -> PathBuf {
    // next to the program, wherever it's run from (like Python's Path(__file__).parent)
    std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(|dir| dir.join("limit.txt")))
        .unwrap_or_else(|| PathBuf::from("limit.txt"))
}

fn main() {
    let path = limit_path();
    let limit = match read_limit(&path) {
        Ok(n) => n,
        Err(e) => {
            eprintln!("limitcheck: {e}");
            process::exit(2);
        }
    };

    let percent_free = 8.4; // Day 13 reads real numbers from a file
    if percent_free < limit as f64 {
        println!("BELOW LIMIT: {percent_free}% free, limit {limit}%");
        process::exit(1);
    }
    println!("OK: {percent_free}% free, limit {limit}%");
}
```

- `eprintln!` writes to the error stream, so a scheduled task's log separates errors from normal output.
- Exit codes: 0 OK, 1 below the limit, 2 the program couldn't check. A task or a script can tell the three apart.
- `.into()` turns a `String` into the boxed error type.

## Lab

1. Build the example with `cargo build`, then put `limit.txt` next to the `.exe` in `target\debug`. Try it with `15`, `abc`, an empty file, `150`, and no file at all. Read each message.
2. Check the exit code after each run: `$LASTEXITCODE` in PowerShell, `echo %ERRORLEVEL%` in Command Prompt.
3. Replace the `match` in `main` with `let limit = read_limit(&path).unwrap();` and try the bad files again. Compare the messages: which would you rather find in a log at 3 AM?
4. Change `main` to return `Result<(), Box<dyn Error>>` and use `?`. What does the message look like now, and what exit code does it give?
5. Add a second line to `limit.txt` for a warning level, and read both, with a clear message if the second line is missing.

## Check yourself

1. What's the difference between a panic and an `Err`?

    ??? question "Answer"
        A panic stops the program (for bugs and impossible states); an `Err` is a value the caller handles (for expected failures).

2. What does `?` do?

    ??? question "Answer"
        On `Ok`, gives the value and carries on; on `Err`, returns the error from the current function at once.

3. When are `unwrap` and `expect` acceptable?

    ??? question "Answer"
        In experiments and tests, and when a failure would be a bug, such as parsing a value written into the program.

4. What exit code does a program give when `main` returns an `Err`?

    ??? question "Answer"
        1, after printing the error. Use `std::process::exit` for other codes.
