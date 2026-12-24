# Day 2: Cargo and your first program

**Goal:** create a Rust project with Cargo, understand its files, build and run it in debug and release mode, and read what the compiler tells you.

**Time:** about 20 minutes reading, 25 minutes lab.

## Read

### Creating a project

```bat
cd C:\Lab\Rust
cargo new hostinfo
cd hostinfo
```

Cargo makes a folder with everything a project needs:

```text
hostinfo\
  Cargo.toml        the project's settings and dependencies
  src\
    main.rs         the program's source code
  .gitignore        Cargo also starts a Git repository for you
```

### Cargo.toml

```toml
[package]
name = "hostinfo"
version = "0.1.0"
edition = "2024"

[dependencies]
```

- `name` and `version` describe your program; the name becomes `hostinfo.exe`.
- `edition` is the Rust edition the code is written for. Editions let Rust change some rules without breaking old code; each crate picks its own.
- `[dependencies]` lists the crates (libraries) the project uses. Empty for now; Day 15 fills it.

This file is in **TOML**, a simple settings format: sections in square brackets, `key = value` lines.

### Running it

```bat
cargo run
```

Cargo compiles the project and runs it. The first time, you'll see `Compiling hostinfo v0.1.0`, then `Finished`, then `Running target\debug\hostinfo.exe`, then the program's output: `Hello, world!`.

| Command | What it does |
| --- | --- |
| `cargo run` | Build (if anything changed) and run |
| `cargo build` | Build only, into `target\debug\` |
| `cargo build --release` | Build an optimized program into `target\release\` |
| `cargo check` | Check the code compiles, without making an `.exe` (fastest) |
| `cargo clean` | Delete the `target` folder |

### Debug and release builds

A **debug** build compiles quickly and keeps extra checks, such as stopping with an error when a number overflows. A **release** build takes longer to compile but runs much faster. Use debug while you work, and release for anything you copy to a server. The `target` folder holds both and can get large; it's safe to delete, and Cargo rebuilds it.

### println! and other macros

```rust
println!("Hello from {}", "LAB-WEB01");
let server = "LAB-SQL01";
println!("Checking {server}");
println!("{} of {} done", 3, 10);
eprintln!("This goes to the error stream");
```

Names ending in `!` are **macros**: code that writes code at compile time. `println!` checks at compile time that every `{}` has a value, so a missing one is a compile error, not a crash. `{name}` puts a variable's value in directly. `eprintln!` writes to the error stream (stderr), so `2>` can separate it from normal output.

### Reading the compiler

Rust's compiler messages are among the most helpful of any language. A typical one:

```text
error[E0425]: cannot find value `servr` in this scope
 --> src\main.rs:3:20
  |
3 |     println!("{}", servr);
  |                    ^^^^^
  |
help: a local variable with a similar name exists
  |
3 |     println!("{}", server);
  |                       +
```

It gives an error code, the file, line and column, the exact spot, and often the fix. `rustc --explain E0425` prints a full explanation of that error code with examples.

!!! tip "Coming from PowerShell"
    A typo in a PowerShell variable name just gives you an empty value at run time. In Rust it's a compile error with a suggested fix, before anything runs. Learn to read the compiler as a colleague reviewing your code, not as an obstacle.

!!! note "More than one way"
    Day 1 compiled a single file with `rustc hello.rs`. That's fine for a quick test, but `cargo` handles projects with several files, dependencies, tests and release builds, so real Rust work always uses it.

!!! warning "Security"
    `cargo build` can run code from the crates a project depends on (build scripts). For your own project with no dependencies that's nothing to worry about; Day 15 covers checking crates before you add them.

## Try it

```bat
cd C:\Lab\Rust
cargo new hello_cargo
cd hello_cargo
cargo run
cargo check
cargo build --release
dir target\release\*.exe
```

## Example

Replace `src\main.rs` in the `hostinfo` project with this, then `cargo run`:

```rust
// hostinfo - print a few facts about the machine it runs on.
use std::env;

fn main() {
    // env::var returns a Result: Ok(value) or Err(why). unwrap_or gives a
    // fallback instead of stopping the program when the variable isn't set.
    let computer = env::var("COMPUTERNAME").unwrap_or(String::from("unknown"));
    let user = env::var("USERNAME").unwrap_or(String::from("unknown"));
    let os = env::consts::OS;        // "windows", "linux"...
    let arch = env::consts::ARCH;    // "x86_64", "aarch64"...

    println!("Computer: {computer}");
    println!("User:     {user}");
    println!("System:   {os} on {arch}");
    println!("Program:  {}", env::current_exe().map(|p| p.display().to_string()).unwrap_or_default());
}
```

`use std::env;` lets you write `env::var` instead of `std::env::var`. `std` is Rust's standard library, which comes with every install. Don't worry yet about `Result`, `unwrap_or` or `map(|p| ...)`: Days 10 and 12 explain them properly.

## Lab

1. Create the `hostinfo` project and run it with the example code.
2. Build a release version, then run `target\release\hostinfo.exe` directly from a terminal, outside Cargo.
3. Copy that `.exe` to another lab machine without Rust and run it there.
4. Misspell a variable on purpose and run `cargo check`. What does the compiler suggest? Look up the error code with `rustc --explain`.
5. Remove one of the `{}` values from a `println!` and run `cargo check`. What does the compiler say?
6. Compare the sizes of the debug and release `.exe` files.

## Check yourself

1. Where does `cargo build --release` put the program?

    ??? question "Answer"
        In `target\release\`, named after the `name` in `Cargo.toml`.

2. What's the difference between `cargo check` and `cargo build`?

    ??? question "Answer"
        `cargo check` only checks that the code compiles, which is faster. `cargo build` also produces the `.exe`.

3. Why does `println!` end in `!`?

    ??? question "Answer"
        It's a macro, code that runs at compile time. That's how it checks that every `{}` has a value before the program runs.

4. When would you use a release build instead of a debug build?

    ??? question "Answer"
        For anything you run for real or copy to a server: it's optimized and much faster. Debug builds compile faster and are for development.
