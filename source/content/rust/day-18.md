# Day 18: Testing

**Goal:** write unit tests with `#[test]`, run them with `cargo test`, use `assert!`, `assert_eq!` and `#[should_panic]`, test functions that return errors, and keep examples in documentation honest with doc tests.

**Time:** about 25 minutes reading, 30 minutes lab.

## Read

### Tests live next to the code

Rust's tests are built in. Put them in a module at the bottom of the file they test:

```rust
pub fn percent_free(size_gb: f64, free_gb: f64) -> f64 {
    if size_gb <= 0.0 { 0.0 } else { free_gb / size_gb * 100.0 }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn half_free() {
        assert_eq!(percent_free(200.0, 100.0), 50.0);
    }

    #[test]
    fn zero_size_is_zero() {
        assert_eq!(percent_free(0.0, 0.0), 0.0);
    }
}
```

- `#[test]` marks a function as a test. It passes if it returns without panicking.
- `#[cfg(test)]` compiles the module only for `cargo test`, so tests add nothing to the real program.
- `use super::*;` brings in everything from the file above, private functions included: unit tests can test private code.

### cargo test

```text
> cargo test
running 2 tests
test tests::half_free ... ok
test tests::zero_size_is_zero ... ok

test result: ok. 2 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s
```

`cargo test half` runs only tests whose names contain `half`. Output from `println!` is hidden for passing tests; `cargo test -- --nocapture` shows it.

### The assertions

```rust
assert!(status == Status::Ok);                          // true or panic
assert_eq!(status_for(15.0), Status::Warning);          // equal, or panic showing both
assert_ne!(a, b);                                       // not equal
assert!(p > 8.3 && p < 8.5, "percent was {p}");         // a message of your own
assert!(matches!(parse_line("x"), Err(_)));             // matches a pattern
```

When `assert_eq!` fails it prints both values (the number in brackets is the test thread's id):

```text
thread 'tests::levels_at_the_edges' (4512) panicked at src/lib.rs:67:9:
assertion `left == right` failed
  left: Critical
 right: Warning
```

Comparing floating-point numbers exactly is fragile (`0.1 + 0.2 != 0.3`); check they're close instead, as the `p > 8.3 && p < 8.5` line does.

### Testing errors

A function that returns a `Result` should have tests for its errors too:

```rust
#[test]
fn rejects_a_short_line() {
    let err = parse_line("LAB-WEB01 C:").unwrap_err();
    assert!(err.contains("4 fields"), "unexpected error: {err}");
}
```

A test can also return a `Result`, and use `?`:

```rust
#[test]
fn reads_a_good_line() -> Result<(), String> {
    let disk = parse_line("LAB-WEB01 C: 120 41")?;
    assert_eq!(disk.server, "LAB-WEB01");
    Ok(())
}
```

For code that's **meant** to panic, add `#[should_panic(expected = "part of the message")]`.

### Doc tests

Code in a `///` comment is compiled and run by `cargo test` (for a library crate), so the examples in your documentation can't go out of date:

```rust
/// Return the status for a percent free.
///
/// ```
/// use diskstatus::{status_for, Status};
/// assert_eq!(status_for(8.4), Status::Critical);
/// ```
pub fn status_for(percent: f64) -> Status { ... }
```

### Integration tests

Files in a `tests` folder beside `src` are **integration tests**: each is compiled as a separate crate that uses your library from outside, through its public items only, the way a user would. Unit tests check the pieces; integration tests check that the public surface fits together.

!!! tip "Coming from PowerShell"
    `#[test]` functions are Pester `It` blocks, `mod tests` is a `Describe`, `assert_eq!(a, b)` is `$a | Should -Be $b`, and `#[should_panic]` is `{ ... } | Should -Throw`. The big difference: Rust's tests sit in the same file as the code and need nothing installed.

!!! note "More than one way"
    Unit tests in `mod tests` check functions, private ones included. Integration tests in `tests\` check the library from outside. Doc tests check the examples in the documentation. For a command-line tool, the `assert_cmd` crate can run the finished `.exe` with arguments and check its output and exit code. Most tools need the first two; add the others as they help.

!!! warning "Security"
    Tests must never touch real servers or production data. Use made-up names like LAB-WEB01, write files to a temporary folder (`std::env::temp_dir()` with a unique name), and keep passwords and keys out of test code entirely; a test file in source control is read by everyone.

## Try it

`cargo new --lib trytest`, then replace `src/lib.rs` with:

```rust
pub fn double(n: i32) -> i32 {
    n * 2
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn doubles() {
        assert_eq!(double(21), 42);
    }

    #[test]
    fn wrong_on_purpose() {
        assert_eq!(double(2), 5);
    }
}
```

Run `cargo test`, read how the failure is reported, then fix the second test.

## Example

A small library with a status function, a line parser, and tests for the edges and the errors. Make it with `cargo new --lib diskstatus` and replace `src/lib.rs`:

```rust
//! diskstatus: disk status levels and a parser for "SERVER DRIVE SIZE FREE" lines.

/// How healthy a disk is. Variants compare in order: Ok < Warning < Critical.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Status {
    Ok,
    Warning,
    Critical,
}

/// Return the status for a percent free: Critical below 10, Warning below 20, otherwise Ok.
///
/// ```
/// use diskstatus::{status_for, Status};
/// assert_eq!(status_for(8.4), Status::Critical);
/// assert_eq!(status_for(20.0), Status::Ok);
/// ```
pub fn status_for(percent: f64) -> Status {
    if percent < 10.0 {
        Status::Critical
    } else if percent < 20.0 {
        Status::Warning
    } else {
        Status::Ok
    }
}

/// One disk read from a line.
#[derive(Debug, PartialEq)]
pub struct Disk {
    pub server: String,
    pub drive: String,
    pub size_gb: f64,
    pub free_gb: f64,
}

impl Disk {
    pub fn percent_free(&self) -> f64 {
        if self.size_gb <= 0.0 { 0.0 } else { self.free_gb / self.size_gb * 100.0 }
    }
}

/// Parse a line like `LAB-WEB01 C: 120 41` (server, drive, size GB, free GB).
pub fn parse_line(line: &str) -> Result<Disk, String> {
    let fields: Vec<&str> = line.split_whitespace().collect();
    let [server, drive, size, free] = fields[..] else {
        return Err(format!("expected 4 fields (server drive size free), found {}: {line:?}", fields.len()));
    };
    let number = |text: &str, what: &str| -> Result<f64, String> {
        let n: f64 = text.parse().map_err(|_| format!("{what} {text:?} isn't a number"))?;
        if n < 0.0 { Err(format!("{what} can't be negative")) } else { Ok(n) }
    };
    let (size_gb, free_gb) = (number(size, "size")?, number(free, "free space")?);
    if free_gb > size_gb {
        return Err(format!("free space {free_gb} is larger than the disk ({size_gb})"));
    }
    Ok(Disk { server: server.to_string(), drive: drive.to_string(), size_gb, free_gb })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn levels_at_the_edges() {
        assert_eq!(status_for(9.99), Status::Critical);
        assert_eq!(status_for(10.0), Status::Warning);
        assert_eq!(status_for(19.99), Status::Warning);
        assert_eq!(status_for(20.0), Status::Ok);
    }

    #[test]
    fn statuses_compare_in_order() {
        assert!(Status::Critical > Status::Warning && Status::Warning > Status::Ok);
    }

    #[test]
    fn reads_a_good_line() -> Result<(), String> {
        let disk = parse_line("LAB-SQL01  L:  200  15")?;
        assert_eq!(disk.server, "LAB-SQL01");
        assert_eq!(disk.drive, "L:");
        assert!((disk.percent_free() - 7.5).abs() < 1e-9);
        assert_eq!(status_for(disk.percent_free()), Status::Critical);
        Ok(())
    }

    #[test]
    fn rejects_the_wrong_number_of_fields() {
        let err = parse_line("LAB-WEB01 C: 120").unwrap_err();
        assert!(err.contains("expected 4 fields"), "unexpected error: {err}");
    }

    #[test]
    fn rejects_bad_numbers() {
        assert!(parse_line("LAB-WEB01 C: lots 41").unwrap_err().contains("isn't a number"));
        assert!(parse_line("LAB-WEB01 C: 120 -1").unwrap_err().contains("negative"));
        assert!(parse_line("LAB-WEB01 C: 120 150").unwrap_err().contains("larger than the disk"));
    }

    #[test]
    fn zero_size_disk_is_zero_percent() {
        let disk = parse_line("LAB-FS01 E: 0 0").unwrap();
        assert_eq!(disk.percent_free(), 0.0);
    }
}
```

- `let [server, drive, size, free] = fields[..] else { ... }` (Day 9's `let ... else`) takes exactly four fields or returns the error.
- The `number` closure does the same check for both numbers, with a message naming which one was wrong.
- The edge tests sit at 9.99, 10, 19.99 and 20: exactly where a `<` written as `<=` would show.

## Lab

1. Create the library and run `cargo test`. How many unit tests and doc tests ran?
2. Change `percent < 10.0` to `percent <= 10.0`. Which test fails, and what does it print? Put it back.
3. Add a test for a line with extra spaces and tabs between fields. Does it pass? Why?
4. Add a doc test to `parse_line` showing one good line, and run `cargo test --doc`.
5. Make a `tests\from_outside.rs` file with one test that uses `diskstatus::parse_line` and `diskstatus::status_for` together, and run `cargo test`. Then try calling a private helper from it.

## Check yourself

1. What does `#[cfg(test)]` do on the test module?

    ??? question "Answer"
        Compiles the module only when running tests, so it adds nothing to the real program.

2. Why might `assert_eq!(x, 8.4)` fail on a value that prints as 8.4?

    ??? question "Answer"
        Floating-point arithmetic isn't exact; compare with a tolerance instead.

3. How do you test that a function returns an error?

    ??? question "Answer"
        Call it and check the `Err`, for example with `.unwrap_err()` and an `assert!` on the message, or `assert!(matches!(result, Err(_)))`.

4. What's a doc test?

    ??? question "Answer"
        A code example in a `///` comment that `cargo test` compiles and runs, so documentation examples stay correct.
