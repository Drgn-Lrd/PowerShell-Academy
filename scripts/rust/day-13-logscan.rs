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
