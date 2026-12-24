// diskstatus - classify disks, and retry a pretend check up to three times.
fn main() {
    let disks = [
        ("LAB-WEB01", 'C', 120.0, 41.0),
        ("LAB-WEB02", 'C', 120.0, 19.5),
        ("LAB-SQL01", 'D', 500.0, 140.0),
        ("LAB-SQL01", 'L', 200.0, 15.0),
    ];

    for (server, drive, size_gb, free_gb) in disks {
        let percent: f64 = free_gb / size_gb * 100.0;
        let status = if percent < 10.0 {
            "Critical"
        } else if percent < 20.0 {
            "Warning"
        } else {
            "OK"
        };
        println!("{server:<10} {drive}: {percent:5.1}% free  {status}");
    }

    // Pretend a remote check only answers on the second try.
    let mut attempt = 0;
    let answered = loop {
        attempt += 1;
        if attempt == 2 {
            break true;
        }
        if attempt == 3 {
            break false;
        }
    };
    println!("Remote check answered: {answered} (attempts: {attempt})");
}
