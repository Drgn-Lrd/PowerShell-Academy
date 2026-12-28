# Day 14: Command-line arguments

**Goal:** read arguments with `std::env::args`, then build a proper command line with the `clap` crate: switches, values, defaults, help text and checks, with exit codes a script can act on.

**Time:** about 25 minutes reading, 30 minutes lab.

## Read

### std::env::args

Everything typed after the program's name arrives as an iterator of `String`s:

```rust
fn main() {
    let args: Vec<String> = std::env::args().collect();
    println!("{args:?}");       // ["logscan.exe", "--path", "C:\\Lab\\Logs"]
}
```

Item 0 is the program itself. With `cargo run`, put the program's arguments after `--` so Cargo doesn't take them: `cargo run -- --path C:\Lab\Logs`.

That's fine for one positional value, as Day 13 used. For switches, defaults, numbers and help, you'd be writing your own parser. The `clap` crate does that, and it's what most Rust command-line tools use.

### Adding clap

```text
cargo add clap --features derive
```

That adds a line to `Cargo.toml` and fetches the crate on the next build. Tomorrow covers crates properly, including machines with no internet access.

### Describing the arguments as a struct

With the `derive` feature, you describe the arguments as a struct, and clap writes the parser:

```rust
use clap::Parser;
use std::path::PathBuf;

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

    /// Ignore upper and lower case when matching
    #[arg(short, long)]
    ignore_case: bool,
}

fn main() {
    let args = Args::parse();
    println!("{} {} {}", args.path.display(), args.pattern, args.ignore_case);
}
```

- The `///` comments become the help text: the one on the struct describes the program, the others each argument.
- `#[arg(long)]` makes `--pattern`; `short` adds `-p` (the first letter); a field name's `_` becomes `-` (`--ignore-case`).
- A `bool` field is a switch: `true` if it's typed.
- `default_value` is used when the argument is left out. A field with no default and no `Option` is **required**.
- An `Option<PathBuf>` field is optional with no default: `None` if it's left out.
- The type does the checking: a `u32` field refuses `--days ten`, and a `PathBuf` field gives you a path.
- `#[command(version)]` adds `--version`, using the version in `Cargo.toml`.

### Help for free

```text
> logscan --help
Copy matching lines from the .log files under a folder into one report

Usage: logscan.exe [OPTIONS]

Options:
  -p, --path <PATH>        Folder to scan (subfolders included) [default: C:\Lab\Logs]
      --pattern <PATTERN>  Text to look for [default: ERROR]
  -i, --ignore-case        Ignore upper and lower case when matching
  -h, --help               Print help
  -V, --version            Print version
```

A mistake gets a clear message, a hint and exit code 2:

```text
> logscan --pattrn x
error: unexpected argument '--pattrn' found

  tip: a similar argument exists: '--pattern'

Usage: logscan.exe --pattern <PATTERN>

For more information, try '--help'.
```

### More checks

```rust
/// Maximum lines to copy (1 to 100000)
#[arg(long, default_value_t = 1000, value_parser = clap::value_parser!(u32).range(1..=100_000))]
max: u32,

/// Report format
#[arg(long, value_enum, default_value_t = Format::Text)]
format: Format,
```

`default_value_t` takes a typed value instead of text. `value_parser` with `range` refuses numbers outside it. `value_enum` limits a value to an enum's variants (with `#[derive(clap::ValueEnum, Clone)]` on the enum). For checks that involve two arguments, check after `parse()` and exit with a message.

### Exit codes

Pick a meaning for each code and say it in the help or a README. A common set: 0 success and nothing found, 1 success and something found (like `findstr`), 2 the tool couldn't do its job. `std::process::exit(code)` ends the program with a code; clap itself uses 2 for argument errors.

!!! tip "Coming from PowerShell"
    The `Args` struct is a `param()` block: a `bool` field is a `[switch]`, a field without a default is `[Parameter(Mandatory)]`, `value_enum` is `[ValidateSet()]`, `range` is `[ValidateRange()]`, and the `///` comments are comment-based help. Unlike PowerShell, arguments use two dashes for long names (`--path`) and one for single letters (`-p`).

!!! note "More than one way"
    `std::env::args` is enough for a tool with one or two positional values and no switches. `clap` is the standard choice for anything more. Smaller parsers like `pico-args` or `lexopt` compile faster and add almost nothing to the program's size, at the cost of writing the help yourself. For a tool others will run, clap's help and suggestions are worth it.

!!! warning "Security"
    Arguments are visible in the process list and in scheduled task definitions. Never take a password or key as an argument: read it from an environment variable with `std::env::var("NAME")` or from a protected file. And don't let an output path quietly replace a file: refuse unless a `--force` switch is given.

## Try it

In a new project (`cargo new argtry`, then `cargo add clap --features derive`), replace `main.rs` with the `Args` example from Read and try:

```text
cargo run -- --help
cargo run -- -p D:\Logs --pattern WARN -i
cargo run -- --pattrn x
cargo run -- --version
```

## Example

Day 13's tool with real arguments: folder, pattern, output file, case, a limit, an overwrite check, and exit codes for each outcome:

```rust
// logscan (Day 14) - copy matching lines from the .log files under a folder into one report.
use clap::Parser;
use std::error::Error;
use std::fs::{self, File};
use std::io::{BufRead, BufReader, BufWriter, Write};
use std::path::{Path, PathBuf};
use std::process;

/// Copy matching lines from the .log files under a folder into one report.
///
/// Exit codes: 0 no matches, 1 matches found, 2 couldn't scan.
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

    /// Stop after this many matching lines (1 to 100000)
    #[arg(long, default_value_t = 10_000, value_parser = clap::value_parser!(u32).range(1..=100_000))]
    max: u32,

    /// Replace the report file if it already exists
    #[arg(long)]
    force: bool,
}

fn log_files(dir: &Path, skip: &Path) -> Result<Vec<PathBuf>, Box<dyn Error>> {
    let mut found = Vec::new();
    let entries = fs::read_dir(dir).map_err(|e| format!("can't list {}: {e}", dir.display()))?;
    for entry in entries {
        let path = entry?.path();
        if path.is_dir() {
            found.extend(log_files(&path, skip)?);
        } else if path.extension().is_some_and(|e| e.eq_ignore_ascii_case("log")) && path != skip {
            found.push(path);
        }
    }
    found.sort();
    Ok(found)
}

fn run(args: &Args) -> Result<u32, Box<dyn Error>> {
    if args.pattern.is_empty() {
        return Err("--pattern can't be empty".into());
    }
    if args.out.exists() && !args.force {
        return Err(format!("{} already exists; add --force to replace it", args.out.display()).into());
    }
    let needle = if args.ignore_case { args.pattern.to_lowercase() } else { args.pattern.clone() };

    let files = log_files(&args.path, &args.out)?;
    let mut out = BufWriter::new(File::create(&args.out).map_err(|e| format!("can't create {}: {e}", args.out.display()))?);
    let mut total: u32 = 0;
    'files: for file in &files {
        let reader = BufReader::new(File::open(file).map_err(|e| format!("can't open {}: {e}", file.display()))?);
        for (number, line) in reader.lines().enumerate() {
            let line = line.map_err(|e| format!("{} line {}: {e}", file.display(), number + 1))?;
            let haystack = if args.ignore_case { line.to_lowercase() } else { line.clone() };
            if haystack.contains(&needle) {
                writeln!(out, "{}:{}: {}", file.display(), number + 1, line.trim_end())?;
                total += 1;
                if total >= args.max {
                    eprintln!("logscan: stopped at --max {} matches", args.max);
                    break 'files;
                }
            }
        }
    }
    out.flush()?;
    println!("{total} matching line(s) in {} file(s). Report: {}", files.len(), args.out.display());
    Ok(total)
}

fn main() {
    let args = Args::parse();
    match run(&args) {
        Ok(0) => process::exit(0),
        Ok(_) => process::exit(1),
        Err(e) => {
            eprintln!("logscan: {e}");
            process::exit(2);
        }
    }
}
```

- `'files:` is a **loop label**: `break 'files` leaves the outer loop from inside the inner one.
- The report path is passed to `log_files` so a report named `.log` is never scanned.

## Lab

1. Build the example and run `--help` and `--version`. Where do the version and the description come from?
2. Run it against your Day 13 lab folder, then again without `--force`. Read the message and check `$LASTEXITCODE`.
3. Try `--max 0`, `--max lots` and `--pattrn x`. What does clap say each time?
4. Add a `--days` option (a `u64`, default 0 meaning "all") that skips files not modified within that many days, using `fs::metadata(path)?.modified()?` and `SystemTime::now().duration_since(...)`.
5. Run the release build from PowerShell in a script that acts on the exit code: `0` writes "clean", `1` opens the report with `notepad`, `2` writes an error.

## Check yourself

1. Why put `--` after `cargo run`?

    ??? question "Answer"
        Everything after `--` goes to your program; before it, Cargo would treat the arguments as its own.

2. How does clap decide an argument is required?

    ??? question "Answer"
        A field with no default that isn't an `Option` (or a `bool`) is required.

3. Where does the text in `--help` come from?

    ??? question "Answer"
        The `///` doc comments on the struct and its fields, plus defaults and the version from `Cargo.toml`.

4. What exit code does clap give for a bad argument?

    ??? question "Answer"
        2, after printing the error and usage.
