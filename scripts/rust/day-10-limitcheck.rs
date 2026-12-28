// limitcheck - read a percent limit from limit.txt and check it, with a useful message for every failure.
use std::error::Error;
use std::fs;
use std::path::{Path, PathBuf};
use std::process;

/// Read a whole-number percent (1 to 99) from the file at `path`.
fn read_limit(path: &Path) -> Result<u32, Box<dyn Error>> {
    let text = fs::read_to_string(path)
        .map_err(|e| format!("can't read {}: {e}", path.display()))?;
    let value = text.trim();
    if value.is_empty() {
        return Err(format!("{} is empty: it should hold a percent, like 15", path.display()).into());
    }
    let n: u32 = value
        .parse()
        .map_err(|e| format!("{} should hold a whole number, but has {value:?}: {e}", path.display()))?;
    if !(1..=99).contains(&n) {
        return Err(format!("{} holds {n}, but the limit must be between 1 and 99", path.display()).into());
    }
    Ok(n)
}

fn limit_path() -> PathBuf {
    // next to the program, wherever it's run from (like Python's Path(__file__).parent)
    std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(|dir| dir.join("limit.txt")))
        .unwrap_or_else(|| PathBuf::from("limit.txt"))
}

fn main() {
    let path = limit_path();
    let limit = match read_limit(&path) {
        Ok(n) => n,
        Err(e) => {
            eprintln!("limitcheck: {e}");
            process::exit(2);
        }
    };

    let percent_free = 8.4; // Day 13 reads real numbers from a file
    if percent_free < limit as f64 {
        println!("BELOW LIMIT: {percent_free}% free, limit {limit}%");
        process::exit(1);
    }
    println!("OK: {percent_free}% free, limit {limit}%");
}
