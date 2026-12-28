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
