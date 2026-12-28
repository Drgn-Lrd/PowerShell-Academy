# Day 16: Modules and project structure

**Goal:** organize a growing tool with modules: `mod`, `pub` and `use`, one file per module, a library (`lib.rs`) beside a thin `main.rs`, and documentation comments that `cargo doc` turns into a manual.

**Time:** about 20 minutes reading, 35 minutes lab.

## Read

### Why split a program up

Day 14's `logscan` is one file of about 100 lines. That's fine today, but a tool grows: more options, more formats, tests. One long file makes everything visible to everything else, so a change in one place can quietly break another. **Modules** group related code and decide what the rest of the program may use.

### mod and pub

```rust
mod scan {
    pub fn is_match(line: &str, needle: &str) -> bool {
        line.contains(needle) && !is_comment(line)
    }

    fn is_comment(line: &str) -> bool {      // private: only code inside `scan` can call it
        line.starts_with('#')
    }
}

fn main() {
    println!("{}", scan::is_match("ERROR disk full", "ERROR"));
    // scan::is_comment("# x");             // error[E0603]: function `is_comment` is private
}
```

- Everything in a module is **private** unless marked `pub`. That's the opposite of PowerShell, where everything in a module is exported unless you say otherwise.
- A `pub struct`'s fields are private too unless each is marked `pub`. Private fields plus a `pub fn new` (Day 8) let the module check values before a struct is made.
- `scan::is_match` is the **path** to the function. `use scan::is_match;` brings it into scope so you can just write `is_match`.

### One file per module

`mod scan { ... }` with the code inline is handy for small things. For real code, put the module in its own file and declare it with just its name:

```text
logscan\
  Cargo.toml
  src\
    main.rs        the program: arguments, output, exit codes
    lib.rs         the library: declares the modules, says what's public
    files.rs       mod files: finding log files
    scan.rs        mod scan: matching lines
```

In `lib.rs`, `pub mod scan;` (with a semicolon instead of braces) tells Rust to read `src/scan.rs`. A module with its own sub-modules can be a folder: `src/scan/mod.rs`, or `src/scan.rs` beside a `src/scan/` folder.

### lib.rs beside main.rs

When a package has both `src/lib.rs` and `src/main.rs`, Cargo builds two crates from it: a **library** named after the package, and a **program** that uses it like any other crate:

```rust
// src/main.rs
use logscan::{log_files, Matcher};      // `logscan` is the package's name from Cargo.toml
```

This split is worth making early:

- `main.rs` stays short: read arguments, call the library, print, choose an exit code.
- The library holds the logic, which tests (Day 18) can call directly without running the program.
- Another tool, or a later version with a different interface, can reuse the library.

### use, crate, self and super

```rust
use crate::scan::Matcher;        // a path from the top of this crate
use super::files;                // from the module one level up
use std::path::{Path, PathBuf};  // several items from one place
pub use scan::Matcher;           // re-export: users write logscan::Matcher, not logscan::scan::Matcher
```

### Documentation comments

`///` documents the item below it; `//!` at the top of a file documents the module or crate itself. They're written in Markdown, and `cargo doc --open` builds them into web pages with every public item listed and linked, the same format as docs.rs.

!!! tip "Coming from PowerShell"
    A Rust module is like a `.psm1` file, but private by default: `pub` is `Export-ModuleMember`, `use` is `Import-Module` for one name, and `lib.rs` plays the part of the module manifest that lists what's inside. Splitting a tool into a library and a thin `main.rs` is the same idea as keeping your functions in a module and your script as a short caller.

!!! note "More than one way"
    A small tool can stay one `main.rs` file with inline `mod` blocks. A growing one splits into module files with `lib.rs` (this lesson). Several tools sharing code become a Cargo **workspace**: one folder with several packages and one `Cargo.lock`. Move up a level when the current one starts to hurt, not before.

!!! warning "Security"
    Keep things private unless another module really needs them. A struct with private fields and a checking `new` can't be built with impossible values from anywhere else in the program, so a bad path or an empty pattern is caught in one place instead of everywhere it's used.

## Try it

Put the `mod scan` example from Read into a new project's `main.rs`, run it, then uncomment the `is_comment` line and read the error.

## Example

`logscan` split into a library and a thin program. Make the project with `cargo new logscan`, add clap (`cargo add clap --features derive`), and create these four files in `src`.

`src/lib.rs`, which declares the modules and what's public:

```rust
//! logscan: find lines that match a pattern in folders of .log files.

pub mod files;
pub mod scan;

pub use files::log_files;
pub use scan::{Hit, Matcher, scan_file};
```

`src/files.rs`:

```rust
//! Finding the log files to scan.
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

/// Every `.log` file under `dir`, subfolders included, sorted by path, leaving out `skip`.
pub fn log_files(dir: &Path, skip: &Path) -> io::Result<Vec<PathBuf>> {
    let mut found = Vec::new();
    for entry in fs::read_dir(dir)? {
        let path = entry?.path();
        if path.is_dir() {
            found.extend(log_files(&path, skip)?);
        } else if is_log(&path) && path != skip {
            found.push(path);
        }
    }
    found.sort();
    Ok(found)
}

fn is_log(path: &Path) -> bool {
    path.extension().is_some_and(|e| e.eq_ignore_ascii_case("log"))
}
```

`src/scan.rs`:

```rust
//! Matching lines in a file.
use std::fs::File;
use std::io::{self, BufRead, BufReader};
use std::path::{Path, PathBuf};

/// What to look for. Build one with [`Matcher::new`], which refuses an empty pattern.
pub struct Matcher {
    needle: String,
    ignore_case: bool,
}

impl Matcher {
    pub fn new(pattern: &str, ignore_case: bool) -> Result<Matcher, String> {
        if pattern.is_empty() {
            return Err(String::from("the pattern can't be empty"));
        }
        let needle = if ignore_case { pattern.to_lowercase() } else { pattern.to_string() };
        Ok(Matcher { needle, ignore_case })
    }

    /// True if `line` contains the pattern.
    pub fn is_match(&self, line: &str) -> bool {
        if self.ignore_case {
            line.to_lowercase().contains(&self.needle)
        } else {
            line.contains(&self.needle)
        }
    }
}

/// One matching line.
pub struct Hit {
    pub file: PathBuf,
    pub line_number: usize,
    pub text: String,
}

/// Every line in `path` that `matcher` matches, up to `max` of them.
pub fn scan_file(path: &Path, matcher: &Matcher, max: usize) -> io::Result<Vec<Hit>> {
    let mut hits = Vec::new();
    for (i, line) in BufReader::new(File::open(path)?).lines().enumerate() {
        let line = line?;
        if matcher.is_match(&line) {
            hits.push(Hit { file: path.to_path_buf(), line_number: i + 1, text: line.trim_end().to_string() });
            if hits.len() >= max {
                break;
            }
        }
    }
    Ok(hits)
}
```

`src/main.rs`, now only the command line, the report and the exit code:

```rust
// logscan (Day 16) - the program: arguments, report and exit code. The work is in the library.
use clap::Parser;
use logscan::{Matcher, log_files, scan_file};
use std::fs::File;
use std::io::{BufWriter, Write};
use std::path::PathBuf;
use std::process;

/// Copy matching lines from the .log files under a folder into one report.
#[derive(Parser)]
#[command(version)]
struct Args {
    /// Folder to scan (subfolders included)
    #[arg(short, long, default_value = r"C:\Lab\Logs")]
    path: PathBuf,
    /// Text to look for
    #[arg(long, default_value = "ERROR")]
    pattern: String,
    /// Report file to write
    #[arg(short, long, default_value = "errors-report.txt")]
    out: PathBuf,
    /// Ignore upper and lower case when matching
    #[arg(short, long)]
    ignore_case: bool,
    /// Replace the report file if it already exists
    #[arg(long)]
    force: bool,
}

fn run(args: &Args) -> Result<usize, String> {
    let matcher = Matcher::new(&args.pattern, args.ignore_case)?;
    if args.out.exists() && !args.force {
        return Err(format!("{} already exists; add --force to replace it", args.out.display()));
    }
    let files = log_files(&args.path, &args.out).map_err(|e| format!("can't list {}: {e}", args.path.display()))?;
    let file = File::create(&args.out).map_err(|e| format!("can't create {}: {e}", args.out.display()))?;
    let mut out = BufWriter::new(file);
    let mut total = 0;
    for path in &files {
        let hits = scan_file(path, &matcher, 10_000).map_err(|e| format!("can't read {}: {e}", path.display()))?;
        for hit in &hits {
            writeln!(out, "{}:{}: {}", hit.file.display(), hit.line_number, hit.text).map_err(|e| e.to_string())?;
        }
        total += hits.len();
    }
    out.flush().map_err(|e| e.to_string())?;
    println!("{total} matching line(s) in {} file(s). Report: {}", files.len(), args.out.display());
    Ok(total)
}

fn main() {
    match run(&Args::parse()) {
        Ok(0) => process::exit(0),
        Ok(_) => process::exit(1),
        Err(e) => {
            eprintln!("logscan: {e}");
            process::exit(2);
        }
    }
}
```

- `use logscan::...` in `main.rs` uses the library exactly as an outside crate would, so only `pub` items are reachable.
- `Matcher`'s fields are private, so the only way to make one is `Matcher::new`, which refuses an empty pattern.

## Lab

1. Create the project with the four files and run it against your Day 13 lab folder. It should behave like Day 14's version.
2. In `main.rs`, try `Matcher { needle: String::new(), ignore_case: false }`. Read the error: why can't `main` build one directly?
3. Run `cargo doc --open` and look at what's documented. Add a `///` comment to `Hit`'s fields and build the docs again.
4. Add a module `report.rs` with a `pub fn write_report(hits: &[Hit], out: &mut impl Write) -> io::Result<()>`, and move the report writing out of `main.rs` into it.
5. Make `is_log` in `files.rs` `pub` and call it from `main.rs` through `logscan::files::is_log`. Then put it back to private: what made it private in the first place?

## Check yourself

1. Is a function in a module public or private by default?

    ??? question "Answer"
        Private. Mark it `pub` to let code outside the module use it.

2. What does `pub mod scan;` in `lib.rs` do?

    ??? question "Answer"
        Declares a public module named `scan` and tells Rust to read its code from `src/scan.rs`.

3. Why put the logic in `lib.rs` and keep `main.rs` thin?

    ??? question "Answer"
        Tests and other tools can call the library directly, and the program part stays short and easy to read.

4. What does `pub use scan::Matcher;` in `lib.rs` change?

    ??? question "Answer"
        It re-exports `Matcher`, so users can write `logscan::Matcher` instead of `logscan::scan::Matcher`.
