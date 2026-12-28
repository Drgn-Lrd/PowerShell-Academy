# Day 13: Files and paths

**Goal:** read files whole or line by line with `BufReader`, write files with `BufWriter`, build paths with `Path` and `PathBuf`, and walk a folder, handling every error with a useful message.

**Time:** about 25 minutes reading, 30 minutes lab.

## Read

### Reading a whole file

```rust
use std::fs;

let text = fs::read_to_string(r"C:\Lab\servers.txt")?;     // the whole file as a String
for line in text.lines() {
    println!("{line}");
}
```

- `fs::read_to_string` returns a `Result` (Day 10), so `?` passes any error up.
- It fails if the file isn't valid UTF-8 text. `fs::read` returns the raw bytes instead.
- `r"..."` is a **raw string**: backslashes are taken as written, which suits Windows paths.

Reading the whole file is simplest, but it puts the whole file in memory. For large logs, read line by line.

### Line by line with BufReader

```rust
use std::fs::File;
use std::io::{BufRead, BufReader};

let file = File::open(r"C:\Lab\Logs\app.log")?;
for line in BufReader::new(file).lines() {
    let line = line?;                 // each line is a Result too: reading can fail halfway
    if line.contains("ERROR") {
        println!("{line}");
    }
}
```

`BufReader` reads the file in large chunks and hands out lines, so a 2 GB log uses a few kilobytes of memory. `use std::io::BufRead` brings the `.lines()` method into scope; forget it, and the compiler tells you which `use` to add.

A log with a stray byte that isn't valid UTF-8 makes `line?` fail. `String::from_utf8_lossy` on bytes read with `read_until(b'\n', ...)` replaces bad bytes instead.

### Writing

```rust
use std::io::{BufWriter, Write};

fs::write(r"C:\Lab\out.txt", "one line\n")?;                // replace the file with this text

let mut out = BufWriter::new(File::create(r"C:\Lab\report.txt")?);   // create or empty it
writeln!(out, "Report for {}", "LAB-WEB01")?;
writeln!(out, "{} errors", 3)?;
out.flush()?;                                                // make sure it's all written
```

`writeln!` works like `println!` but writes to a file. To add to the end of a file instead of replacing it, open it with `OpenOptions::new().append(true).create(true).open(path)?`.

### Path and PathBuf

`Path` is a borrowed path, like `&str`; `PathBuf` is an owned one you can build, like `String`:

```rust
use std::path::{Path, PathBuf};

let logs = Path::new(r"C:\Lab\Logs");
let report: PathBuf = logs.join("errors.txt");      // C:\Lab\Logs\errors.txt
let file = Path::new(r"C:\Lab\Logs\app.2026-12-28.log");

file.file_name();     // Some("app.2026-12-28.log")
file.extension();     // Some("log")
file.file_stem();     // Some("app.2026-12-28")
file.parent();        // Some(C:\Lab\Logs)
file.exists(); file.is_file(); file.is_dir();
```

These return `OsStr`, not `&str`, because a path may not be valid UTF-8. Compare with `== "log"` (that works), or turn one into text for printing with `.display()` or `.to_string_lossy()`.

### Walking a folder

```rust
for entry in fs::read_dir(r"C:\Lab\Logs")? {
    let path = entry?.path();
    if path.is_file() && path.extension().is_some_and(|e| e.eq_ignore_ascii_case("log")) {
        println!("{}", path.display());
    }
}
```

`read_dir` lists one folder. For subfolders too, call it again for each folder you find (the example does), or use the `walkdir` crate (Day 15). The order isn't guaranteed, so sort the paths if order matters.

!!! tip "Coming from PowerShell"
    `fs::read_to_string` is `Get-Content -Raw`, `BufReader::lines` is `Get-Content` or `[System.IO.File]::ReadLines()` (one line at a time), `fs::write` is `Set-Content`, `Path::join` is `Join-Path`, and `read_dir` is `Get-ChildItem`. `Get-ChildItem -Recurse` has no single-call equivalent in the standard library.

!!! note "More than one way"
    For a small file, `fs::read_to_string` and `.lines()` is simplest. For a large one, `BufReader::lines`. For the fastest scan of huge logs, `BufReader::read_line` into one reused `String` avoids making a new `String` per line. Start simple; switch when a file is big enough to matter.

!!! warning "Security"
    `File::create` empties a file that already exists, with no warning. When a tool takes an output path from outside, check it isn't one of the input files and refuse to overwrite anything unless asked (Day 14 adds a switch for that). Reports can contain user names and addresses from the logs: write them where only the right people can read them.

## Try it

```rust
use std::fs;
use std::path::Path;

fn main() -> std::io::Result<()> {
    let dir = Path::new("trylogs");
    fs::create_dir_all(dir)?;
    fs::write(dir.join("a.log"), "INFO started\nERROR disk full\n")?;
    fs::write(dir.join("notes.txt"), "not a log\n")?;
    for entry in fs::read_dir(dir)? {
        let path = entry?.path();
        println!("{} (extension {:?})", path.display(), path.extension());
    }
    Ok(())
}
```

`cargo run` creates `trylogs` inside the project folder, writes two files and lists them.

## Example

Find the error lines in every `.log` file under a folder (subfolders included) and write them to a report, with the file and line number for each:

```rust
// logscan - copy every line containing ERROR from the .log files under a folder into one report.
//   logscan.exe                  (scans C:\Lab\Logs)
//   logscan.exe D:\Logs\App      (scans that folder)
use std::error::Error;
use std::fs::{self, File};
use std::io::{BufRead, BufReader, BufWriter, Write};
use std::path::{Path, PathBuf};
use std::process;

/// Every .log file under `dir`, subfolders included, sorted by path.
fn log_files(dir: &Path) -> Result<Vec<PathBuf>, Box<dyn Error>> {
    let mut found = Vec::new();
    let entries = fs::read_dir(dir).map_err(|e| format!("can't list {}: {e}", dir.display()))?;
    for entry in entries {
        let path = entry?.path();
        if path.is_dir() {
            found.extend(log_files(&path)?);
        } else if path.extension().is_some_and(|e| e.eq_ignore_ascii_case("log")) {
            found.push(path);
        }
    }
    found.sort();
    Ok(found)
}

/// Write each line containing `needle` from `file` to `out`. Returns how many were written.
fn copy_matches(file: &Path, needle: &str, out: &mut impl Write) -> Result<usize, Box<dyn Error>> {
    let reader = BufReader::new(File::open(file).map_err(|e| format!("can't open {}: {e}", file.display()))?);
    let mut count = 0;
    for (number, line) in reader.lines().enumerate() {
        let line = line.map_err(|e| format!("{} line {}: {e}", file.display(), number + 1))?;
        if line.contains(needle) {
            writeln!(out, "{}:{}: {}", file.display(), number + 1, line.trim_end())?;
            count += 1;
        }
    }
    Ok(count)
}

fn run(dir: &Path) -> Result<(), Box<dyn Error>> {
    let report_path = dir.join("errors-report.txt");
    let files = log_files(dir)?;
    let mut out = BufWriter::new(File::create(&report_path)?);
    let mut total = 0;
    for file in &files {
        let n = copy_matches(file, "ERROR", &mut out)?;
        if n > 0 {
            println!("{:>5}  {}", n, file.display());
        }
        total += n;
    }
    out.flush()?;
    println!("{total} error line(s) in {} file(s). Report: {}", files.len(), report_path.display());
    Ok(())
}

fn main() {
    let dir = std::env::args().nth(1).map(PathBuf::from).unwrap_or_else(|| PathBuf::from(r"C:\Lab\Logs"));
    if let Err(e) = run(&dir) {
        eprintln!("logscan: {e}");
        process::exit(2);
    }
}
```

- `log_files` calls itself for each subfolder: a **recursive** function.
- `out: &mut impl Write` means "anything you can write to": a file here, but a test (Day 18) can pass a `Vec<u8>` instead.
- `std::env::args().nth(1)` is the first thing typed after the program's name; tomorrow replaces it with proper arguments.

## Lab

1. Make `C:\Lab\Logs` with two `.log` files and a subfolder holding a third, each with a few lines, some containing `ERROR`. Run the example with `cargo run`, then open `errors-report.txt`.
2. Run it with a folder that doesn't exist (`cargo run -- C:\Nope`). Read the message, and check `$LASTEXITCODE`.
3. Make the search ignore case, so `error` and `Error` match too (hint: `to_lowercase()` or `to_ascii_lowercase()` on the line).
4. Run it a second time. Is `errors-report.txt` itself scanned? Why not? What would happen if you named it `errors-report.log`? Fix it so the report is always skipped.
5. Add a line at the end of the report with the date and time it was made, using `std::time::SystemTime` (or skip ahead to the `chrono` crate on Day 15).

## Check yourself

1. Why use `BufReader` instead of `read_to_string` for a large log?

    ??? question "Answer"
        It reads a line at a time, so memory stays small however big the file is.

2. What's the difference between `Path` and `PathBuf`?

    ??? question "Answer"
        `Path` is a borrowed path (like `&str`); `PathBuf` is an owned path you can build and change (like `String`).

3. Why does each line from `.lines()` need a `?`?

    ??? question "Answer"
        Reading can fail partway through a file (a read error, or bytes that aren't valid UTF-8), so each line is a `Result`.

4. What does `File::create` do to a file that already exists?

    ??? question "Answer"
        Empties it, without warning.
