# Day 20: Capstone: a log summary tool

**Goal:** put the course together in one release-built tool: it scans IIS logs, counts errors per page and per hour, takes arguments, copes with bad lines, has tests, and ships as one `.exe`.

**Time:** about 20 minutes reading, 50 minutes lab.

## Read

### What you're building

`logsum` reads IIS W3C log files (one file, or every `.log` file under a folder), counts requests with an error status per page and per hour, and prints a summary, optionally saving it as CSV. It's the Rust version of Python's Day 14 script, and the same job as `Select-String` or `Import-Csv` in PowerShell, which makes it a fair speed comparison.

| Part | Lesson |
| --- | --- |
| Reading files line by line, walking folders | Day 13 |
| Arguments with clap, exit codes | Day 14 |
| `HashMap` and `BTreeMap` counting | Day 11 |
| Iterator chains for the top pages | Day 12 |
| `Result`, `?` and useful messages | Day 10 |
| Enums for line types, `match` | Day 9 |
| Structs with methods | Day 8 |
| Tests | Day 18 |
| A release profile and one `.exe` | Day 15 |

### Reading W3C logs properly

IIS writes a `#Fields:` line naming the columns; the order depends on what logging fields the site has turned on, and can change partway through a file when someone changes them. So the parser:

- reads every `#Fields:` line and finds the positions of `time`, `cs-uri-stem` and `sc-status` from it;
- counts a line as **bad** (and carries on) if it has the wrong number of fields, appears before any `#Fields:` line, or has a status that isn't a number;
- reads each line with `read_line` into one reused buffer, and uses `from_utf8_lossy` so a stray byte doesn't stop the run.

### Building for release

```text
cargo build --release
```

The finished program is `target\release\logsum.exe`. It needs nothing else installed to run: copy that one file to a server, put it in a folder on the `PATH` or call it by its full path. A debug build skips the compiler's optimizations and is often several times slower than a release build for work like this, so always time the release build.

### Measuring

```powershell
Measure-Command { .\target\release\logsum.exe C:\Lab\BigLogs } | Select-Object TotalSeconds
```

`Measure-Command` hides the program's output and reports how long it took. Run each tool two or three times and take the fastest, so the first run's disk reads don't count against it.

!!! tip "Coming from PowerShell"
    The same count in PowerShell is a pipeline: `Get-Content` the files, skip `#` lines, `ConvertFrom-Csv -Delimiter ' ' -Header $fields`, `Where-Object { [int]$_.'sc-status' -ge 500 }`, then `Group-Object 'cs-uri-stem'`. It's quick to write and fine for a day of logs. The Rust tool is for months of logs from many servers, where minutes become seconds.

!!! note "More than one way"
    For an answer once, use PowerShell or Python: the shortest to write wins. For a job you'll run every day over large logs, a compiled tool pays back the extra effort. For ongoing analysis across many servers, ship the logs into a log platform your organization already runs and query them there.

!!! warning "Security"
    IIS logs hold client addresses, user names and query strings that sometimes carry tokens. The summary prints only pages, hours and counts, so it's safe to paste into a ticket; the raw lines aren't. Run the tool with an account that can read the logs and nothing more.

## Try it

Make the project and add clap:

```text
cargo new logsum
cd logsum
cargo add clap --features derive
```

Copy the Day 15 `[profile.release]` section into `Cargo.toml`, then put the example below into `src/main.rs`.

## Example

```rust
// logsum - summarize IIS W3C logs: server errors per page and per hour.
//   logsum.exe C:\inetpub\logs\LogFiles\W3SVC1
//   logsum.exe u_ex261228.log --min-status 400 --top 5 --csv summary.csv
use clap::Parser;
use std::collections::{BTreeMap, HashMap};
use std::error::Error;
use std::fs::{self, File};
use std::io::{BufRead, BufReader, BufWriter, Write};
use std::path::{Path, PathBuf};
use std::process;
use std::time::Instant;

/// Summarize IIS W3C logs: requests with an error status, per page and per hour.
///
/// Exit codes: 0 no errors found, 1 errors found, 2 couldn't read the logs.
#[derive(Parser)]
#[command(version)]
struct Args {
    /// Log files or folders (folders are searched for .log files, subfolders included)
    #[arg(required = true)]
    paths: Vec<PathBuf>,
    /// Count requests with this status or higher
    #[arg(long, default_value_t = 500, value_parser = clap::value_parser!(u16).range(100..=599))]
    min_status: u16,
    /// How many pages to list
    #[arg(long, default_value_t = 10)]
    top: usize,
    /// Also write the per-page counts to this CSV file
    #[arg(long)]
    csv: Option<PathBuf>,
}

/// Where the columns we need are, from a #Fields: line.
#[derive(Debug, Clone, Copy, PartialEq)]
struct Columns {
    count: usize,
    time: usize,
    page: usize,
    status: usize,
}

impl Columns {
    /// Read a `#Fields:` line. None if it lacks a column we need.
    fn from_fields_line(line: &str) -> Option<Columns> {
        let names: Vec<&str> = line.trim_start_matches("#Fields:").split_whitespace().collect();
        let find = |name: &str| names.iter().position(|n| *n == name);
        Some(Columns { count: names.len(), time: find("time")?, page: find("cs-uri-stem")?, status: find("sc-status")? })
    }
}

/// What one line of a log turned out to be.
#[derive(Debug, PartialEq)]
enum Line<'a> {
    Fields(Option<Columns>),
    Comment,
    Request { hour: &'a str, page: &'a str, status: u16 },
    Bad,
}

fn classify<'a>(line: &'a str, columns: Option<Columns>) -> Line<'a> {
    if line.starts_with("#Fields:") {
        return Line::Fields(Columns::from_fields_line(line));
    }
    if line.starts_with('#') || line.trim().is_empty() {
        return Line::Comment;
    }
    let Some(c) = columns else { return Line::Bad };
    let values: Vec<&str> = line.split(' ').collect();
    if values.len() != c.count {
        return Line::Bad;
    }
    let (time, page) = (values[c.time], values[c.page]);
    match (values[c.status].parse::<u16>(), time.get(..2)) {
        (Ok(status), Some(hour)) if hour.bytes().all(|b| b.is_ascii_digit()) => Line::Request { hour, page, status },
        _ => Line::Bad,
    }
}

#[derive(Default)]
struct Summary {
    requests: u64,
    errors: u64,
    bad_lines: u64,
    per_page: HashMap<String, u64>,
    per_hour: BTreeMap<String, u64>,
}

impl Summary {
    fn add_file(&mut self, path: &Path, min_status: u16) -> Result<(), Box<dyn Error>> {
        let mut reader = BufReader::new(File::open(path).map_err(|e| format!("can't open {}: {e}", path.display()))?);
        let mut bytes = Vec::new();
        let mut columns = None;
        loop {
            bytes.clear();
            if reader.read_until(b'\n', &mut bytes).map_err(|e| format!("can't read {}: {e}", path.display()))? == 0 {
                break;
            }
            let text = String::from_utf8_lossy(&bytes);
            match classify(text.trim_end(), columns) {
                Line::Fields(c) => columns = c,
                Line::Comment => {}
                Line::Bad => self.bad_lines += 1,
                Line::Request { hour, page, status } => {
                    self.requests += 1;
                    if status >= min_status {
                        self.errors += 1;
                        *self.per_page.entry(page.to_string()).or_insert(0) += 1;
                        *self.per_hour.entry(hour.to_string()).or_insert(0) += 1;
                    }
                }
            }
        }
        Ok(())
    }

    /// Pages with the most errors first, then by name.
    fn top_pages(&self, n: usize) -> Vec<(&str, u64)> {
        let mut pages: Vec<(&str, u64)> = self.per_page.iter().map(|(p, c)| (p.as_str(), *c)).collect();
        pages.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(b.0)));
        pages.into_iter().take(n).collect()
    }
}

fn log_files(path: &Path, found: &mut Vec<PathBuf>) -> Result<(), Box<dyn Error>> {
    if path.is_file() {
        found.push(path.to_path_buf());
        return Ok(());
    }
    let entries = fs::read_dir(path).map_err(|e| format!("can't read {}: {e}", path.display()))?;
    for entry in entries {
        let p = entry?.path();
        if p.is_dir() {
            log_files(&p, found)?;
        } else if p.extension().is_some_and(|e| e.eq_ignore_ascii_case("log")) {
            found.push(p);
        }
    }
    Ok(())
}

fn csv_field(text: &str) -> String {
    let text = if text.starts_with(['=', '+', '-', '@']) { format!("'{text}") } else { text.to_string() };
    if text.contains([',', '"']) { format!("\"{}\"", text.replace('"', "\"\"")) } else { text }
}

fn run(args: &Args) -> Result<u64, Box<dyn Error>> {
    let start = Instant::now();
    let mut files = Vec::new();
    for p in &args.paths {
        log_files(p, &mut files)?;
    }
    files.sort();
    if files.is_empty() {
        return Err("no .log files found".into());
    }

    let mut summary = Summary::default();
    for f in &files {
        summary.add_file(f, args.min_status)?;
    }

    println!("{} file(s), {} requests, {} with status {}+, {} bad line(s) skipped, in {:.2} s",
        files.len(), summary.requests, summary.errors, args.min_status, summary.bad_lines, start.elapsed().as_secs_f64());
    println!("\nTop pages:");
    for (page, n) in summary.top_pages(args.top) {
        println!("  {n:>8}  {page}");
    }
    println!("\nPer hour:");
    let widest = summary.per_hour.values().copied().max().unwrap_or(1);
    for (hour, n) in &summary.per_hour {
        let bar = "#".repeat((n * 40 / widest).max(1) as usize);
        println!("  {hour}:00 {n:>8}  {bar}");
    }

    if let Some(csv) = &args.csv {
        let mut out = BufWriter::new(File::create(csv).map_err(|e| format!("can't create {}: {e}", csv.display()))?);
        writeln!(out, "page,errors")?;
        for (page, n) in summary.top_pages(usize::MAX) {
            writeln!(out, "{},{n}", csv_field(page))?;
        }
        out.flush()?;
        println!("\nWrote {}", csv.display());
    }
    Ok(summary.errors)
}

fn main() {
    let args = Args::parse();
    match run(&args) {
        Ok(0) => process::exit(0),
        Ok(_) => process::exit(1),
        Err(e) => {
            eprintln!("logsum: {e}");
            process::exit(2);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const FIELDS: &str = "#Fields: date time s-ip cs-method cs-uri-stem cs-uri-query s-port cs-username c-ip cs(User-Agent) cs(Referer) sc-status sc-substatus sc-win32-status time-taken";

    fn columns() -> Option<Columns> {
        Columns::from_fields_line(FIELDS)
    }

    #[test]
    fn finds_the_columns() {
        assert_eq!(columns(), Some(Columns { count: 15, time: 1, page: 4, status: 11 }));
    }

    #[test]
    fn fields_without_status_are_unusable() {
        assert_eq!(Columns::from_fields_line("#Fields: date time cs-uri-stem"), None);
    }

    #[test]
    fn reads_a_request() {
        let line = "2026-12-28 09:14:02 10.10.20.21 GET /orders - 443 - 198.51.100.7 Mozilla/5.0 - 500 0 0 412";
        assert_eq!(classify(line, columns()), Line::Request { hour: "09", page: "/orders", status: 500 });
    }

    #[test]
    fn bad_lines_are_counted_not_fatal() {
        assert_eq!(classify("2026-12-28 09:14:02 too short", columns()), Line::Bad);
        assert_eq!(classify("a request before any #Fields line", None), Line::Bad);
        let bad_status = "2026-12-28 09:14:02 10.10.20.21 GET /orders - 443 - 198.51.100.7 Mozilla/5.0 - OK 0 0 412";
        assert_eq!(classify(bad_status, columns()), Line::Bad);
    }

    #[test]
    fn comments_and_blank_lines_are_skipped() {
        assert_eq!(classify("#Software: Microsoft Internet Information Services 10.0", columns()), Line::Comment);
        assert_eq!(classify("", columns()), Line::Comment);
    }

    #[test]
    fn top_pages_sorts_by_count_then_name() {
        let mut s = Summary::default();
        for (page, n) in [("/b", 2), ("/a", 2), ("/c", 5)] {
            s.per_page.insert(page.to_string(), n);
        }
        assert_eq!(s.top_pages(2), vec![("/c", 5), ("/a", 2)]);
    }

    #[test]
    fn csv_fields_are_safe() {
        assert_eq!(csv_field("/orders"), "/orders");
        assert_eq!(csv_field("/a,b"), "\"/a,b\"");
        assert_eq!(csv_field("=cmd"), "'=cmd");
    }
}
```

- `Line<'a>` borrows `hour` and `page` from the line it was read from, so classifying a line copies nothing; only pages that are counted become `String`s.
- `#[arg(required = true)]` on a `Vec` field means "one or more".
- The parser re-reads `#Fields:` whenever it appears, so a file whose logging fields changed midway is still read correctly.

## Lab

1. Run `cargo test`. All seven tests should pass. Then run the tool against Python's Day 14 sample log (`cargo run -- u_ex261228.log`). Do the counts match the Python version's?
2. Make a big test log. This PowerShell writes a million lines (around 90 MB) into `C:\Lab\BigLogs`:

    ```powershell
    New-Item -ItemType Directory -Path C:\Lab\BigLogs -Force | Out-Null
    $pages = '/', '/orders', '/orders/new', '/reports', '/reports/daily', '/login'
    $codes = 200, 200, 200, 200, 302, 404, 500, 503
    $w = [System.IO.StreamWriter]::new('C:\Lab\BigLogs\u_ex261228.log')
    $w.WriteLine('#Fields: date time s-ip cs-method cs-uri-stem cs-uri-query s-port cs-username c-ip cs(User-Agent) cs(Referer) sc-status sc-substatus sc-win32-status time-taken')
    $r = [System.Random]::new(1)
    foreach ($i in 1..1000000) {
        $t = '{0:00}:{1:00}:{2:00}' -f ($i % 24), ($i % 60), ($i % 59)
        $w.WriteLine("2026-12-28 $t 10.10.20.21 GET $($pages[$r.Next(6)]) - 443 - 198.51.100.7 Mozilla/5.0 - $($codes[$r.Next(8)]) 0 0 $($r.Next(900))")
    }
    $w.Close()
    ```

3. Build with `cargo build --release` and time it: `Measure-Command { .\target\release\logsum.exe C:\Lab\BigLogs }`. Then time the debug build (`.\target\debug\logsum.exe`). How much faster is release?
4. Time Python's Day 14 script on the same file (`Measure-Command { py iiserrors.py C:\Lab\BigLogs\u_ex261228.log }`) and this PowerShell version:

    ```powershell
    Measure-Command {
        Get-Content C:\Lab\BigLogs\u_ex261228.log | Where-Object { $_ -notlike '#*' } |
            ForEach-Object { $f = $_.Split(' '); if ([int]$f[11] -ge 500) { $f[4] } } |
            Group-Object | Sort-Object Count -Descending | Select-Object -First 10
    }
    ```

    Write down all four times. When would each tool be the right choice?
5. Add a `--from` and `--to` hour range (like `--from 09 --to 17`) and a test for it.
6. Copy `target\release\logsum.exe` to another lab machine with no Rust installed and run it there. Then write a short README for it (Day 19 of the Python course has a model): what it does, its arguments and its exit codes.

## Check yourself

1. Why read the `#Fields:` line instead of using fixed positions?

    ??? question "Answer"
        Sites can log different fields, and the fields can change partway through a file; the header says where each column is.

2. What does the tool do with a line it can't read?

    ??? question "Answer"
        Counts it as bad and carries on, and reports how many were skipped.

3. Why time the release build, not the debug build?

    ??? question "Answer"
        The debug build skips optimizations and can be many times slower; the release build is what you'd ship.

4. What does a machine need to run `logsum.exe`?

    ??? question "Answer"
        Nothing extra: the release `.exe` has everything it needs built in.
