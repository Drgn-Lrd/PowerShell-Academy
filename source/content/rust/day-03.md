# Day 3: Variables and types

**Goal:** declare variables, know when they can change, pick the right number and text types, and let the compiler's type errors guide you to working code.

**Time:** about 20 minutes reading, 25 minutes lab.

## Read

### let, and why variables don't change by default

```rust
let server = "LAB-WEB01";
let size_gb = 120;
// size_gb = 130;          // error: cannot assign twice to immutable variable
let mut free_gb = 18;
free_gb = 20;              // fine: it's marked mut
```

Variables are **immutable** unless you write `mut`. That isn't Rust being awkward: when you read code, any variable without `mut` is guaranteed never to change after it's set, which makes code much easier to follow. Add `mut` only when you need it; the compiler warns you if you marked something `mut` and never changed it.

### Shadowing

You can declare a new variable with the same name, which hides (shadows) the old one:

```rust
let size = "120";                  // text, as read from a file
let size: u32 = size.parse().unwrap();  // a number now, same name
```

This is common when converting a value: the old version is no longer needed, so it doesn't need its own name.

### Numbers

Rust has several integer and floating-point types, named for their size:

| Type | Holds | Use it for |
| --- | --- | --- |
| `i32` | -2,147,483,648 to 2,147,483,647 | The default whole number |
| `u32`, `u64` | 0 up to about 4 billion, or a huge number | Counts and sizes that can't be negative |
| `i64` | Very large positive or negative numbers | Big values that can be negative |
| `usize` | Depends on the machine (64-bit on 64-bit Windows) | Positions and lengths of collections |
| `f64` | Numbers with a decimal point | Percentages, averages |

Write `1_000_000` for readability; the underscores are ignored. Rust **never converts number types for you**: an `i32` and an `f64` can't be added until you convert one with `as`:

```rust
let size_gb: u64 = 120;
let free_gb: f64 = 18.5;
let percent = free_gb / size_gb as f64 * 100.0;
```

!!! warning "Security"
    In a debug build, a whole number that goes past its type's limit (overflow) stops the program with an error. In a release build it silently wraps around: 255 + 1 becomes 0 in a `u8`. Pick a type that's big enough (`u64` for byte counts), and use `checked_add` and friends where overflow is possible and matters.

### bool and char

`bool` is `true` or `false` (lower case). `char` is one Unicode character in single quotes: `'A'`, `'✓'`.

### Text: String and &str

Rust has two main text types, and knowing which you've got clears up most early confusion:

- **`&str`** ("string slice"): a view of text that's stored somewhere else. Text in quotes in your code is a `&str`. It can't grow.
- **`String`**: text the program owns and can change and grow, such as text read from a file or built up in a loop.

```rust
let fixed: &str = "LAB-WEB01";
let mut name: String = String::from("lab-web");
name.push_str("01");                 // only a String can grow
let upper: String = name.to_uppercase();
let view: &str = &upper;             // borrow a String as a &str
```

Functions usually take `&str` (they can then accept both) and return `String`. Days 6 and 7 explain why the difference exists.

### Type inference and annotations

Rust works out most types itself: `let size_gb = 120;` is an `i32`. Write the type after a colon when you want a different one, or when the compiler can't tell:

```rust
let size_gb: u64 = 120;
let count = "42".parse::<u32>().unwrap();   // the ::<u32> says which type to parse into
```

### Building text: format!

`format!` works like `println!` but returns a `String` instead of printing:

```rust
let line = format!("{server}: {percent:.1}% free");
let padded = format!("{:<12}{:>8.1}", server, percent);
```

The same format codes as Python's f-strings: `:.1` for one decimal place, `<12` and `>8` to align in a width.

!!! tip "Coming from PowerShell"
    PowerShell converts types for you, so `"5" + 3` and `5 + "3"` both do something. Rust never does: mixing types is a compile error until you convert. More typing, far fewer surprises at three in the morning.

!!! note "More than one way"
    Three ways to turn a number into text: `format!("{n}")`, `n.to_string()`, and `String::from` with a literal for fixed text. `to_string()` reads most clearly for a single value; `format!` wins as soon as you're combining several.

## Try it

Make a new project (`cargo new types_lab`), paste each part into `main`, and run `cargo run`. Uncomment the line marked `// error` to see the compiler message, then put the comment back.

```rust
fn main() {
    let server = "LAB-SQL01";
    let mut checks = 0;
    checks += 1;
    // server = "LAB-WEB01";   // error: cannot assign twice
    let size_gb: u64 = 500;
    let free_gb: f64 = 42.0;
    let percent = free_gb / size_gb as f64 * 100.0;
    println!("{server}: {percent:.1}% free after {checks} check");
}
```

## Example

The disk calculation from Day 2 of the Python course, in Rust, with the types chosen on purpose.

```rust
// diskcalc - percent free for one disk, with the types made explicit.
fn main() {
    let server: &str = "LAB-SQL01";      // fixed text in the program: &str
    let drive: char = 'D';
    let size_gb: u64 = 500;              // sizes can't be negative: unsigned
    let free_gb: u64 = 42;

    let used_gb = size_gb - free_gb;     // u64 - u64 is a u64
    // Division of two whole numbers drops the fraction, so convert to f64 first.
    let percent_free = free_gb as f64 / size_gb as f64 * 100.0;

    let report: String = format!(
        "{:<10} {}: {:>6} GB used, {:>4} GB free, {:>5.1}% free",
        server, drive, used_gb, free_gb, percent_free
    );
    println!("{report}");
}
```

## Lab

1. Run the example. Then change `free_gb` to `600` and run it again. What happens, and why? (Hint: `u64` can't go below zero.)
2. Fix it so it reports a clear message instead: check `free_gb > size_gb` with `if` before subtracting (Day 4 covers `if`; `if free_gb > size_gb { println!("..."); return; }` is enough).
3. Remove the `as f64` conversions and read the compiler's error. What does it suggest?
4. Make the server name a `String` built with `format!` from `"LAB-"` and `"SQL01"`.
5. Shadow `size_gb` to turn the text `"500"` into a number with `.parse::<u64>().unwrap()`.

## Check yourself

1. Why does `let x = 5; x = 6;` fail?

    ??? question "Answer"
        Variables are immutable unless declared with `mut`. Use `let mut x = 5;`.

2. What's the difference between `String` and `&str`?

    ??? question "Answer"
        A `String` owns its text and can grow and change. A `&str` is a borrowed view of text stored elsewhere, like a quoted literal or part of a `String`.

3. Why is `free_gb / size_gb * 100` wrong when both are `u64`?

    ??? question "Answer"
        Whole-number division drops the fraction, so 42 / 500 is 0. Convert to `f64` first: `free_gb as f64 / size_gb as f64 * 100.0`.

4. What happens when a `u8` holding 255 has 1 added in a release build?

    ??? question "Answer"
        It wraps around to 0 silently. In a debug build the program stops with an overflow error. Use a bigger type or `checked_add`.
