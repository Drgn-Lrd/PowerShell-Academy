//! diskstatus: disk status levels and a parser for "SERVER DRIVE SIZE FREE" lines.

/// How healthy a disk is. Variants compare in order: Ok < Warning < Critical.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Status {
    Ok,
    Warning,
    Critical,
}

/// Return the status for a percent free: Critical below 10, Warning below 20, otherwise Ok.
///
/// ```
/// use diskstatus::{status_for, Status};
/// assert_eq!(status_for(8.4), Status::Critical);
/// assert_eq!(status_for(20.0), Status::Ok);
/// ```
pub fn status_for(percent: f64) -> Status {
    if percent < 10.0 {
        Status::Critical
    } else if percent < 20.0 {
        Status::Warning
    } else {
        Status::Ok
    }
}

/// One disk read from a line.
#[derive(Debug, PartialEq)]
pub struct Disk {
    pub server: String,
    pub drive: String,
    pub size_gb: f64,
    pub free_gb: f64,
}

impl Disk {
    pub fn percent_free(&self) -> f64 {
        if self.size_gb <= 0.0 { 0.0 } else { self.free_gb / self.size_gb * 100.0 }
    }
}

/// Parse a line like `LAB-WEB01 C: 120 41` (server, drive, size GB, free GB).
pub fn parse_line(line: &str) -> Result<Disk, String> {
    let fields: Vec<&str> = line.split_whitespace().collect();
    let [server, drive, size, free] = fields[..] else {
        return Err(format!("expected 4 fields (server drive size free), found {}: {line:?}", fields.len()));
    };
    let number = |text: &str, what: &str| -> Result<f64, String> {
        let n: f64 = text.parse().map_err(|_| format!("{what} {text:?} isn't a number"))?;
        if n < 0.0 { Err(format!("{what} can't be negative")) } else { Ok(n) }
    };
    let (size_gb, free_gb) = (number(size, "size")?, number(free, "free space")?);
    if free_gb > size_gb {
        return Err(format!("free space {free_gb} is larger than the disk ({size_gb})"));
    }
    Ok(Disk { server: server.to_string(), drive: drive.to_string(), size_gb, free_gb })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn levels_at_the_edges() {
        assert_eq!(status_for(9.99), Status::Critical);
        assert_eq!(status_for(10.0), Status::Warning);
        assert_eq!(status_for(19.99), Status::Warning);
        assert_eq!(status_for(20.0), Status::Ok);
    }

    #[test]
    fn statuses_compare_in_order() {
        assert!(Status::Critical > Status::Warning && Status::Warning > Status::Ok);
    }

    #[test]
    fn reads_a_good_line() -> Result<(), String> {
        let disk = parse_line("LAB-SQL01  L:  200  15")?;
        assert_eq!(disk.server, "LAB-SQL01");
        assert_eq!(disk.drive, "L:");
        assert!((disk.percent_free() - 7.5).abs() < 1e-9);
        assert_eq!(status_for(disk.percent_free()), Status::Critical);
        Ok(())
    }

    #[test]
    fn rejects_the_wrong_number_of_fields() {
        let err = parse_line("LAB-WEB01 C: 120").unwrap_err();
        assert!(err.contains("expected 4 fields"), "unexpected error: {err}");
    }

    #[test]
    fn rejects_bad_numbers() {
        assert!(parse_line("LAB-WEB01 C: lots 41").unwrap_err().contains("isn't a number"));
        assert!(parse_line("LAB-WEB01 C: 120 -1").unwrap_err().contains("negative"));
        assert!(parse_line("LAB-WEB01 C: 120 150").unwrap_err().contains("larger than the disk"));
    }

    #[test]
    fn zero_size_disk_is_zero_percent() {
        let disk = parse_line("LAB-FS01 E: 0 0").unwrap();
        assert_eq!(disk.percent_free(), 0.0);
    }
}
