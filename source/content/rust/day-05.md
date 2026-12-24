# Day 5: Functions

**Goal:** write functions with typed parameters and return values, understand the difference between statements and expressions, and split a program into small functions that are easy to read and test.

**Time:** about 20 minutes reading, 25 minutes lab.

## Read

### Defining a function

```rust
fn percent_free(size_gb: f64, free_gb: f64) -> f64 {
    free_gb / size_gb * 100.0
}

fn main() {
    let p = percent_free(500.0, 42.0);
    println!("{p:.1}%");
}
```

- `fn` starts a function. Names use `snake_case`, like `percent_free`.
- Every parameter has a type: `size_gb: f64`. Rust never guesses parameter types.
- `-> f64` is the return type. A function that returns nothing leaves it out.
- Functions can be defined before or after the code that calls them.

### Statements and expressions

This is the idea that makes Rust's syntax click:

- A **statement** does something and has no value. `let x = 5;` is a statement. A line ending in `;` is a statement.
- An **expression** produces a value. `5`, `a + b`, a function call, an `if`, a `match` and a `{ }` block are all expressions.

The last expression in a function's body, **without a semicolon**, is what the function returns. That's why `percent_free` has no `return` and no `;` on its last line. Adding the semicolon turns it into a statement that produces nothing, and the compiler tells you:

```text
error[E0308]: mismatched types
  |
1 | fn percent_free(size_gb: f64, free_gb: f64) -> f64 {
  |    ------------                                ^^^ expected `f64`, found `()`
  |    |
  |    implicitly returns `()` as its body has no tail or `return` expression
2 |     free_gb / size_gb * 100.0;
  |                              - help: remove this semicolon to return this value
```

`()` (pronounced "unit") is Rust's "nothing" type.

### return for leaving early

`return` is still there for leaving a function before the end, usually after a check:

```rust
fn percent_free(size_gb: f64, free_gb: f64) -> f64 {
    if size_gb <= 0.0 {
        return 0.0;        // nothing sensible to report for an empty disk
    }
    free_gb / size_gb * 100.0
}
```

Use `return` for early exits, and the final expression for the normal result.

### Passing text to functions

For now, a simple rule from Day 3: take text as `&str`, and return new text as `String`:

```rust
fn report_line(server: &str, percent: f64, status: &str) -> String {
    format!("{server:<10} {percent:5.1}% free  {status}")
}
```

A `&str` parameter accepts both quoted text and a borrowed `String` (`&name`). Days 6 and 7 explain what "borrowed" means and why this works.

### Returning more than one value

Return a tuple, and unpack it where you call the function:

```rust
fn used_and_percent(size_gb: f64, free_gb: f64) -> (f64, f64) {
    (size_gb - free_gb, free_gb / size_gb * 100.0)
}

let (used, percent) = used_and_percent(500.0, 42.0);
```

Once there are more than two or three values, a struct (Day 8) reads better.

### Documentation comments

`///` comments directly above a function are documentation. `cargo doc --open` turns them into web pages, and VS Code shows them when you hover over the function's name:

```rust
/// Returns the status for a disk with the given percentage free:
/// "Critical" below 10, "Warning" below 20, otherwise "OK".
fn status_for(percent: f64) -> &'static str {
    // ...
}
```

`&'static str` means "text that lives for the whole program", which quoted literals do. Day 7 explains the `'static` part; for now, read it as "returns one of these fixed words".

!!! tip "Coming from PowerShell"
    No `param()` block and no `-Name value` parameters: arguments go in brackets, in order, separated by commas. And no implicit output: a PowerShell function returns everything it writes to the pipeline, while a Rust function returns only its final expression or what it `return`s.

!!! note "More than one way"
    A function can also be written as a **closure**, a small function without a name: `let percent = |size: f64, free: f64| free / size * 100.0;`. Closures are handy for short pieces of logic passed to other functions (Day 12). Use `fn` for anything you'd want to name, document or test.

!!! warning "Security"
    Validate inputs at the top of a function and leave early when they're wrong, as the `size_gb <= 0.0` check does. A function that quietly divides by zero or works on a nonsense value spreads the problem to everything that uses its result.

## Try it

In a new project:

```rust
fn double(n: i32) -> i32 {
    n * 2
}

fn main() {
    println!("{}", double(21));
    let block_value = {
        let a = 3;
        a * 10          // no semicolon: this is the block's value
    };
    println!("{block_value}");
}
```

Then add a `;` after `n * 2` and run `cargo check`. Read the error and its suggested fix.

## Example

The Day 4 disk report, split into small functions, each doing one job.

```rust
// diskreport - the disk check, split into small, documented functions.

/// Percent free, or 0.0 for a disk with no size (which shouldn't happen).
fn percent_free(size_gb: f64, free_gb: f64) -> f64 {
    if size_gb <= 0.0 {
        return 0.0;
    }
    free_gb / size_gb * 100.0
}

/// "Critical" below 10% free, "Warning" below 20%, otherwise "OK".
fn status_for(percent: f64) -> &'static str {
    if percent < 10.0 {
        "Critical"
    } else if percent < 20.0 {
        "Warning"
    } else {
        "OK"
    }
}

/// One line of the report, aligned in columns.
fn report_line(server: &str, drive: char, percent: f64) -> String {
    format!("{server:<10} {drive}: {percent:5.1}% free  {}", status_for(percent))
}

fn main() {
    let disks = [
        ("LAB-WEB01", 'C', 120.0, 41.0),
        ("LAB-WEB02", 'C', 120.0, 19.5),
        ("LAB-SQL01", 'D', 500.0, 140.0),
        ("LAB-SQL01", 'L', 200.0, 15.0),
    ];

    let mut critical = 0;
    for (server, drive, size_gb, free_gb) in disks {
        let percent = percent_free(size_gb, free_gb);
        if status_for(percent) == "Critical" {
            critical += 1;
        }
        println!("{}", report_line(server, drive, percent));
    }
    println!("{critical} critical disk(s)");
}
```

## Lab

1. Run the example. Which disk is critical, and does the count agree?
2. Add a disk with a size of 0. What does the report say, and is that a good answer? Change `report_line` to print "unknown size" for that case instead.
3. Add a semicolon after the last line of `status_for` and read the compiler's error and suggestion.
4. Write `fn gb_to_mb(gb: f64) -> f64` and use it to add a free MB column.
5. Run `cargo doc --open` and find your three documented functions.

## Check yourself

1. What does a function return if its last line has no semicolon?

    ??? question "Answer"
        The value of that last expression. With a semicolon it becomes a statement, and the function returns `()`, nothing.

2. When should you use `return`?

    ??? question "Answer"
        To leave a function early, for example after checking an input. The normal result is the final expression.

3. Why is the parameter `server: &str` rather than `server: String`?

    ??? question "Answer"
        A `&str` parameter accepts quoted literals and borrowed `String`s alike, and the function doesn't need to own the text to read it.

4. What's the difference between `//` and `///` comments?

    ??? question "Answer"
        `//` is an ordinary comment. `///` documents the item below it, and shows up in `cargo doc` and in editor hovers.
