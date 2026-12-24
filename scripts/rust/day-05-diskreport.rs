// diskreport - the disk check, split into small, documented functions.

/// Percent free, or 0.0 for a disk with no size (which shouldn't happen).
fn percent_free(size_gb: f64, free_gb: f64) -> f64 {
    if size_gb <= 0.0 {
        return 0.0;
    }
    free_gb / size_gb * 100.0
}

/// "Critical" below 10% free, "Warning" below 20%, otherwise "OK".
fn status_for(percent: f64) -> &'static str {
    if percent < 10.0 {
        "Critical"
    } else if percent < 20.0 {
        "Warning"
    } else {
        "OK"
    }
}

/// One line of the report, aligned in columns.
fn report_line(server: &str, drive: char, percent: f64) -> String {
    format!("{server:<10} {drive}: {percent:5.1}% free  {}", status_for(percent))
}

fn main() {
    let disks = [
        ("LAB-WEB01", 'C', 120.0, 41.0),
        ("LAB-WEB02", 'C', 120.0, 19.5),
        ("LAB-SQL01", 'D', 500.0, 140.0),
        ("LAB-SQL01", 'L', 200.0, 15.0),
    ];

    let mut critical = 0;
    for (server, drive, size_gb, free_gb) in disks {
        let percent = percent_free(size_gb, free_gb);
        if status_for(percent) == "Critical" {
            critical += 1;
        }
        println!("{}", report_line(server, drive, percent));
    }
    println!("{critical} critical disk(s)");
}
