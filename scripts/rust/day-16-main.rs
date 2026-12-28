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
