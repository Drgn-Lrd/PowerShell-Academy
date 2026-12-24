# Rust: fast, safe command-line tools

**Tools:** Rust from rustup, Cargo (Rust's build tool and package manager), the Visual Studio Build Tools that Rust uses on Windows, and Visual Studio Code with rust-analyzer.

**By the end:** you can read and write small Rust programs, understand ownership and borrowing well enough to work with the compiler instead of against it, handle errors properly, use crates, test your code, and ship a single `.exe` command-line tool for the lab servers.

A month of lunches: twenty lessons of about 40 minutes. Some programming experience helps (PowerShell or Python is plenty). Rust asks more of you up front than a scripting language, and the lessons say so when they do. Every server and address in the labs is made up.

## Day 1: Why Rust, and setting it up on Windows
- **Covers:** what Rust is good for (fast, safe tools that ship as one file) and what it's not; installing rustup and the Visual Studio Build Tools from approved sources; `rustc`, `cargo` and `rustup` versions; VS Code with rust-analyzer.
- **Lab:** install Rust on the lab VM and check each tool's version.

## Day 2: Cargo and your first program
- **Covers:** `cargo new`, the project layout, `Cargo.toml`, `cargo run`, `cargo build` and `--release`, `println!`, and reading compiler messages.
- **Lab:** create a project that prints the computer name, build it in release mode, and run the `.exe` on its own.

## Day 3: Variables and types
- **Covers:** `let` and `mut`, shadowing, integers and floats, `bool` and `char`, `String` and `&str`, type inference and annotations, `format!`.
- **Lab:** calculate percent free for a disk with the right types, and fix the type errors the compiler finds.

## Day 4: Control flow
- **Covers:** `if` as an expression, `loop`, `while`, `for` over ranges and collections, `break` with a value, and a first look at `match`.
- **Lab:** sort disks into OK, Warning and Critical, and count retries with a loop.

## Day 5: Functions
- **Covers:** functions with typed parameters and return values, statements and expressions, the missing semicolon that returns a value, and splitting `main` into functions.
- **Lab:** turn the Day 4 code into a function that returns a status, and call it for several disks.

## Day 6: Ownership
- **Covers:** why Rust has no garbage collector; owners, moves and scope; `clone()`; when a value is dropped; reading the "value used after move" error.
- **Lab:** cause and fix three ownership errors on purpose, and explain each fix.

## Day 7: Borrowing
- **Covers:** references with `&` and `&mut`, the borrowing rules, string slices, and passing data to functions without giving it away.
- **Lab:** rewrite the Day 6 code to borrow instead of clone, and fix the borrow-checker errors.

## Day 8: Structs and methods
- **Covers:** defining a `struct`, creating and updating values, `impl` blocks and methods, associated functions like `new`, and `#[derive(Debug)]`.
- **Lab:** model a server with a name, role and disks, with a method that reports its worst disk.

## Day 9: Enums and match
- **Covers:** enums with and without data, `match` arms and exhaustiveness, `Option` instead of null, `if let`.
- **Lab:** model a health status as an enum and turn each one into a report line with `match`.

## Day 10: Error handling
- **Covers:** `Result`, `?`, `unwrap` and `expect` and when they're acceptable, writing clear error messages, and returning errors from `main`.
- **Lab:** read a number from a file safely, with a useful message for each way it can fail.

## Day 11: Collections
- **Covers:** `Vec`, `HashMap` and `HashSet`, adding, finding and removing, and choosing the right one.
- **Lab:** count log entries per status code and find servers missing from a scan list.

## Day 12: Iterators and closures
- **Covers:** `iter()`, `map`, `filter`, `collect`, `sum` and `count`, closures, and why iterator chains are as fast as loops.
- **Lab:** rewrite the Day 11 counting loop as an iterator chain.

## Day 13: Files and paths
- **Covers:** `std::fs`, reading a whole file or line by line with `BufReader`, writing files, `std::path::Path` and `PathBuf`, and walking a folder.
- **Lab:** find the error lines in a folder of log files and write them to a report.

## Day 14: Command-line arguments
- **Covers:** `std::env::args`, then the `clap` crate for switches, help text and validation, and exit codes.
- **Lab:** give the Day 13 tool `--path`, `--pattern` and `--out` arguments with help.

## Day 15: Crates and dependencies
- **Covers:** crates.io, adding dependencies in `Cargo.toml`, versions and `Cargo.lock`, `cargo update`, checking a crate before you trust it, and vendoring crates for machines without internet access.
- **Lab:** add an approved crate, vendor the dependencies, and build without a network connection.

## Day 16: Modules and project structure
- **Covers:** `mod`, `pub`, files and folders for modules, `lib.rs` beside `main.rs`, and keeping a tool readable as it grows.
- **Lab:** split the log tool into a library and a thin `main`.

## Day 17: Traits and generics
- **Covers:** what a trait is, implementing `Display`, deriving common traits, generic functions, and `impl Trait`.
- **Lab:** implement `Display` for the server struct and write one generic function that prints any list of displayable items.

## Day 18: Testing
- **Covers:** `#[test]`, `cargo test`, `assert!` and `assert_eq!`, testing errors, test modules, and documentation tests.
- **Lab:** write tests for the status function and the log parser, and make one fail on purpose.

## Day 19: Processes and the network
- **Covers:** `std::process::Command` to run other programs, `TcpStream::connect_timeout` to check ports, and timeouts and errors on a network that doesn't answer.
- **Lab:** check ports 443 and 1433 on the lab servers and report which answered.

## Day 20: Capstone: a log summary tool
- **Covers:** putting it together: a release-built tool that scans IIS logs, counts errors per page and per hour, takes arguments, handles bad lines, has tests, and ships as one `.exe`.
- **Lab:** build the tool, run it against the lab logs, and compare its speed with the PowerShell and Python versions.
