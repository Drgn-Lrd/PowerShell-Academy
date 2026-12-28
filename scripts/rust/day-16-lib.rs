//! logscan: find lines that match a pattern in folders of .log files.

pub mod files;
pub mod scan;

pub use files::log_files;
pub use scan::{Hit, Matcher, scan_file};
