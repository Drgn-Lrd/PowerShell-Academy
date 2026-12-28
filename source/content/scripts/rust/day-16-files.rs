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
