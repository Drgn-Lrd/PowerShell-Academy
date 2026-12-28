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
